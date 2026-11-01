import { AUDIT_GENESIS_ACTION, computeMac, ZERO_MAC } from './audit-chain';

/** Fila de AuditLog tal como la lee el verificador (seq y fechas ya convertidos). */
export interface AuditDbRow {
  seq: string;
  occurredAt: Date;
  action: string;
  outcome: string;
  actorId: string | null;
  targetType: string | null;
  targetId: string | null;
  ip: string | null;
  userAgent: string | null;
  metadata: unknown;
  prevMac: string | null;
  mac: string | null;
}

export interface Checkpoint {
  seq: string;
  mac: string;
  at?: string;
}

export type ProblemCode =
  | 'EMPTY_CHAIN'
  | 'GENESIS_INVALID'
  | 'GENESIS_DUPLICATE'
  | 'UNCHAINED_ROW'
  | 'GAP'
  | 'BROKEN_LINK'
  | 'BAD_MAC'
  | 'TRUNCATED'
  | 'CHECKPOINT_MISSING'
  | 'CHECKPOINT_MISMATCH';

export interface Problem {
  code: ProblemCode;
  /** Fila señalada (o la primera de un hueco); null si el problema no es de una fila concreta. */
  seq: string | null;
  message: string;
}

export interface VerifyReport {
  /** true solo si no hay ningún problema. Las filas anteriores a la cadena no cuentan como problema (E-5). */
  ok: boolean;
  rows: { total: number; unchained: number; chained: number };
  /** Filas anteriores a la cadena (E-5): se informan aparte. */
  legacy: { count: number; firstSeq: string | null; lastSeq: string | null };
  genesisSeq: string | null;
  head: { seq: string; mac: string } | null;
  checkpoints: { total: number; verified: number };
  problems: Problem[];
}

/**
 * Recalcula la cadena HMAC completa y la contrasta con los checkpoints. `rows` debe venir ordenado por seq. No
 * se detiene en el primer problema: informa todos para poder señalar exactamente qué filas están mal.
 *
 * - génesis: la primera fila encadenada debe ser AUDIT_CHAIN_GENESIS con prevMac y mac en ceros;
 * - cada fila siguiente: seq consecutivo, prevMac = mac anterior y mac recalculado con la clave;
 * - una fila sin mac DESPUÉS de la génesis es una inserción hecha sin la clave;
 * - cada checkpoint: la cadena debe llegar a su seq y tener allí el mismo mac (si no, se truncó o se reescribió).
 */
