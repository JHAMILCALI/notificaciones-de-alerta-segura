import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from 'dotenv';
import { Client } from 'pg';
import type { AuditDbRow, Checkpoint } from '../src/audit-verify';

// El cwd de pnpm es packages/database; el .env está en la raíz del monorepo.
config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

const REPO_ROOT = path.resolve(__dirname, '../../..');
const PAGE = 2000;

export class AuditCliError extends Error {}

export interface AuditCliConfig {
  databaseUrl: string;
  databaseName: string;
  hmacKey: string;
  checkpointFile: string;
}

export function loadAuditConfig(argv: string[]): AuditCliConfig {
  const databaseUrl = process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL;
  if (!databaseUrl) throw new AuditCliError('Falta DATABASE_MIGRATION_URL o DATABASE_URL (revise el .env de la raíz).');
  const hmacKey = process.env.AUDIT_HMAC_KEY;
  if (!hmacKey) throw new AuditCliError('Falta AUDIT_HMAC_KEY (revise el .env de la raíz).');
  const databaseName = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ''));

  const flag = argv.indexOf('--checkpoint-file');
  const fromArg = flag >= 0 ? argv[flag + 1] : undefined;
  const file =
    fromArg ||
    process.env.AUDIT_CHECKPOINT_FILE ||
    path.join(os.homedir(), '.alertasegura-lab', 'audit-checkpoints', `${databaseName}.jsonl`);
  const checkpointFile = path.resolve(file);
  // Un checkpoint dentro del repositorio se versionaría o viajaría con él: pierde su razón de ser (E-4).
  const rel = path.relative(REPO_ROOT, checkpointFile);
  if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
    throw new AuditCliError(`El archivo de checkpoints (${checkpointFile}) está dentro del repositorio; use una ruta externa.`);
  }
  return { databaseUrl, databaseName, hmacKey, checkpointFile };
}

export async function connect(url: string): Promise<Client> {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

/** Recorre AuditLog por orden de seq en páginas (keyset), sin cargar toda la tabla en memoria. */
export async function* streamRows(client: Client): AsyncGenerator<AuditDbRow> {
  let after = '-1';
  for (;;) {
    const { rows } = await client.query<AuditDbRow>(
      `SELECT seq::text AS seq, "occurredAt", action, outcome::text AS outcome, "actorId"::text AS "actorId",
              "targetType", "targetId", ip, "userAgent", metadata, "prevMac", mac
         FROM "AuditLog" WHERE seq > $1::bigint ORDER BY "AuditLog".seq ASC LIMIT $2`, // la columna, no el alias de texto
      [after, PAGE],
    );
    for (const row of rows) yield row;
    if (rows.length < PAGE) return;
    after = (rows[rows.length - 1] as AuditDbRow).seq;
  }
}

/** Lee el JSONL de checkpoints; una línea ilegible es un error (podría ser un intento de borrar evidencia). */
export function readCheckpoints(file: string): Checkpoint[] {
  if (!existsSync(file)) return [];
  const out: Checkpoint[] = [];
  readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (!line.trim()) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        throw new AuditCliError(`${file}:${i + 1} no es JSON válido`);
      }
      const cp = parsed as Partial<Checkpoint>;
      if (typeof cp.seq !== 'string' || !/^\d+$/.test(cp.seq) || typeof cp.mac !== 'string' || !/^[0-9a-f]{64}$/.test(cp.mac)) {
        throw new AuditCliError(`${file}:${i + 1} no tiene la forma {"seq","mac","at"}`);
      }
      out.push({ seq: cp.seq, mac: cp.mac, at: typeof cp.at === 'string' ? cp.at : undefined });
    });
  return out;
}

export function appendCheckpoint(file: string, cp: Required<Checkpoint>): void {
  mkdirSync(path.dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify({ seq: cp.seq, mac: cp.mac, at: cp.at })}\n`);
}
