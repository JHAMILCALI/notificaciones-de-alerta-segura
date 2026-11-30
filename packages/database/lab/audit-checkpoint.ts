import { verifyChain } from '../src/audit-verify';
import { appendCheckpoint, AuditCliError, connect, loadAuditConfig, readCheckpoints, streamRows } from './audit-common';

/**
 * pnpm audit:checkpoint [--checkpoint-file <ruta>]
 * Añade {"seq","mac","at"} de la última fila encadenada a un JSONL FUERA de la base y del repositorio. Así, quien
 * trunque la bitácora no puede borrar también la prueba de que existían esas filas. Nunca escribe la clave.
 * Antes de anotar comprueba la cadena: no se firma (con un checkpoint) una cadena que ya está manipulada.
 */
async function main(): Promise<number> {
  const cfg = loadAuditConfig(process.argv.slice(2));
  const previous = readCheckpoints(cfg.checkpointFile);
  const client = await connect(cfg.databaseUrl);
  try {
    const report = await verifyChain(streamRows(client), cfg.hmacKey, previous);
    if (!report.ok || !report.head) {
      console.error(`[audit:checkpoint] No se anota: la cadena no está íntegra (${report.problems.length} problema(s)). Ejecute pnpm audit:verify.`);
      return 1;
    }
    appendCheckpoint(cfg.checkpointFile, { seq: report.head.seq, mac: report.head.mac, at: new Date().toISOString() });
    console.log(`[audit:checkpoint] seq ${report.head.seq} anotado en ${cfg.checkpointFile} (${previous.length + 1} checkpoint(s)).`);
    return 0;
  } finally {
    await client.end();
  }
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error('[audit:checkpoint]', error instanceof AuditCliError ? error.message : error);
    process.exit(2);
  },
);
