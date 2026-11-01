import { Readable } from 'node:stream';
import {
  AUDIT_GENESIS_ACTION,
  computeMac,
  formatReport,
  verifyChain,
  ZERO_MAC,
  type AuditDbRow,
} from '@alertasegura/database';

const KEY = 'k'.repeat(32);

function genesis(seq: number): AuditDbRow {
  return {
    seq: String(seq),
    occurredAt: new Date('2026-11-01T10:00:00.000Z'),
    action: AUDIT_GENESIS_ACTION,
    outcome: 'SUCCESS',
    actorId: null,
    targetType: null,
    targetId: null,
    ip: null,
    userAgent: null,
    metadata: {},
    prevMac: ZERO_MAC,
    mac: ZERO_MAC,
  };
}

/** Cadena válida de `n` filas tras la génesis `g`. */
function chain(n: number, g = 1): AuditDbRow[] {
  const rows = [genesis(g)];
  for (let i = 1; i <= n; i += 1) {
    const prev = rows[rows.length - 1];
    const row: AuditDbRow = {
      seq: String(g + i),
      occurredAt: new Date(Date.UTC(2026, 10, 1, 10, 0, i)),
      action: 'AUTH_LOGOUT',
      outcome: 'SUCCESS',
      actorId: null,
      targetType: 'prueba',
      targetId: `fila-${i}`,
      ip: '203.0.113.1',
      userAgent: 'jest',
      metadata: { i, ñ: 'ñ' },
      prevMac: prev.mac,
      mac: null,
    };
    row.mac = computeMac(KEY, prev.mac as string, row);
    rows.push(row);
  }
  return rows;
}

const legacy = (seq: number): AuditDbRow => ({
  ...genesis(seq),
  action: 'AUTH_LOGIN_FAILED',
  prevMac: null,
  mac: null,
});

const iter = (rows: AuditDbRow[]): AsyncIterable<AuditDbRow> =>
  Readable.from(rows);
const run = (
  rows: AuditDbRow[],
  cps: Array<{ seq: string; mac: string }> = [],
) => verifyChain(iter(rows), KEY, cps);
const codes = (r: { problems: Array<{ code: string; seq: string | null }> }) =>
  r.problems.map((p) => `${p.code}@${p.seq}`);

describe('verifyChain (S3-15)', () => {
  it('cadena intacta → ok, sin problemas', async () => {
    const rows = chain(10);
    const report = await run(rows);
    expect(report).toMatchObject({
      ok: true,
      problems: [],
      rows: { total: 11, chained: 11, unchained: 0 },
      genesisSeq: '1',
      head: { seq: '11' },
    });
    expect(formatReport(report)).toContain('CADENA ÍNTEGRA');
  });

  it('las filas anteriores a la génesis se informan aparte y NO son un fallo (E-5)', async () => {
    const report = await run([legacy(1), legacy(2), ...chain(3, 3)]);
    expect(report.ok).toBe(true);
    expect(report.legacy).toEqual({ count: 2, firstSeq: '1', lastSeq: '2' });
    expect(formatReport(report)).toContain('anteriores a la génesis');
  });

  it('una fila sin cadena POSTERIOR a la génesis es un fallo (insertada sin la clave)', async () => {
    const bad = chain(5);
    bad[3] = { ...bad[3], mac: null, prevMac: null };
    const report = await run(bad);
    expect(report.ok).toBe(false);
    expect(codes(report)).toContain('UNCHAINED_ROW@4');
  });

  it('fila alterada → BAD_MAC señalando esa fila, sin arrastrar a las demás', async () => {
    const rows = chain(10);
    rows[5] = { ...rows[5], targetId: 'ALTERADO' };
    expect(codes(await run(rows))).toEqual(['BAD_MAC@6']);
  });

  it('fila insertada con un mac inventado → BAD_MAC en esa fila (y su enlace si no encaja)', async () => {
    const rows = chain(5);
    rows.push({
      ...rows[5],
      seq: '7',
      targetId: 'FALSA',
      prevMac: rows[5]?.mac,
      mac: 'a'.repeat(64),
    });
    expect(codes(await run(rows))).toEqual(['BAD_MAC@7']);
  });

  it('hueco en seq → GAP señalando la primera fila que falta', async () => {
    const rows = chain(10);
    rows.splice(4, 2); // faltan seq 5 y 6
    const report = await run(rows);
    expect(codes(report)).toContain('GAP@5');
    expect(report.problems.find((p) => p.code === 'GAP')?.message).toContain(
      '5 a 6',
    );
  });

  it('truncamiento: la cadena termina antes del último checkpoint → TRUNCATED', async () => {
    const rows = chain(10);
    const head = rows[rows.length - 1];
    const cp = { seq: head.seq, mac: head.mac as string };
    expect((await run(rows, [cp])).ok).toBe(true);
    const truncated = rows.slice(0, 8);
    const report = await run(truncated, [cp]);
    expect(report.ok).toBe(false);
    expect(codes(report)).toEqual(['TRUNCATED@8']);
  });

  it('cadena reescrita tras un checkpoint (mismo seq, otro mac) → CHECKPOINT_MISMATCH', async () => {
    const rows = chain(6);
    const cp = { seq: '4', mac: 'b'.repeat(64) };
    expect(codes(await run(rows, [cp]))).toEqual(['CHECKPOINT_MISMATCH@4']);
  });

  it('el checkpoint apunta a una fila que ya no existe dentro de la cadena → CHECKPOINT_MISSING', async () => {
    const rows = chain(10);
    const target = rows[4];
    const cp = { seq: target.seq, mac: target.mac as string };
    rows.splice(4, 1);
    expect(codes(await run(rows, [cp]))).toContain('CHECKPOINT_MISSING@5');
  });

  it('la génesis debe ser exactamente la esperada', async () => {
    const wrongMac = chain(3);
    wrongMac[0] = { ...wrongMac[0], mac: 'c'.repeat(64) };
    expect(codes(await run(wrongMac))).toContain('GENESIS_INVALID@1');

    const wrongAction = chain(3);
    wrongAction[0] = {
      ...wrongAction[0],
      action: 'AUTH_LOGOUT',
    };
    expect(codes(await run(wrongAction))).toContain('GENESIS_INVALID@1');

    const dup = chain(3);
    dup[2] = { ...dup[2], action: AUDIT_GENESIS_ACTION };
    expect(codes(await run(dup))).toContain('GENESIS_DUPLICATE@3');
  });

  it('la primera fila real debe encadenar desde la génesis', async () => {
    const rows = chain(3);
    rows[1] = { ...rows[1], prevMac: 'd'.repeat(64) };
    expect(codes(await run(rows))).toEqual(
      expect.arrayContaining(['BROKEN_LINK@2', 'BAD_MAC@2']),
    );
  });

  it('sin ninguna fila encadenada → EMPTY_CHAIN', async () => {
    expect(codes(await run([legacy(1)]))).toEqual(['EMPTY_CHAIN@null']);
  });

  it('con otra clave todo mac se rechaza (no se puede validar sin AUDIT_HMAC_KEY)', async () => {
    const report = await verifyChain(
      iter(chain(3)),
      'otra-clave-de-32-bytes-aleatoria!!',
      [],
    );
    expect(report.ok).toBe(false);
    expect(report.problems.every((p) => p.code === 'BAD_MAC')).toBe(true);
  });
});
