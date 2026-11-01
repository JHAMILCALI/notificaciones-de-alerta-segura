import { formatReport, verifyChain } from '../src/audit-verify';
import { AuditCliError, connect, loadAuditConfig, readCheckpoints, streamRows } from './audit-common';

/**
 * pnpm audit:verify [--json] [--checkpoint-file <ruta>]
 * Recalcula la cadena HMAC completa y la contrasta con los checkpoints. Códigos de salida:
 *   0 cadena íntegra · 1 se detectó alguna manipulación · 2 error de uso o de conexión (no se pudo verificar).
 */
async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const cfg = loadAuditConfig(argv);
  const checkpoints = readCheckpoints(cfg.checkpointFile);
  const client = await connect(cfg.databaseUrl);
  try {
    const report = await verifyChain(streamRows(client), cfg.hmacKey, checkpoints);
    if (argv.includes('--json')) {
      console.log(JSON.stringify({ database: cfg.databaseName, at: new Date().toISOString(), ...report }, null, 2));
    } else {
      console.log(`Base: ${cfg.databaseName} · checkpoints: ${cfg.checkpointFile}`);
      if (checkpoints.length === 0) console.log('  AVISO: no hay checkpoints; un truncamiento no se podría detectar (pnpm audit:checkpoint).');
      console.log(formatReport(report));
    }
    return report.ok ? 0 : 1;
  } finally {
    await client.end();
  }
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error('[audit:verify]', error instanceof AuditCliError ? error.message : error);
    process.exit(2);
  },
);
