import { Role } from '@alertasegura/database';
import {
  ApiErrorSchema,
  AuditVerifyResponseSchema,
  CSRF_HEADER,
  DraftListResponseSchema,
  UpdateUserStatusResponseSchema,
} from '@alertasegura/shared';
import {
  API,
  auditRows,
  createDraftRow,
  createTestApp,
  createUser,
  login,
  loggedInBrowser,
  type TestApp,
  type TestUser,
} from './support/app';

describe('ADMIN suspende cuentas y ve todos los borradores; AUDITOR ve usuarios y borradores y verifica la cadena', () => {
  let t: TestApp;
  let admin: TestUser;
  let auditor: TestUser;
  let issuer: TestUser;
  let otherIssuer: TestUser;

  beforeAll(async () => {
    t = await createTestApp();
    admin = await createUser(t.prisma, Role.ADMIN);
    auditor = await createUser(t.prisma, Role.AUDITOR);
    issuer = await createUser(t.prisma, Role.ISSUER);
    otherIssuer = await createUser(t.prisma, Role.ISSUER);
  });
  afterAll(async () => {
    await t.close();
  });

  const patch = (
    agent: ReturnType<TestApp['browser']>,
    csrf: string,
    userId: string,
    body: unknown,
  ) =>
    agent
      .patch(`${API}/admin/users/${userId}/status`)
      .set(CSRF_HEADER, csrf)
      .send(body as object);

  describe('PATCH /admin/users/:userId/status (users:manage)', () => {
    it('ADMIN suspende: el emisor pierde su sesión abierta y no puede entrar; al reactivar vuelve a entrar; todo auditado', async () => {
      const victim = await loggedInBrowser(t, issuer);
      await victim.agent.get(`${API}/auth/me`).expect(200);

      const a = await loggedInBrowser(t, admin);
      const res = await patch(a.agent, a.csrfToken, issuer.id, {
        status: 'DISABLED',
      }).expect(200);
      expect(UpdateUserStatusResponseSchema.parse(res.body).user).toMatchObject(
        { id: issuer.id, status: 'DISABLED' },
      );

      // la sesión que ya estaba abierta deja de valer y el login nuevo falla
      await victim.agent.get(`${API}/auth/me`).expect(401);
      const anon = await anonymous();
      await anon.agent
        .post(`${API}/auth/login`)
        .set(CSRF_HEADER, anon.csrf)
        .send({ email: issuer.email, password: issuer.password })
        .expect(401);

      await patch(a.agent, a.csrfToken, issuer.id, { status: 'ACTIVE' }).expect(
        200,
      );
      const back = await login(t.browser(), issuer);
      expect(back.body.user.id).toBe(issuer.id);

      const rows = await auditRows(t.prisma, {
        action: 'USER_STATUS_CHANGED',
        targetId: issuer.id,
      });
      expect(rows).toHaveLength(2);
      expect(rows.map((r) => r.metadata)).toEqual(
        expect.arrayContaining([
          { anterior: 'ACTIVE', nuevo: 'DISABLED' },
          { anterior: 'DISABLED', nuevo: 'ACTIVE' },
        ]),
      );
      expect(rows.every((r) => r.actorId === admin.id)).toBe(true);
    });

    it('repetir el mismo estado es idempotente y no deja otra fila de auditoría', async () => {
      const a = await loggedInBrowser(t, admin);
      const before = (
        await auditRows(t.prisma, {
          action: 'USER_STATUS_CHANGED',
          targetId: otherIssuer.id,
        })
      ).length;
      await patch(a.agent, a.csrfToken, otherIssuer.id, {
        status: 'ACTIVE',
      }).expect(200);
      expect(
        await auditRows(t.prisma, {
          action: 'USER_STATUS_CHANGED',
          targetId: otherIssuer.id,
        }),
      ).toHaveLength(before);
    });

    it('un ADMIN no puede cambiar su propia cuenta (409) y su estado no cambia', async () => {
      const a = await loggedInBrowser(t, admin);
      const res = await patch(a.agent, a.csrfToken, admin.id, {
        status: 'DISABLED',
      }).expect(409);
      expect(ApiErrorSchema.parse(res.body).code).toBe('CONFLICT');
      expect(
        (await t.prisma.user.findUniqueOrThrow({ where: { id: admin.id } }))
          .status,
      ).toBe('ACTIVE');
    });

    it('AUDITOR e ISSUER reciben 403 y el estado no cambia; sin sesión, 401', async () => {
      for (const u of [auditor, otherIssuer]) {
        const s = await loggedInBrowser(t, u);
        const res = await patch(s.agent, s.csrfToken, issuer.id, {
          status: 'DISABLED',
        }).expect(403);
        expect(ApiErrorSchema.parse(res.body).code).toBe('FORBIDDEN');
      }
      expect(
        (await t.prisma.user.findUniqueOrThrow({ where: { id: issuer.id } }))
          .status,
      ).toBe('ACTIVE');
      const anon = await anonymous();
      await anon.agent
        .patch(`${API}/admin/users/${issuer.id}/status`)
        .set(CSRF_HEADER, anon.csrf)
        .send({ status: 'DISABLED' })
        .expect(401);
    });

    it('valida la entrada: estado desconocido o campos de más → 400; usuario inexistente → 404', async () => {
      const a = await loggedInBrowser(t, admin);
      await patch(a.agent, a.csrfToken, issuer.id, {
        status: 'BORRADO',
      }).expect(400);
      await patch(a.agent, a.csrfToken, issuer.id, {
        status: 'ACTIVE',
        role: 'ADMIN',
      }).expect(400);
      await patch(a.agent, a.csrfToken, 'no-es-uuid', {
        status: 'ACTIVE',
      }).expect(400);
      await patch(
        a.agent,
        a.csrfToken,
        '2b8f1f6e-6a54-4a52-9f41-6e8d3f0c9a11',
        { status: 'ACTIVE' },
      ).expect(404);
    });
  });

  describe('GET /admin/users y GET /drafts/all', () => {
    it('AUDITOR y ADMIN leen usuarios; ISSUER no', async () => {
      for (const u of [admin, auditor]) {
        const s = await loggedInBrowser(t, u);
        await s.agent.get(`${API}/admin/users`).expect(200);
      }
      const s = await loggedInBrowser(t, otherIssuer);
      await s.agent.get(`${API}/admin/users`).expect(403);
    });

    it('ADMIN, AUDITOR e ISSUER ven los borradores de todos los emisores (solo lectura); /drafts/all no se confunde con un id', async () => {
      const d1 = await createDraftRow(t.prisma, issuer.id);
      const d2 = await createDraftRow(t.prisma, otherIssuer.id);
      for (const u of [admin, auditor]) {
        const s = await loggedInBrowser(t, u);
        const res = await s.agent.get(`${API}/drafts/all`).expect(200);
        const ids = DraftListResponseSchema.parse(res.body).drafts.map(
          (d) => d.id,
        );
        expect(ids).toEqual(expect.arrayContaining([d1.id, d2.id]));
        // solo lectura: ni modificar ni publicar el borrador ajeno
        await s.agent
          .post(`${API}/drafts/${d1.id}/publish`)
          .set(CSRF_HEADER, s.csrfToken)
          .expect(403);
        await s.agent.get(`${API}/drafts/${d1.id}`).expect(403);
      }
      const s = await loggedInBrowser(t, issuer);
      // el emisor también los ve (solo lectura), pero no puede abrir, publicar ni cancelar el borrador ajeno
      const all = await s.agent.get(`${API}/drafts/all`).expect(200);
      expect(
        DraftListResponseSchema.parse(all.body).drafts.map((d) => d.id),
      ).toEqual(expect.arrayContaining([d1.id, d2.id]));
      await s.agent.get(`${API}/drafts/${d2.id}`).expect(403);
      await s.agent
        .post(`${API}/drafts/${d2.id}/publish`)
        .set(CSRF_HEADER, s.csrfToken)
        .expect(403);
      // y /drafts sigue devolviendo solo los suyos
      const own = await s.agent.get(`${API}/drafts`).expect(200);
      const ownIds = DraftListResponseSchema.parse(own.body).drafts.map(
        (d) => d.id,
      );
      expect(ownIds).toContain(d1.id);
      expect(ownIds).not.toContain(d2.id);
    });
  });

  describe('GET /audit/verify (audit:verify)', () => {
    it('AUDITOR verifica la cadena: informe coherente, aviso de que faltan checkpoints y queda auditado', async () => {
      const s = await loggedInBrowser(t, auditor);
      const res = await s.agent.get(`${API}/audit/verify`).expect(200);
      const report = AuditVerifyResponseSchema.parse(res.body);
      expect(report.ok).toBe(report.problems.length === 0);
      expect(report.rows.chained).toBeGreaterThan(0);
      expect(report.head).not.toBeNull();
      expect(report.aviso).toMatch(/checkpoints/i);

      const rows = await auditRows(t.prisma, { action: 'AUDIT_VERIFIED' });
      expect(rows.some((r) => r.actorId === auditor.id)).toBe(true);
    });

    it('si alguien altera una fila de la bitácora, la verificación lo señala', async () => {
      // El rol de la app no puede modificar AuditLog (P08); se altera con el rol propietario, como un atacante con acceso a la base.
      const s = await loggedInBrowser(t, auditor);
      const [row] = await t.owner.$queryRawUnsafe<
        { seq: string; targetId: string | null }[]
      >(
        `SELECT seq::text AS seq, "targetId" FROM "AuditLog" WHERE mac IS NOT NULL AND action = 'AUTH_LOGIN_SUCCEEDED' ORDER BY seq DESC LIMIT 1`,
      );
      expect(row).toBeDefined();
      await t.owner.$executeRawUnsafe(
        `ALTER TABLE "AuditLog" DISABLE TRIGGER USER`,
      );
      try {
        await t.owner.$executeRawUnsafe(
          `UPDATE "AuditLog" SET "targetId" = 'alterado' WHERE seq = $1::bigint`,
          row?.seq,
        );
        const res = await s.agent.get(`${API}/audit/verify`).expect(200);
        const report = AuditVerifyResponseSchema.parse(res.body);
        expect(report.ok).toBe(false);
        expect(report.problems.map((p) => p.seq)).toContain(row?.seq);
      } finally {
        // la base es desechable, pero la fila vuelve a su valor exacto para no romper la cadena de las demás pruebas
        await t.owner.$executeRawUnsafe(
          `UPDATE "AuditLog" SET "targetId" = $2 WHERE seq = $1::bigint`,
          row?.seq,
          row?.targetId ?? null,
        );
        await t.owner.$executeRawUnsafe(
          `ALTER TABLE "AuditLog" ENABLE TRIGGER USER`,
        );
      }
    });

    it('ADMIN e ISSUER reciben 403 (el administrador no verifica la cadena)', async () => {
      for (const u of [admin, issuer]) {
        const s = await loggedInBrowser(t, u);
        const res = await s.agent.get(`${API}/audit/verify`).expect(403);
        expect(ApiErrorSchema.parse(res.body).code).toBe('FORBIDDEN');
      }
    });
  });

  /** Mismo agente para pedir el token y hacer la petición: el token CSRF va ligado a su cookie. */
  async function anonymous() {
    const agent = t.browser();
    const res = await agent.get(`${API}/auth/csrf`).expect(200);
    return { agent, csrf: (res.body as { csrfToken: string }).csrfToken };
  }
});
