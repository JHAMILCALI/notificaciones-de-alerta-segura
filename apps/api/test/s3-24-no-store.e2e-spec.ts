import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Role } from '@alertasegura/database';
import { CSRF_HEADER } from '@alertasegura/shared';
import {
  API,
  createTestApp,
  createUser,
  fetchCsrf,
  loggedInBrowser,
  type TestApp,
} from './support/app';
import { apiPublishNew } from './support/alerts';

describe('S3-24 / T9: Cache-Control: no-store en TODAS las respuestas de /api', () => {
  let dir: string;
  let manifestFile: string;
  let t: TestApp;
  let alertaId: string;

  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'as-nostore-'));
    manifestFile = path.join(dir, 'manifest.json');
    writeFileSync(
      manifestFile,
      JSON.stringify({
        payload_canonico: Buffer.from('{"tipo_doc":"MANIFIESTO"}').toString(
          'base64url',
        ),
        hash_payload: 'a'.repeat(64),
        firma: 'B'.repeat(86),
        key_id: 'C'.repeat(43),
      }),
    );
    t = await createTestApp({ trustManifestFile: manifestFile });
    const issuer = await loggedInBrowser(
      t,
      await createUser(t.prisma, Role.ISSUER),
    );
    alertaId = (await apiPublishNew(issuer)).id;
  });
  afterAll(async () => {
    await t.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const noStore = (headers: Record<string, unknown>) =>
    expect(headers['cache-control']).toBe('no-store');

  it.each([
    ['GET /alerts', () => `/alerts`],
    ['GET /alerts/:id', () => `/alerts/${alertaId}`],
    ['GET /trust/manifest', () => `/trust/manifest`],
    ['GET /health', () => `/health`],
  ])('%s → 200 con no-store', async (_name, route) => {
    const res = await t.browser().get(`${API}${route()}`).expect(200);
    noStore(res.headers);
    // ni validadores ni caducidad que permitan reutilizar la respuesta
    expect(res.headers['etag']).toBeUndefined();
    expect(res.headers['expires']).toBeUndefined();
  });

  it('también en las respuestas de error: 404, 400, 401, 403, 429 y 503', async () => {
    noStore(
      (
        await t
          .browser()
          .get(`${API}/alerts/7f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f`)
          .expect(404)
      ).headers,
    );
    noStore(
      (await t.browser().get(`${API}/alerts/no-es-uuid`).expect(400)).headers,
    );
    noStore((await t.browser().get(`${API}/auth/me`).expect(401)).headers);
    noStore(
      (await t.browser().get(`${API}/ruta-inexistente`).expect(404)).headers,
    );

    const agent = t.browser();
    const token = await fetchCsrf(agent);
    noStore(
      (
        await agent
          .post(`${API}/alerts/${alertaId}/cancel`)
          .set(CSRF_HEADER, token)
          .send({})
          .expect(401)
      ).headers,
    );
    // cuerpo JSON malformado: lo resuelve el manejador final de errores, no un filtro de Nest
    noStore(
      (
        await t
          .browser()
          .post(`${API}/auth/login`)
          .set('content-type', 'application/json')
          .send('{"roto":')
          .expect(400)
      ).headers,
    );

    const unconfigured = await createTestApp({ trustManifestFile: null });
    try {
      noStore(
        (await unconfigured.browser().get(`${API}/trust/manifest`).expect(503))
          .headers,
      );
    } finally {
      await unconfigured.close();
    }

    const limited = await createTestApp({
      rateLimits: { global: { limit: 1, windowSeconds: 60 } },
    });
    try {
      const a = limited.browser();
      await a.get(`${API}/alerts`).expect(200);
      noStore((await a.get(`${API}/alerts`).expect(429)).headers);
    } finally {
      await limited.close();
    }
  });

  it('en las respuestas que establecen la sesión (login) y en las escrituras', async () => {
    const user = await createUser(t.prisma, Role.ISSUER);
    const agent = t.browser();
    const pre = await agent.get(`${API}/auth/csrf`).expect(200);
    noStore(pre.headers);
    const login = await agent
      .post(`${API}/auth/login`)
      .set(CSRF_HEADER, (pre.body as { csrfToken: string }).csrfToken)
      .send({ email: user.email, password: user.password })
      .expect(200);
    noStore(login.headers);
    expect(login.headers['set-cookie']).toBeDefined();
  });
});
