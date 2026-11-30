import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { Role } from '@alertasegura/database';
import {
  AUDIT_GENESIS_ACTION,
  canonicalize,
  computeMac,
  ZERO_MAC,
} from '@alertasegura/database';
import { AuditListResponseSchema } from '@alertasegura/shared';
import { AuditService } from '../src/modules/audit/audit.service';
import {
  API,
  createTestApp,
  createUser,
  loggedInBrowser,
  type TestApp,
} from './support/app';
import { apiPublishNew } from './support/alerts';

describe('S3-13: cadena HMAC de la auditoría', () => {
  let t: TestApp;
  let audit: AuditService;

  beforeAll(async () => {
    t = await createTestApp();
    audit = t.app.get(AuditService);
  });
  afterAll(async () => {
    await t.close();
  });

  /** Recorre la cadena desde la génesis y devuelve los problemas encontrados (vacío = íntegra). */
  const chainProblems = async (): Promise<string[]> => {
    const rows = await t.owner.auditLog.findMany({
      where: { mac: { not: null } },
      orderBy: { seq: 'asc' },
    });
    const problems: string[] = [];
    const [genesis, ...rest] = rows;
    if (
      genesis?.action !== AUDIT_GENESIS_ACTION ||
      genesis.prevMac !== ZERO_MAC ||
      genesis.mac !== ZERO_MAC
    ) {
      return ['la cadena no empieza con la fila génesis'];
    }
    let prev = genesis;
    const forks = new Set<string>();
    for (const row of rest) {
      if (row.seq !== prev.seq + 1n)
        problems.push(`hueco antes de seq ${row.seq}`);
      if (row.prevMac !== prev.mac)
        problems.push(`enlace roto en seq ${row.seq}`);
      if (forks.has(row.prevMac ?? ''))
        problems.push(`bifurcación en seq ${row.seq}`);
      forks.add(row.prevMac ?? '');
      const expected = computeMac(
        t.config.auditHmacKey,
        row.prevMac ?? '',
        row,
      );
      if (row.mac !== expected)
        problems.push(`mac incorrecto en seq ${row.seq}`);
      prev = row;
    }
    // ninguna fila posterior a la génesis queda fuera de la cadena
    const unchained = await t.owner.auditLog.count({
      where: { mac: null, seq: { gt: genesis.seq } },
    });
    if (unchained > 0)
      problems.push(`${unchained} fila(s) sin cadena tras la génesis`);
    return problems;
  };

  it('la migración deja la fila génesis; las filas posteriores a ella están encadenadas', async () => {
    const genesis = await t.owner.auditLog.findFirstOrThrow({
      where: { action: AUDIT_GENESIS_ACTION },
    });
    expect(genesis).toMatchObject({ prevMac: ZERO_MAC, mac: ZERO_MAC });
    await audit.record({
      action: 'AUTH_LOGOUT',
      outcome: 'SUCCESS',
      actorId: null,
    });
    expect(await chainProblems()).toEqual([]);
  });

  it('50 inserciones concurrentes forman una cadena sin huecos ni bifurcaciones y cada mac se recalcula', async () => {
    const before = await t.owner.auditLog.count({
      where: { mac: { not: null } },
    });
    await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        audit.record({
          action: i % 2 ? 'AUTH_LOGIN_FAILED' : 'ACCESS_DENIED',
          outcome: i % 2 ? 'FAILURE' : 'DENIED',
          targetType: 'prueba',
          targetId: `concurrente-${i}`,
          ip: '203.0.113.7',
          metadata: {
            i,
            ñ: 'acentos y ñ ✓',
            anidado: { b: 2, a: [1, 'x', null, true] },
          },
        }),
      ),
    );
    expect(
      await t.owner.auditLog.count({ where: { mac: { not: null } } }),
    ).toBe(before + 50);
    expect(await chainProblems()).toEqual([]);

    const mine = await t.owner.auditLog.findMany({
      where: { targetType: 'prueba' },
      orderBy: { seq: 'asc' },
    });
    expect(mine).toHaveLength(50);
    expect(new Set(mine.map((r) => r.mac)).size).toBe(50);
    expect(new Set(mine.map((r) => r.seq)).size).toBe(50);
  });

  it('publicaciones (auditoría dentro de su transacción) y registros sueltos, a la vez, siguen formando una sola cadena', async () => {
    const issuer = await loggedInBrowser(
      t,
      await createUser(t.prisma, Role.ISSUER),
    );
    await Promise.all([
      ...Array.from({ length: 4 }, () => apiPublishNew(issuer)),
      ...Array.from({ length: 20 }, (_, i) =>
        audit.record({
          action: 'ACCESS_DENIED',
          outcome: 'DENIED',
          targetId: `mixto-${i}`,
        }),
      ),
    ]);
    expect(await chainProblems()).toEqual([]);
  });

  it('una transacción revertida no deja huecos ni eslabones huérfanos', async () => {
    await expect(
      t.prisma.$transaction(async (tx) => {
        await audit.recordInTransaction(tx, {
          action: 'ACCESS_DENIED',
          outcome: 'DENIED',
          targetId: 'revertida',
        });
        throw new Error('se revierte');
      }),
    ).rejects.toThrow('se revierte');
    expect(
      await t.owner.auditLog.count({ where: { targetId: 'revertida' } }),
    ).toBe(0);
    await audit.record({ action: 'AUTH_LOGOUT', outcome: 'SUCCESS' });
    expect(await chainProblems()).toEqual([]);
  });

  it('GET /audit devuelve seq (texto) y mac (hex) de cada entrada, incluida la fila génesis, y el mac coincide con la base', async () => {
    const admin = await loggedInBrowser(
      t,
      await createUser(t.prisma, Role.ADMIN),
    );
    const res = await admin.agent.get(`${API}/audit?limit=200`).expect(200);
    const { entries } = AuditListResponseSchema.parse(res.body);
    expect(entries.length).toBeGreaterThan(10);
    // La génesis es visible (transparencia): el servicio no la filtra y el contrato la acepta. Por HTTP solo
    // entra en las últimas 200 filas mientras la bitácora es corta, así que se comprueba sobre el servicio.
    const all = await audit.list(1_000_000);
    const genesis = all.find((e) => e.action === AUDIT_GENESIS_ACTION);
    expect(genesis).toMatchObject({ mac: ZERO_MAC });
    expect(AuditListResponseSchema.safeParse({ entries: all }).success).toBe(
      true,
    );
    for (const entry of entries) {
      expect(entry.seq).toMatch(/^\d+$/);
      expect(entry.mac).toMatch(/^[0-9a-f]{64}$/);
    }
    const row = await t.owner.auditLog.findUniqueOrThrow({
      where: { id: entries[0]?.id },
    });
    expect(entries[0]).toMatchObject({ seq: row.seq.toString(), mac: row.mac });
    // la clave nunca sale en una respuesta
    expect(JSON.stringify(res.body)).not.toContain(t.config.auditHmacKey);
  });

  it('el JCS local es idéntico al `canonicalize` de @alertasegura/verification (mismos bytes)', () => {
    const samples: unknown[] = [
      { b: 1, a: 2 },
      { z: [3, 2, 1], ñ: 'acentos y ñ ✓', é: { y: null, x: true } },
      { texto: 'comillas " barra \\ salto \n tab \t control \u0001 emoji 😀' },
      { n: [0, -0, 1.5, 1e21, 1e-7, 123456789012, -5] },
      { '😀': 1, a: 2, A: 3, '10': 4, '9': 5 },
      { vacio: {}, lista: [], nulo: null },
    ];
    const script = path.resolve(
      __dirname,
      'support/canonicalize-with-package.mjs',
    );
    const viaPackage = JSON.parse(
      execFileSync(process.execPath, [script], {
        input: JSON.stringify(samples),
        encoding: 'utf8',
      }),
    ) as string[];
    expect(samples.map((s) => canonicalize(s))).toEqual(viaPackage);
  });

  it('el mac depende de la clave: con otra clave no se puede reconstruir', async () => {
    const row = await t.owner.auditLog.findFirstOrThrow({
      where: { mac: { not: ZERO_MAC } },
      orderBy: { seq: 'desc' },
    });
    expect(
      computeMac('otra-clave-distinta-de-32-bytes!!', row.prevMac ?? '', row),
    ).not.toBe(row.mac);
  });
});
