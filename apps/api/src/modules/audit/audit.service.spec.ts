import { computeMac, type ChainRow } from '@alertasegura/database';
import type { AppConfig } from '../../config/env';
import type { PrismaService } from '../../database/prisma.service';
import { AuditService, sanitizeMetadata } from './audit.service';

describe('sanitizeMetadata', () => {
  it('elimina claves que podrían contener credenciales, a cualquier profundidad', () => {
    const out = sanitizeMetadata({
      email: 'a@b.co',
      password: 'secreto',
      newPassword: 'secreto',
      token: 't',
      csrfToken: 't',
      cookie: 'c',
      Authorization: 'Bearer x',
      passwordHash: 'h',
      nested: {
        sessionToken: 't',
        ok: 1,
        deeper: [{ secret: 's', fine: true }],
      },
    }) as Record<string, unknown>;
    expect(out).toEqual({
      email: 'a@b.co',
      nested: { ok: 1, deeper: [{ fine: true }] },
    });
    expect(JSON.stringify(out)).not.toContain('secreto');
  });

  it('acota cadenas largas y profundidad', () => {
    const long = sanitizeMetadata({ v: 'x'.repeat(10_000) }) as { v: string };
    expect(long.v.length).toBe(500);
    const deep = sanitizeMetadata({ a: { b: { c: { d: { e: 1 } } } } });
    expect(JSON.stringify(deep)).toContain('[truncado]');
  });
});

const KEY = 'k'.repeat(32);
const LAST_MAC = 'a'.repeat(64);

/** Prisma falso: $transaction ejecuta la función con un tx que reproduce lo mínimo de la cadena. */
function fakePrisma(create: jest.Mock) {
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(1),
    auditLog: {
      findFirst: jest
        .fn()
        .mockImplementation((args: { where?: unknown }) =>
          Promise.resolve(args.where ? { mac: LAST_MAC } : { seq: 41n }),
        ),
      create,
    },
  };
  return {
    prisma: {
      $transaction: (fn: (t: typeof tx) => Promise<void>) => fn(tx),
    } as unknown as PrismaService,
    tx,
  };
}
const config = { auditHmacKey: KEY } as AppConfig;

describe('AuditService.record', () => {
  it('no lanza si la escritura falla (la petición no se cae) y deja constancia en el log', async () => {
    const create = jest.fn().mockRejectedValue(new Error('db caída'));
    const service = new AuditService(fakePrisma(create).prisma, config);
    const errorSpy = jest
      .spyOn(
        (service as unknown as { logger: { error: (m: string) => void } })
          .logger,
        'error',
      )
      .mockImplementation(() => undefined);
    await expect(
      service.record({
        action: 'AUTH_LOGOUT',
        outcome: 'SUCCESS',
        actorId: 'u1',
      }),
    ).resolves.toBeUndefined();
    expect(create).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('FALLO DE AUDITORIA'),
    );
  });

  it('guarda el metadata ya saneado', async () => {
    const create = jest.fn().mockResolvedValue({});
    const service = new AuditService(fakePrisma(create).prisma, config);
    await service.record({
      action: 'AUTH_LOGIN_FAILED',
      outcome: 'FAILURE',
      metadata: { email: 'a@b.co', password: 'no-debe-guardarse' },
    });
    const data = (create.mock.calls[0] as [{ data: { metadata: unknown } }])[0]
      .data;
    expect(JSON.stringify(data.metadata)).not.toContain('no-debe-guardarse');
  });

  it('toma el bloqueo, enlaza con el último mac y firma seq = máximo + 1', async () => {
    const create = jest.fn().mockResolvedValue({});
    const { prisma, tx } = fakePrisma(create);
    await new AuditService(prisma, config).record({
      action: 'AUTH_LOGOUT',
      outcome: 'SUCCESS',
      actorId: 'u1',
    });
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    const { data } = (
      create.mock.calls[0] as [
        { data: ChainRow & { prevMac: string; mac: string } },
      ]
    )[0];
    expect(data.seq).toBe(42n);
    expect(data.prevMac).toBe(LAST_MAC);
    expect(data.mac).toBe(computeMac(KEY, LAST_MAC, data));
    expect(data.mac).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.values(data).map(String).join(' ')).not.toContain(KEY);
  });

  it('sin fila génesis falla (y record lo deja en el log en vez de escribir fuera de la cadena)', async () => {
    const create = jest.fn();
    const { prisma, tx } = fakePrisma(create);
    tx.auditLog.findFirst.mockResolvedValue(null);
    const service = new AuditService(prisma, config);
    jest
      .spyOn(
        (service as unknown as { logger: { error: () => void } }).logger,
        'error',
      )
      .mockImplementation(() => undefined);
    await service.record({ action: 'AUTH_LOGOUT', outcome: 'SUCCESS' });
    expect(create).not.toHaveBeenCalled();
  });
});