export async function verifyChain(
  rows: AsyncIterable<AuditDbRow>,
  key: string,
  checkpoints: Checkpoint[] = [],
): Promise<VerifyReport> {
  const problems: Problem[] = [];
  const macAt = new Map<string, string>();
  const wanted = new Set(checkpoints.map((c) => c.seq));
  let total = 0;
  let chained = 0;
  let unchained = 0;
  const legacy: VerifyReport['legacy'] = { count: 0, firstSeq: null, lastSeq: null };
  let genesisSeq: string | null = null;
  let prev: { seq: bigint; mac: string } | null = null;

  for await (const row of rows) {
    total += 1;
    if (row.mac === null) {
      if (genesisSeq === null) {
        legacy.count += 1;
        legacy.firstSeq ??= row.seq;
        legacy.lastSeq = row.seq;
      } else {
        unchained += 1;
        problems.push({
          code: 'UNCHAINED_ROW',
          seq: row.seq,
          message: `La fila ${row.seq} no tiene mac pero es posterior a la génesis: se insertó sin la clave`,
        });
      }
      continue;
    }

    chained += 1;
    const seq = BigInt(row.seq);
    if (wanted.has(row.seq)) macAt.set(row.seq, row.mac);

    if (prev === null) {
      // Primera fila encadenada: tiene que ser exactamente la génesis.
      genesisSeq = row.seq;
      if (row.action !== AUDIT_GENESIS_ACTION || row.prevMac !== ZERO_MAC || row.mac !== ZERO_MAC) {
        problems.push({
          code: 'GENESIS_INVALID',
          seq: row.seq,
          message: `La primera fila encadenada (${row.seq}) no es la génesis esperada (acción ${AUDIT_GENESIS_ACTION}, prevMac y mac en ceros)`,
        });
      }
      prev = { seq, mac: row.mac };
      continue;
    }

    if (row.action === AUDIT_GENESIS_ACTION) {
      problems.push({
        code: 'GENESIS_DUPLICATE',
        seq: row.seq,
        message: `Hay otra fila génesis en la posición ${row.seq}`,
      });
    }
    if (seq !== prev.seq + 1n) {
      const first = prev.seq + 1n;
      problems.push({
        code: 'GAP',
        seq: first.toString(),
        message:
          seq > first
            ? `Faltan las filas ${first} a ${seq - 1n} (hueco antes de ${row.seq})`
            : `El orden de seq no es creciente en ${row.seq}`,
      });
    }
    if (row.prevMac !== prev.mac) {
      problems.push({
        code: 'BROKEN_LINK',
        seq: row.seq,
        message: `La fila ${row.seq} no enlaza con el mac de la fila anterior (${prev.seq})`,
      });
    }
    // El mac se recalcula con el prevMac GUARDADO: así una fila alterada se señala a sí misma sin arrastrar a las demás.
    const expected = computeMac(key, row.prevMac ?? '', row);
    if (row.mac !== expected) {
      problems.push({
        code: 'BAD_MAC',
        seq: row.seq,
        message: `El mac de la fila ${row.seq} no coincide: la fila fue alterada o insertada sin la clave`,
      });
    }
    prev = { seq, mac: row.mac };
  }

  if (genesisSeq === null) {
    problems.push({
      code: 'EMPTY_CHAIN',
      seq: null,
      message: 'No hay ninguna fila encadenada: falta la génesis (¿se borró la cadena?)',
    });
  }

  let verified = 0;
  for (const cp of checkpoints) {
    if (prev === null || prev.seq < BigInt(cp.seq)) {
      problems.push({
        code: 'TRUNCATED',
        seq: prev ? prev.seq.toString() : null,
        message: `La cadena termina en ${prev ? prev.seq : 'ninguna fila'} pero el checkpoint llega a ${cp.seq}: faltan filas (truncamiento)`,
      });
      continue;
    }
    const mac = macAt.get(cp.seq);
    if (mac === undefined) {
      problems.push({
        code: 'CHECKPOINT_MISSING',
        seq: cp.seq,
        message: `La fila ${cp.seq} del checkpoint ya no existe en la cadena`,
      });
    } else if (mac !== cp.mac) {
      problems.push({
        code: 'CHECKPOINT_MISMATCH',
        seq: cp.seq,
        message: `El mac de la fila ${cp.seq} difiere del checkpoint: la cadena fue reescrita`,
      });
    } else {
      verified += 1;
    }
  }

  return {
    ok: problems.length === 0,
    rows: { total, unchained, chained },
    legacy,
    genesisSeq,
    head: prev ? { seq: prev.seq.toString(), mac: prev.mac } : null,
    checkpoints: { total: checkpoints.length, verified },
    problems,
  };
}

/** Informe legible para la terminal. */
export function formatReport(report: VerifyReport): string {
  const lines = [
    `Cadena de auditoría: ${report.rows.chained} fila(s) encadenada(s), ${report.legacy.count} anterior(es) a la cadena.`,
  ];
  if (report.legacy.count > 0) {
    lines.push(
      `  Sin cadena (anteriores a la génesis, E-5): seq ${report.legacy.firstSeq} a ${report.legacy.lastSeq}; no se pueden verificar.`,
    );
  }
  if (report.head) lines.push(`  Última fila: seq ${report.head.seq}, mac ${report.head.mac.slice(0, 16)}…`);
  lines.push(`  Checkpoints verificados: ${report.checkpoints.verified} de ${report.checkpoints.total}.`);
  if (report.ok) {
    lines.push('RESULTADO: CADENA ÍNTEGRA.');
  } else {
    lines.push(`RESULTADO: SE DETECTARON ${report.problems.length} PROBLEMA(S):`);
    for (const p of report.problems) lines.push(`  [${p.code}] ${p.message}`);
  }
  return lines.join('\n');
}
