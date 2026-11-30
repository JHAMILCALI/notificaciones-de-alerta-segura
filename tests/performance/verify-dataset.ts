#!/usr/bin/env node
/**
 * Comprobación de verificación para S4-10 (Preparación P12).
 *
 * Ejecuta el generador reproducible de 500 alertas firmadas, comprueba que el
 * verificador real del proyecto (`verifyAlerta`) acepta las 500 como VIGENTE,
 * y verifica que las entradas alteradas son rechazadas con el estado esperado.
 *
 * Registra entorno, hardware, commit, comando, tiempos y resultado en
 * `docs/evidence/g4/p12/resultado-s4-10.json`.
 *
 * Uso:
 *   node tests/performance/verify-dataset.ts [--count 500] [--out docs/evidence/g4/p12/resultado-s4-10.json]
 */

import { execSync as exec } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertNoSecretsInDataset,
  generateP12Dataset,
  type P12BenchmarkItem,
  type P12Dataset,
} from './dataset-generator.ts';
import { verifyAlerta, type ResultadoAlerta } from '../../packages/verification/dist/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../..');

// Argumentos CLI
const args = process.argv.slice(2);
function getArg(flag: string, fallback: string): string {
  const idx = args.indexOf(flag);
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : fallback;
}

const targetCount = parseInt(getArg('--count', '500'), 10);
const targetSeed = parseInt(getArg('--seed', '42'), 10);
const relOutPath = getArg('--out', 'docs/evidence/g4/p12/resultado-s4-10.json');

// Directorio estrictamente permitido para salvaguardar evidencia histórica (G1-G3)
const allowedDir = path.resolve(projectRoot, 'docs/evidence/g4/p12');
const outPath = path.isAbsolute(relOutPath)
  ? path.normalize(relOutPath)
  : path.normalize(path.resolve(projectRoot, relOutPath));

// Verificación estricta de ruta de salida para impedir sobrescribir G1-G3
const relToAllowed = path.relative(path.normalize(allowedDir), outPath);
if (relToAllowed.startsWith('..') || path.isAbsolute(relToAllowed) || relToAllowed === '' || outPath.endsWith(path.sep)) {
  console.error(`[Error de Seguridad] La ruta de salida '--out' (${relOutPath}) queda fuera del directorio permitido (${path.relative(projectRoot, allowedDir)}).`);
  console.error('Para proteger la evidencia histórica de G1, G2 y G3, solo se permite escribir bajo docs/evidence/g4/p12/.');
  process.exit(1);
}

function getGitInfo() {
  try {
    const commit = exec('git rev-parse HEAD', { cwd: projectRoot, encoding: 'utf8' }).trim();
    const branch = exec('git branch --show-current', { cwd: projectRoot, encoding: 'utf8' }).trim();
    const isClean = exec('git status --porcelain', { cwd: projectRoot, encoding: 'utf8' }).trim().length === 0;
    return { commit, branch, isClean };
  } catch {
    return { commit: 'unknown', branch: 'unknown', isClean: false };
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))];
}

