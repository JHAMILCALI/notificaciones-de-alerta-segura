import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from 'dotenv';
import { Client } from 'pg';
import { appendToChain, createPrismaClient } from '../src/index';
import type { VerifyReport } from '../src/audit-verify';

// El cwd de pnpm es packages/database; el .env está en la raíz del monorepo.
config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

/**
 * P08 (S3-34) y P08b (S3-35): evidencia de que manipular la bitácora se detecta.
 *
 *   pnpm --filter @alertasegura/database p08:evidence -- --mode p08|p08b [--out archivo.json]
 *
 * SEGURIDAD: el script NO acepta una base de destino. Crea su PROPIA base desechable (alertasegura_p08_… /
 * alertasegura_p08b_…) en el servidor del propietario, la migra, la manipula y la elimina al terminar. Nunca
 * toca alertasegura, alertasegura_shiro ni la de otro agente. La clave HMAC es aleatoria para esta ejecución y no
 * se imprime ni se guarda.
 */
const MODE = process.argv.includes('--mode') ? process.argv[process.argv.indexOf('--mode') + 1] : undefined;
const OUT = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : undefined;
if (MODE !== 'p08' && MODE !== 'p08b') {
  console.error('Uso: p08:evidence -- --mode p08|p08b [--out archivo.json]');
  process.exit(2);
}

const DB_PREFIX = MODE === 'p08' ? 'alertasegura_p08_' : 'alertasegura_p08b_';
const ROWS = 20;
const DATABASE_DIR = path.resolve(__dirname, '..');
const TSX = require.resolve('tsx/cli', { paths: [DATABASE_DIR] });
const PRISMA = require.resolve('prisma/build/index.js', { paths: [DATABASE_DIR] });

interface VerifyRun {
  exitCode: number;
  report: (VerifyReport & { database: string; at: string }) | null;
}

function runLab(script: string, env: NodeJS.ProcessEnv, args: string[] = []) {
  const res = spawnSync(process.execPath, [TSX, path.join('lab', script), ...args], {
    cwd: DATABASE_DIR,
    env,
    encoding: 'utf8',
  });
  return { exitCode: res.status ?? -1, stdout: res.stdout, stderr: res.stderr };
}

function verify(env: NodeJS.ProcessEnv, checkpointFile: string): VerifyRun {
  const run = runLab('audit-verify.ts', env, ['--json', '--checkpoint-file', checkpointFile]);
  let report: VerifyRun['report'] = null;
  try {
    report = JSON.parse(run.stdout) as VerifyRun['report'];
  } catch {
    /* sin JSON: error de uso o de conexión (código 2) */
  }
  return { exitCode: run.exitCode, report };
}

