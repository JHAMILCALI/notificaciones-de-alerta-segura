import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AuditService } from '../src/modules/audit/audit.service';
import { createTestApp, type TestApp } from './support/app';

const DATABASE_DIR = path.resolve(__dirname, '../../../packages/database');
const TSX = require.resolve('tsx/cli', { paths: [DATABASE_DIR] });

interface Evidence {
  aprobada: boolean;
  baseDesechable: string;
  baseEliminada: boolean;
  manipulacion: { alteredSeq: string; insertedSeq: string };
  verificadorTrasManipular: {
    exitCode: number;
    problemas: Array<{ code: string; seq: string | null }>;
  };
  sinCheckpoint?: { exitCode: number; detectado: boolean };
}

interface CliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

describe('S3-14 / S3-15: audit:checkpoint y audit:verify (comandos reales)', () => {
  let t: TestApp;
  let dir: string;
  const key = () => t.config.auditHmacKey;

  const run = (
    script: string,
    args: string[] = [],
    extraEnv: NodeJS.ProcessEnv = {},
  ): CliResult => {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      DATABASE_URL: process.env.TEST_OWNER_DATABASE_URL,
      DATABASE_MIGRATION_URL: process.env.TEST_OWNER_DATABASE_URL,
      AUDIT_HMAC_KEY: key(),
      ...extraEnv,
    };
    const res = spawnSync(
      process.execPath,
      [TSX, path.join('lab', script), ...args],
      {
        cwd: DATABASE_DIR,
        env,
        encoding: 'utf8',
      },
    );
    return {
      exitCode: res.status ?? -1,
      stdout: res.stdout,
      stderr: res.stderr,
    };
  };

  beforeAll(async () => {
    t = await createTestApp();
    dir = mkdtempSync(path.join(os.tmpdir(), 'as-cli-'));
    // Más de 10 filas: el orden de seq debe ser numérico, no de texto (1, 10, 11… 2).
    const audit = t.app.get(AuditService);
    for (let i = 0; i < 12; i += 1) {
      await audit.record({
        action: 'AUTH_LOGOUT',
        outcome: 'SUCCESS',
        targetId: `cli-${i}`,
      });
    }
  });
  afterAll(async () => {
    await t.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('audit:verify de una cadena íntegra → código 0 y informe JSON ok', () => {
    const file = path.join(dir, 'vacio.jsonl');
    const res = run('audit-verify.ts', ['--json', '--checkpoint-file', file]);
    expect(res.exitCode).toBe(0);
    const report = JSON.parse(res.stdout) as {
      ok: boolean;
      rows: { chained: number };
      problems: unknown[];
    };
    expect(report.ok).toBe(true);
    expect(report.problems).toEqual([]);
    expect(report.rows.chained).toBeGreaterThan(12);
  });

  it('sin checkpoints el informe en texto avisa de que un truncamiento no se detectaría', () => {
    const res = run('audit-verify.ts', [
      '--checkpoint-file',
      path.join(dir, 'ninguno.jsonl'),
    ]);
    expect(res.exitCode).toBe(0);
    expect(res.stdout).toContain('CADENA ÍNTEGRA');
    expect(res.stdout).toContain('no hay checkpoints');
  });

  it('audit:checkpoint añade una línea por ejecución, fuera del repositorio, sin escribir la clave', () => {
    const file = path.join(dir, 'sub', 'cps.jsonl');
    expect(
      run('audit-checkpoint.ts', ['--checkpoint-file', file]).exitCode,
    ).toBe(0);
    const audit = t.app.get(AuditService);
    return audit
      .record({ action: 'AUTH_LOGOUT', outcome: 'SUCCESS' })
      .then(() => {
        expect(
          run('audit-checkpoint.ts', ['--checkpoint-file', file]).exitCode,
        ).toBe(0);
        const lines = readFileSync(file, 'utf8').trim().split('\n');
        expect(lines).toHaveLength(2);
        const [a, b] = lines.map(
          (l) => JSON.parse(l) as { seq: string; mac: string; at: string },
        );
        expect(BigInt(b?.seq ?? '0')).toBeGreaterThan(BigInt(a?.seq ?? '0'));
        expect(a?.mac).toMatch(/^[0-9a-f]{64}$/);
        expect(a?.at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
        expect(Object.keys(a ?? {}).sort()).toEqual(['at', 'mac', 'seq']);
        expect(readFileSync(file, 'utf8')).not.toContain(key());

        // con los checkpoints anotados la verificación sigue en 0 y los contrasta
        const res = run('audit-verify.ts', [
          '--json',
          '--checkpoint-file',
          file,
        ]);
        expect(res.exitCode).toBe(0);
        expect(JSON.parse(res.stdout)).toMatchObject({
          checkpoints: { total: 2, verified: 2 },
        });
      });
  });

  it('un checkpoint dentro del repositorio se rechaza (código 2): el archivo debe vivir fuera', () => {
    const inside = path.resolve(__dirname, 'no-debe-existir.jsonl');
    const res = run('audit-checkpoint.ts', ['--checkpoint-file', inside]);
    expect(res.exitCode).toBe(2);
    expect(res.stderr).toContain('dentro del repositorio');
  });

  it('sin AUDIT_HMAC_KEY → código 2 (no se pudo verificar); con otra clave → 1 y todas las filas señaladas', () => {
    const file = path.join(dir, 'k.jsonl');
    const missing = run('audit-verify.ts', ['--checkpoint-file', file], {
      AUDIT_HMAC_KEY: '',
    });
    expect(missing.exitCode).toBe(2);
    expect(missing.stderr).toContain('AUDIT_HMAC_KEY');

    const wrong = run(
      'audit-verify.ts',
      ['--json', '--checkpoint-file', file],
      {
        AUDIT_HMAC_KEY: 'otra-clave-distinta-de-32-bytes-ok!!',
      },
    );
    expect(wrong.exitCode).toBe(1);
    const report = JSON.parse(wrong.stdout) as {
      problems: Array<{ code: string }>;
    };
    expect(report.problems.length).toBeGreaterThan(12);
    expect(new Set(report.problems.map((p) => p.code))).toEqual(
      new Set(['BAD_MAC']),
    );
  });

  it('un checkpoint con formato roto es un error, no se ignora', () => {
    const file = path.join(dir, 'roto.jsonl');
    writeFileSync(file, 'esto no es json\n');
    const res = run('audit-verify.ts', ['--checkpoint-file', file]);
    expect(res.exitCode).toBe(2);
    expect(res.stderr).toContain('no es JSON válido');
  });
});

describe('S3-34 / S3-35: P08 y P08b sobre bases desechables propias', () => {
  const runEvidence = (mode: 'p08' | 'p08b') => {
    const res = spawnSync(
      process.execPath,
      [TSX, path.join('lab', 'p08-evidence.ts'), '--mode', mode],
      {
        cwd: DATABASE_DIR,
        env: {
          ...process.env,
          DATABASE_MIGRATION_URL: process.env.TEST_OWNER_DATABASE_URL,
          DATABASE_URL: process.env.TEST_OWNER_DATABASE_URL,
        },
        encoding: 'utf8',
      },
    );
    return {
      exitCode: res.status,
      evidence: JSON.parse(res.stdout) as Evidence,
    };
  };

  it('P08: la fila alterada y la insertada se señalan con BAD_MAC y el verificador sale con 1', () => {
    const { exitCode, evidence } = runEvidence('p08');
    expect(exitCode).toBe(0);
    expect(evidence.aprobada).toBe(true);
    expect(evidence.baseDesechable).toMatch(/^alertasegura_p08_[0-9a-f]{8}$/);
    expect(evidence.baseEliminada).toBe(true);
    const flagged = evidence.verificadorTrasManipular.problemas.map(
      (p) => `${p.code}@${p.seq}`,
    );
    expect(flagged).toEqual([
      `BAD_MAC@${evidence.manipulacion.alteredSeq}`,
      `BAD_MAC@${evidence.manipulacion.insertedSeq}`,
    ]);
    expect(evidence.verificadorTrasManipular.exitCode).toBe(1);
  }, 90_000);

  it('P08b: tras un checkpoint, borrar las últimas filas se detecta (TRUNCATED); sin checkpoint no se vería', () => {
    const { exitCode, evidence } = runEvidence('p08b');
    expect(exitCode).toBe(0);
    expect(evidence.aprobada).toBe(true);
    expect(evidence.baseDesechable).toMatch(/^alertasegura_p08b_[0-9a-f]{8}$/);
    expect(
      evidence.verificadorTrasManipular.problemas.map(
        (p: { code: string }) => p.code,
      ),
    ).toContain('TRUNCATED');
    expect(evidence.sinCheckpoint).toEqual({ exitCode: 0, detectado: false });
  }, 90_000);
});