async function main() {
  console.log('='.repeat(70));
  console.log('  AlertaSegura · S4-10: Comprobación de Preparación P12');
  console.log('='.repeat(70));

  const git = getGitInfo();
  const cpus = os.cpus();
  const envInfo = {
    nodeVersion: process.version,
    platform: os.platform(),
    osRelease: os.release(),
    osType: os.type(),
    arch: os.arch(),
    cpuModel: cpus[0]?.model ?? 'Unknown CPU',
    cpuCores: cpus.length,
    totalRamGb: Number((os.totalmem() / 1024 ** 3).toFixed(2)),
    freeRamGb: Number((os.freemem() / 1024 ** 3).toFixed(2)),
    gitCommit: git.commit,
    gitBranch: git.branch,
  };

  console.log(`[Entorno] Node ${envInfo.nodeVersion} | ${envInfo.cpuModel} (${envInfo.cpuCores} cores) | RAM ${envInfo.totalRamGb} GB`);
  console.log(`[Git] Commit: ${envInfo.gitCommit} | Rama: ${envInfo.gitBranch}`);
  console.log(`[Configuración] Cantidad objetivo: ${targetCount} | Semilla: ${targetSeed}`);

  // -------------------------------------------------------------------------
  // FASE 1: Generación y Firma (FUERA del tramo cronometrado de S4-11)
  // -------------------------------------------------------------------------
  console.log('\n[Fase 1] Generando dataset sintético y claves efímeras...');
  const tGenStart = performance.now();
  const dataset: P12Dataset = await generateP12Dataset({
    count: targetCount,
    seed: targetSeed,
    includeAltered: true,
  });
  const tGenEnd = performance.now();
  const genDurationMs = tGenEnd - tGenStart;

  console.log(`✓ Generación completada en ${genDurationMs.toFixed(2)} ms.`);
  console.log(`  - Alertas válidas creadas: ${dataset.valid.length}`);
  console.log(`  - Casos alterados creados: ${dataset.altered.length}`);
  console.log(`  - Clave raíz kid: ${dataset.metadata.keyIdRoot}`);
  console.log(`  - Clave firmante kid: ${dataset.metadata.keyIdSigner}`);

  // Verificación de seguridad: no debe haber claves privadas
  assertNoSecretsInDataset(dataset);
  console.log('✓ Verificación de seguridad superada: sin material de clave privada en memoria serializable.');

  // -------------------------------------------------------------------------
  // FASE 2: Comprobación con el Verificador Real (`verifyAlerta`)
  // -------------------------------------------------------------------------
  console.log(`\n[Fase 2] Verificando las ${targetCount} alertas válidas con verifyAlerta()...`);

  const validResults: { id: string; estado: string; decidida_por: string | null; durationMs: number }[] = [];
  const durations: number[] = [];
  let validPassed = 0;
  let validFailed = 0;

  const tVerifyBatchStart = performance.now();

  for (const item of dataset.valid) {
    const tItemStart = performance.now();
    const result: ResultadoAlerta = await verifyAlerta(item.input);
    const itemDuration = performance.now() - tItemStart;

    durations.push(itemDuration);

    const ok = result.estado === item.expected.estado && result.decidida_por === item.expected.decidida_por;
    if (ok) {
      validPassed++;
    } else {
      validFailed++;
      console.error(`  ✕ Fallo en alerta ${item.id}: esperado ${item.expected.estado}, obtenido ${result.estado}`);
    }

    validResults.push({
      id: item.id,
      estado: result.estado,
      decidida_por: result.decidida_por,
      durationMs: Number(itemDuration.toFixed(4)),
    });
  }

  const tVerifyBatchEnd = performance.now();
  const totalBatchVerifyMs = tVerifyBatchEnd - tVerifyBatchStart;

  // Estadísticas de verificación válida
  durations.sort((a, b) => a - b);
  const minMs = durations[0] ?? 0;
  const maxMs = durations[durations.length - 1] ?? 0;
  const sumMs = durations.reduce((acc, d) => acc + d, 0);
  const avgMs = sumMs / (durations.length || 1);
  const p50Ms = percentile(durations, 50);
  const p95Ms = percentile(durations, 95);

  console.log(`✓ Verificación de lote terminada en ${totalBatchVerifyMs.toFixed(2)} ms.`);
  console.log(`  - Aceptadas como VIGENTE: ${validPassed} / ${dataset.valid.length}`);
  console.log(`  - Fallidas: ${validFailed}`);
  console.log(`  - Tiempo promedio individual: ${avgMs.toFixed(3)} ms`);
  console.log(`  - p50: ${p50Ms.toFixed(3)} ms | p95: ${p95Ms.toFixed(3)} ms | min: ${minMs.toFixed(3)} ms | max: ${maxMs.toFixed(3)} ms`);

  // -------------------------------------------------------------------------
  // FASE 3: Comprobación de Casos Alterados (Deben ser Rechazados)
  // -------------------------------------------------------------------------
  console.log('\n[Fase 3] Verificando rechazo de casos alterados...');

  let alteredPassed = 0;
  let alteredFailed = 0;
  const alteredDetails: Array<{
    id: string;
    tipo: string;
    descripcion: string;
    esperado: { estado: string; decidida_por: string | null };
    obtenido: { estado: string; decidida_por: string | null };
    correcto: boolean;
    durationMs: number;
  }> = [];

  for (const item of dataset.altered) {
    const tItemStart = performance.now();
    const result: ResultadoAlerta = await verifyAlerta(item.input);
    const itemDuration = performance.now() - tItemStart;

    const correcto =
      result.estado === item.expected.estado && result.decidida_por === item.expected.decidida_por;

    if (correcto) {
      alteredPassed++;
      console.log(`  ✓ Caso '${item.id}': Rechazado correctamente como ${result.estado} (decidida_por: ${result.decidida_por})`);
    } else {
      alteredFailed++;
      console.error(
        `  ✕ Caso '${item.id}': Fallo. Esperado [${item.expected.estado}, ${item.expected.decidida_por}], obtenido [${result.estado}, ${result.decidida_por}]`,
      );
    }

    alteredDetails.push({
      id: item.id,
      tipo: item.tamperInfo?.type ?? 'alteracion_desconocida',
      descripcion: item.tamperInfo?.description ?? '',
      esperado: item.expected,
      obtenido: {
        estado: result.estado,
        decidida_por: result.decidida_por,
      },
      correcto,
      durationMs: Number(itemDuration.toFixed(4)),
    });
  }

  // -------------------------------------------------------------------------
  // FASE 4: Guardado de Evidencia Estructurada
  // -------------------------------------------------------------------------
  const evaluacionExitosa = validPassed === targetCount && validFailed === 0 && alteredFailed === 0 && alteredPassed > 0;

  const evidencia = {
    tarea: 'S4-10',
    descripcion: 'Preparación de 500 alertas firmadas válidas y casos alterados para P12',
    timestamp: new Date().toISOString(),
    criteriosAceptacion: {
      alertasValidasObjetivo: targetCount,
      alertasValidasAprobadas: validPassed,
      casosAlteradosEvaluados: dataset.altered.length,
      casosAlteradosRechazados: alteredPassed,
      generacionFueraDelTramoCronometrado: true,
      clavesEfemerasSinSecretosEnGit: true,
      resultadoGlobal: evaluacionExitosa ? 'APROBADO' : 'FALLIDO',
    },
    entorno: envInfo,
    comandoExacto: `node tests/performance/verify-dataset.ts --count ${targetCount} --seed ${targetSeed} --out ${relOutPath}`,
    tiempos: {
      duracionGeneracionYFirmaMs: Number(genDurationMs.toFixed(2)),
      duracionVerificacionLote500Ms: Number(totalBatchVerifyMs.toFixed(2)),
      tiempoMedioIndividualMs: Number(avgMs.toFixed(3)),
      p50Ms: Number(p50Ms.toFixed(3)),
      p95Ms: Number(p95Ms.toFixed(3)),
      minMs: Number(minMs.toFixed(3)),
      maxMs: Number(maxMs.toFixed(3)),
    },
    datasetMetadata: dataset.metadata,
    notas: {
      seedYReproducibilidad:
        'La semilla fija el contenido sintético de los documentos (UUIDs, zonas, tipos, severidades y mensajes), garantizando reproducibilidad idéntica. Las claves ECDSA P-256 (raíz y firmante) son efímeras y se generan frescas en RAM en cada ejecución.',
      trazabilidadCommit: `Evidencia capturada con HEAD en ${envInfo.gitCommit} sobre la rama ${envInfo.gitBranch}.`,
    },
    casosAlterados: alteredDetails,
    primerosCasosValidos: validResults.slice(0, 5),
    ultimosCasosValidos: validResults.slice(-5),
  };

  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(evidencia, null, 2)}\n`, 'utf8');

  console.log('\n' + '='.repeat(70));
  console.log(`[Resultado] Evidencia guardada en: ${outPath}`);
  console.log(`[Resultado Global] ${evaluacionExitosa ? `✓ APROBADO (${targetCount} válidos, alteradas rechazadas)` : '✕ FALLIDO'}`);
  console.log('='.repeat(70));

  if (!evaluacionExitosa) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Error fatal durante la comprobación S4-10:', err);
  process.exit(1);
});