async function main(): Promise<void> {
  const ownerUrl = process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL;
  if (!ownerUrl) throw new Error('Falta DATABASE_MIGRATION_URL o DATABASE_URL (rol propietario) en el .env de la raíz.');

  const dbName = `${DB_PREFIX}${randomBytes(4).toString('hex')}`;
  if (!new RegExp(`^${DB_PREFIX}[0-9a-f]{8}$`).test(dbName)) throw new Error('Nombre de base inesperado');
  const adminUrl = new URL(ownerUrl);
  adminUrl.pathname = '/postgres';
  const dbUrl = new URL(ownerUrl);
  dbUrl.pathname = `/${dbName}`;

  const key = randomBytes(32).toString('hex'); // efímera: solo vive en esta ejecución
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'as-p08-'));
  const checkpointFile = path.join(tmp, 'checkpoints.jsonl');
  const emptyCheckpoints = path.join(tmp, 'sin-checkpoints.jsonl');
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: dbUrl.toString(),
    DATABASE_MIGRATION_URL: dbUrl.toString(),
    AUDIT_HMAC_KEY: key,
  };

  const steps: Array<Record<string, unknown>> = [];
  const log = (step: string, detail: Record<string, unknown> = {}) => steps.push({ step, ...detail });

  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  let created = false;
  let evidence: Record<string, unknown> = {};
  try {
    await admin.query(`CREATE DATABASE "${dbName}"`);
    created = true;
    log('base desechable creada', { database: dbName });

    execFileSync(process.execPath, [PRISMA, 'migrate', 'deploy'], { cwd: DATABASE_DIR, env, stdio: 'pipe' });
    log('migraciones aplicadas (incluye la fila génesis)');

    const prisma = createPrismaClient({ connectionString: dbUrl.toString(), maxConnections: 2 });
    try {
      for (let i = 1; i <= ROWS; i += 1) {
        await prisma.$transaction((tx) =>
          appendToChain(tx, key, {
            action: 'ACCESS_DENIED',
            outcome: 'DENIED',
            targetType: 'prueba',
            targetId: `fila-${i}`,
            metadata: { i },
          }),
        );
      }
    } finally {
      await prisma.$disconnect();
    }
    log(`${ROWS} registros añadidos con appendToChain`);

    const baseline = verify(env, checkpointFile);
    log('audit:verify de la cadena intacta', { exitCode: baseline.exitCode });
    const cp = runLab('audit-checkpoint.ts', env, ['--checkpoint-file', checkpointFile]);
    if (cp.exitCode !== 0) {
      const why = (baseline.report?.problems ?? []).slice(0, 3).map((p) => p.message).join(' | ');
      throw new Error(`audit:checkpoint falló (${cp.exitCode}): ${cp.stderr.trim()} ${why}`);
    }
    const checkpoint = readFileSync(checkpointFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { seq: string });
    log('audit:checkpoint anotado fuera de la base', { exitCode: cp.exitCode, seq: checkpoint[0]?.seq });

    const owner = new Client({ connectionString: dbUrl.toString() });
    await owner.connect();
    let tampered: Record<string, unknown> = {};
    try {
      // El propietario puede saltarse el trigger append-only: justo lo que la cadena debe delatar.
      await owner.query('ALTER TABLE "AuditLog" DISABLE TRIGGER "AuditLog_no_update_delete"');
      log('trigger AuditLog_no_update_delete DESACTIVADO (solo en la base desechable)');
      if (MODE === 'p08') {
        const alteredSeq = '10';
        await owner.query(`UPDATE "AuditLog" SET "targetId" = 'ALTERADO' WHERE seq = $1::bigint`, [alteredSeq]);
        const head = (await owner.query<{ seq: string; mac: string }>(
          'SELECT seq::text AS seq, mac FROM "AuditLog" ORDER BY "AuditLog".seq DESC LIMIT 1',
        )).rows[0];
        const insertedSeq = (BigInt(head?.seq ?? '0') + 1n).toString();
        await owner.query(
          `INSERT INTO "AuditLog" (id, seq, action, outcome, "targetType", "targetId", metadata, "prevMac", mac)
           VALUES (gen_random_uuid(), $1::bigint, 'ACCESS_DENIED', 'DENIED', 'prueba', 'FALSA', '{"falsa":true}'::jsonb, $2, $3)`,
          [insertedSeq, head?.mac, 'f'.repeat(64)],
        );
        tampered = { alteredSeq, insertedSeq };
        log('fila alterada e inserción de una fila falsa', tampered);
      } else {
        const keep = ROWS - 3; // se borran las últimas filas tras el checkpoint
        const gone = await owner.query(`DELETE FROM "AuditLog" WHERE seq > $1::bigint`, [BigInt(keep) + 1n]);
        tampered = { deletedRows: gone.rowCount, lastSeqKept: (BigInt(keep) + 1n).toString() };
        log('últimas filas borradas tras el checkpoint', tampered);
      }
    } finally {
      await owner.query('ALTER TABLE "AuditLog" ENABLE TRIGGER "AuditLog_no_update_delete"');
      await owner.end();
      log('trigger AuditLog_no_update_delete restaurado');
    }

    const detected = verify(env, checkpointFile);
    log('audit:verify tras la manipulación', { exitCode: detected.exitCode });
    const problems = detected.report?.problems ?? [];

    let extra: Record<string, unknown> = {};
    let passed: boolean;
    if (MODE === 'p08') {
      const flagged = new Set(problems.filter((p) => p.code === 'BAD_MAC').map((p) => p.seq));
      passed =
        baseline.exitCode === 0 &&
        detected.exitCode === 1 &&
        flagged.has(tampered.alteredSeq as string) &&
        flagged.has(tampered.insertedSeq as string);
    } else {
      // Sin checkpoint, quitar las últimas filas deja una cadena que sigue siendo válida: por eso existe el checkpoint.
      const blind = verify(env, emptyCheckpoints);
      log('audit:verify SIN checkpoint (límite conocido)', { exitCode: blind.exitCode });
      extra = { sinCheckpoint: { exitCode: blind.exitCode, detectado: blind.exitCode !== 0 } };
      passed =
        baseline.exitCode === 0 &&
        detected.exitCode === 1 &&
        problems.some((p) => p.code === 'TRUNCATED') &&
        blind.exitCode === 0;
    }

    evidence = {
      prueba: MODE === 'p08' ? 'P08' : 'P08b',
      descripcion:
        MODE === 'p08'
          ? 'Con el rol propietario y el trigger desactivado se altera una fila y se inserta una falsa; audit:verify las señala'
          : 'Con el rol propietario y el trigger desactivado se borran las últimas filas tras un checkpoint; audit:verify detecta el truncamiento',
      fecha: new Date().toISOString(),
      baseDesechable: dbName,
      baseEliminada: true,
      pasos: steps,
      manipulacion: tampered,
      verificadorTrasManipular: { exitCode: detected.exitCode, problemas: problems, informe: detected.report },
      ...extra,
      aprobada: passed,
    };
    if (JSON.stringify(evidence).includes(key)) throw new Error('La evidencia contiene la clave: abortado');
    if (!passed) process.exitCode = 1;
  } finally {
    if (created) await admin.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    await admin.end();
    rmSync(tmp, { recursive: true, force: true });
  }

  const text = `${JSON.stringify(evidence, null, 2)}\n`;
  if (OUT) {
    mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
    writeFileSync(OUT, text);
  }
  process.stdout.write(text);
}

main().catch((error: unknown) => {
  console.error('[p08]', error instanceof Error ? error.message : error);
  process.exit(2);
});
