#!/usr/bin/env node
/**
 * scripts/evidence/g4/regresion.mjs
 *
 * Utilidad de preparación y ejecución de regresión G1, G2 y G3 para el GATE G4 (S4-30 / S4-31).
 *
 * Características:
 *  - Inspecciona y reproduce las pruebas de regresión existentes de G1, G2 y G3.
 *  - Enruta todas las evidencias dinámicamente bajo `docs/evidence/g4/regresion-*` (o `--out-dir`).
 *  - Protección estricta: prohíbe de forma estricta cualquier sobrescritura en `docs/evidence/g1`, `g2` o `g3`.
 *  - Modo simulación (--simular / --dry-run): valida rutas, mapeo de suites y precondiciones sin ejecutar servicios.
 *  - Diagnóstico de entorno (--check-env): verifica disponibilidad de Node, Chrome, Docker, BD y puertos.
 *  - Soporte de proxy con modo válido (--proxy-mode <modo>, por defecto 'pasar'; modos válidos: pasar, alterar-mensaje, alterar-fecha, alterar-manifiesto, borrar-eventos, estado-antiguo).
 *  - Captura de auditoría principal en archivo de salida.
 *  - Control de fallos: la ejecución en vivo devuelve código de salida no cero (1) ante cualquier error.
 *
 * Uso:
 *   node scripts/evidence/g4/regresion.mjs --help
 *   node scripts/evidence/g4/regresion.mjs --simular [--out-report docs/evidence/g4/regresion-procedimiento/simulacion-verificacion.json]
 *   node scripts/evidence/g4/regresion.mjs --check-env
 *   node scripts/evidence/g4/regresion.mjs --gate g1 [--base http://localhost:3000/api/v1]
 */

import { execSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { homedir, platform } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, '../../../');

// Argumentos CLI
const argv = process.argv.slice(2);
const hasFlag = (f) => argv.includes(f);
const getArg = (name, fallback = null) => {
  const idx = argv.indexOf(name);
  return idx >= 0 && argv[idx + 1] ? argv[idx + 1] : fallback;
};

// Ayuda
if (hasFlag('--help') || hasFlag('-h')) {
  printHelp();
  process.exit(0);
}

// Opciones principales
const IS_DRY_RUN = hasFlag('--simular') || hasFlag('--dry-run');
const CHECK_ENV_ONLY = hasFlag('--check-env');
const GATE = (getArg('--gate', 'all') || 'all').toLowerCase();
const STEP_ID = getArg('--step', null);
const OUT_REPORT = getArg('--out-report', null);

// Parámetros de red y entorno
const API_BASE = getArg('--base', process.env.G1_API_BASE || process.env.G2_API_BASE || 'http://localhost:3000/api/v1');
const WEB_BASE = getArg('--web', process.env.G3_WEB || 'http://localhost:5173');
const API_CONTAINER = getArg('--api-container', process.env.G2_API_CONTAINER || 'infra-api-1');
const PG_CONTAINER = getArg('--pg-container', process.env.G2_PG_CONTAINER || 'infra-postgres-1');
const ROOT_DIR = getArg('--root-dir', join(homedir(), '.alertasegura-lab', 'root'));
const ROOT_JWK = getArg('--root-jwk', join(ROOT_DIR, 'root.public.jwk.json'));
const PROXY_PORT = Number(getArg('--proxy-port', '8443'));
const VALID_PROXY_MODES = ['pasar', 'alterar-mensaje', 'alterar-fecha', 'alterar-manifiesto', 'borrar-eventos', 'estado-antiguo'];
const PROXY_MODE = getArg('--proxy-mode', 'pasar');

if (!VALID_PROXY_MODES.includes(PROXY_MODE) && PROXY_MODE !== 'all') {
  console.error(`Error: Modo de proxy no válido: '${PROXY_MODE}'. Modos permitidos: ${VALID_PROXY_MODES.join(', ')}, all`);
  process.exit(1);
}

// Carpetas de evidencia dinámicas (derivadas de --out-dir)
const OUT_BASE = resolve(REPO_ROOT, getArg('--out-dir', 'docs/evidence/g4'));
const OUT_G1 = resolve(OUT_BASE, 'regresion-g1');
const OUT_G2 = resolve(OUT_BASE, 'regresion-g2');
const OUT_G3 = resolve(OUT_BASE, 'regresion-g3');
const OUT_G3_BROWSER = resolve(OUT_G3, 'navegador');
const OUT_G3_PROXY = resolve(OUT_G3, 'proxy');
const OUT_PROC = resolve(OUT_BASE, 'regresion-procedimiento');

/** Formatea una ruta absoluta a ruta relativa a la raíz del repositorio con separador slash normalizado. */
function rel(absPath) {
  return relative(REPO_ROOT, absPath).split(sep).join('/');
}

/**
 * Validador estricto de seguridad:
 * Ninguna ruta de salida puede apuntar a docs/evidence/g1, g2 o g3.
 */
function assertSafePath(targetPath, label = 'ruta') {
  const resolved = resolve(REPO_ROOT, targetPath);
  const forbiddenDirs = [
    resolve(REPO_ROOT, 'docs/evidence/g1'),
    resolve(REPO_ROOT, 'docs/evidence/g2'),
    resolve(REPO_ROOT, 'docs/evidence/g3'),
  ];

  for (const forbidden of forbiddenDirs) {
    if (resolved === forbidden || resolved.startsWith(forbidden + sep)) {
      throw new Error(`[SEGURIDAD] Prohibido sobrescribir evidencia histórica: ${label} (${resolved}) apunta a ${forbidden}`);
    }
  }

  const allowedG4 = resolve(REPO_ROOT, 'docs/evidence/g4');
  if (!resolved.startsWith(allowedG4 + sep) && resolved !== allowedG4) {
    throw new Error(`[SEGURIDAD] Todas las evidencias de G4 deben quedar bajo docs/evidence/g4. Recibido: ${resolved}`);
  }

  return resolved;
}

// Verificación de seguridad de rutas de salida iniciales
assertSafePath(OUT_G1, 'OUT_G1');
assertSafePath(OUT_G2, 'OUT_G2');
assertSafePath(OUT_G3, 'OUT_G3');
assertSafePath(OUT_G3_BROWSER, 'OUT_G3_BROWSER');
assertSafePath(OUT_G3_PROXY, 'OUT_G3_PROXY');
assertSafePath(OUT_PROC, 'OUT_PROC');

/**
 * Definición dinámica de los pasos de regresión utilizando rutas derivadas de OUT_BASE.
 */
function buildRegressionSteps() {
  const outG1Rel = rel(OUT_G1);
  const outG2Rel = rel(OUT_G2);
  const outG3BrowserRel = rel(OUT_G3_BROWSER);
  const outG3ProxyRel = rel(OUT_G3_PROXY);

  return [
    // ========== G1 ==========
    {
      id: 'g1-acceptance',
      gate: 'g1',
      pruebas: ['P01', 'P02a', 'P02b', 'P09'],
      titulo: 'Aceptación G1 (Login, CSRF, Roles, Borradores Bolivia, Rate Limiting)',
      comando: `node tests/security/g1-acceptance.mjs --base ${API_BASE} --out ${outG1Rel}`,
      execArgs: ['tests/security/g1-acceptance.mjs', '--base', API_BASE, '--out', outG1Rel],
      runner: 'node',
      outDir: OUT_G1,
      archivosSalida: ['P01.json', 'P02a.json', 'P02b.json', 'P09.json'],
      precondiciones: [
        'PostgreSQL en marcha con migraciones y roles (`alertasegura_app`)',
        'Seed aplicado (`SEED_ADMIN_*`, `SEED_AUDITOR_*`)',
        'API en marcha y sana en /health',
        'Firmante en marcha y accesible para la API',
        'Variables de entorno del seed en .env',
        'Advertencia: P09 agota intencionalmente la cuota de login; reiniciar API si se repite inmediatamente',
      ],
    },
    {
      id: 'p13-verification',
      gate: 'g1',
      pruebas: ['P13'],
      titulo: 'P13: Interoperabilidad criptográfica Node.js <-> Web Crypto nativo',
      comando: `pnpm --filter @alertasegura/verification exec vitest run -t P13 --reporter=json --outputFile=${rel(join(OUT_G1, 'P13-vitest.json'))}`,
      execArgs: ['--filter', '@alertasegura/verification', 'exec', 'vitest', 'run', '-t', 'P13', '--reporter=json', `--outputFile=${resolve(OUT_G1, 'P13-vitest.json')}`],
      runner: 'pnpm',
      outDir: OUT_G1,
      archivosSalida: ['P13-vitest.json'],
      precondiciones: [
        'Node.js >= 24',
        'Paquetes compartidos compilados (`pnpm build:packages`)',
        'Sin dependencia de base de datos ni red (prueba puramente algorítmica)',
      ],
    },

    // ========== G2 ==========
    {
      id: 'g2-acceptance',
      gate: 'g2',
      pruebas: ['P02c', 'P03', 'P06', 'P07', 'P15', 'P16'],
      titulo: 'Aceptación G2 (Autorización emisores, Inmutabilidad SQL, Aislamiento Docker P15, Tipos de documento P16)',
      comando: `node tests/security/g2-acceptance.mjs --base ${API_BASE} --api-container ${API_CONTAINER} --pg-container ${PG_CONTAINER} --root-jwk ${ROOT_JWK} --out ${outG2Rel}`,
      execArgs: [
        'tests/security/g2-acceptance.mjs',
        '--base', API_BASE,
        '--api-container', API_CONTAINER,
        '--pg-container', PG_CONTAINER,
        '--root-jwk', ROOT_JWK,
        '--out', outG2Rel,
      ],
      runner: 'node',
      outDir: OUT_G2,
      archivosSalida: ['P02c.json', 'P03.json', 'P06.json', 'P07.json', 'P15.json', 'P15-salida.txt', 'P16.json'],
      precondiciones: [
        'Perfil Docker g2 en ejecución (`docker compose -f infra/compose.yml --env-file .env --profile g2 up -d --build --wait`)',
        `Contenedor de API disponible (${API_CONTAINER})`,
        `Contenedor de PostgreSQL disponible (${PG_CONTAINER})`,
        `Raíz de confianza pública en ${ROOT_JWK}`,
        'Script `infra/scripts/p15-api-isolation.sh` ejecutable',
        'Usuario alertasegura_app sin privilegios de UPDATE/DELETE/TRUNCATE sobre AlertaPublicada, EventoAlerta, EstadoAlerta, AuditLog',
      ],
    },

    // ========== G3 ==========
    {
      id: 'g3-browser',
      gate: 'g3',
      pruebas: ['P04', 'P05', 'P06', 'P10'],
      titulo: 'Aceptación G3 en Navegador Real (PWA: Revocación P04, Caducidad P05, Cancelación P06, Offline P10)',
      comando: `node tests/security/g3-browser.mjs --web ${WEB_BASE} --root-dir ${ROOT_DIR} --out ${outG3BrowserRel}`,
      execArgs: ['tests/security/g3-browser.mjs', '--web', WEB_BASE, '--root-dir', ROOT_DIR, '--out', outG3BrowserRel],
      runner: 'node',
      outDir: OUT_G3_BROWSER,
      archivosSalida: [
        'resultado.json',
        '01-base-vigente.png',
        '04-p04-no-confiable.png',
        '05-p04-evidencia.png',
        '06-p05-vencida.png',
        '07-p05-evidencia.png',
        '08-p06-cancelada-en-panel.png',
        '09-p06-cancelada-detalle.png',
        '10-p06-evento-falsificado.png',
        '11-p10-sin-red-no-comprobable.png',
        '12-p10-recarga-sin-red.png',
      ],
      precondiciones: [
        'Google Chrome instalado (ejecución headless)',
        'API en marcha con `TRUST_MANIFEST_FILE` vigente',
        'Web de producción en ejecución (`vite preview --port 5173` con `API_TARGET` hacia la API)',
        'Importante: el Service Worker solo se registra en la build de producción de Vite',
        'Raíz de laboratorio en `--root-dir` coincidente con la anclada en apps/web/src/trust/root.public.jwk.json',
        'Manifiesto de laboratorio renovado que autorice al emisor 1 (`pnpm trust:renew --hours 24`)',
      ],
    },
    {
      id: 'g3-proxy',
      gate: 'g3',
      pruebas: ['P11', 'P06b'],
      titulo: 'Aceptación G3 contra Proxy de Manipulación (tamper-proxy con modo explícito)',
      comando: `node tests/security/g3-proxy.mjs --proxy http://localhost:${PROXY_PORT} --mode ${PROXY_MODE} --direct ${WEB_BASE} --out ${outG3ProxyRel}`,
      execArgs: ['tests/security/g3-proxy.mjs', '--proxy', `http://localhost:${PROXY_PORT}`, '--mode', PROXY_MODE, '--direct', WEB_BASE, '--out', outG3ProxyRel],
      runner: 'node',
      outDir: OUT_G3_PROXY,
      archivosSalida: [
        `resultado-${PROXY_MODE}.json`,
      ],
      precondiciones: [
        'Web y API en ejecución directa en `WEB_BASE`',
        `tamper-proxy.mjs ejecutándose en modo '${PROXY_MODE}' en puerto ${PROXY_PORT} hacia ${WEB_BASE}`,
        'Chrome headless disponible',
        'Para la suite completa de G3, repetir en los 6 modos: pasar, alterar-mensaje, alterar-fecha, alterar-manifiesto, borrar-eventos, estado-antiguo',
        'La raíz de confianza pública del bundle entregado por el proxy no debe alterarse',
      ],
    },
    {
      id: 'p08-evidence',
      gate: 'g3',
      pruebas: ['P08'],
      titulo: 'P08: Detección de alteración e inserción maliciosa en AuditLog con audit:verify',
      comando: `pnpm --filter @alertasegura/database p08:evidence -- --mode p08 --out ${rel(join(OUT_G3, 'P08.json'))}`,
      execArgs: ['--filter', '@alertasegura/database', 'p08:evidence', '--', '--mode', 'p08', '--out', resolve(OUT_G3, 'P08.json')],
      runner: 'pnpm',
      outDir: OUT_G3,
      archivosSalida: ['P08.json'],
      precondiciones: [
        'Servidor PostgreSQL accesible con privilegios de creación de base de datos',
        'El script crea automáticamente una base desechable `alertasegura_p08_*`, la migra, la manipula y la destruye',
        '`AUDIT_HMAC_KEY` disponible o generada en memoria para el test',
        '`pnpm db:generate` ejecutado previamente',
      ],
    },
    {
      id: 'p08b-evidence',
      gate: 'g3',
      pruebas: ['P08b'],
      titulo: 'P08b: Detección de truncamiento de la bitácora mediante checkpoint externo',
      comando: `pnpm --filter @alertasegura/database p08:evidence -- --mode p08b --out ${rel(join(OUT_G3, 'P08b.json'))}`,
      execArgs: ['--filter', '@alertasegura/database', 'p08:evidence', '--', '--mode', 'p08b', '--out', resolve(OUT_G3, 'P08b.json')],
      runner: 'pnpm',
      outDir: OUT_G3,
      archivosSalida: ['P08b.json'],
      precondiciones: [
        'Igual que P08: requiere servidor PostgreSQL con usuario administrador',
        'Crea base desechable `alertasegura_p08b_*` y la destruye al terminar',
        'Comprueba que el truncamiento es indetectable sin checkpoint y detectable con checkpoint',
      ],
    },
    {
      id: 'audit-verify-principal',
      gate: 'g3',
      pruebas: ['Auditoría-Cadena'],
      titulo: 'Verificación de integridad de la cadena HMAC en la base de datos principal',
      comando: `pnpm audit:checkpoint && pnpm audit:verify > ${rel(join(OUT_G3, 'audit-verify-principal.txt'))}`,
      execArgs: ['audit:checkpoint', '&&', 'pnpm', 'audit:verify'],
      runner: 'custom',
      customExecute: () => {
        const outFilePath = resolve(OUT_G3, 'audit-verify-principal.txt');
        assertSafePath(outFilePath, 'audit-verify-principal.txt');
        try {
          const cpRes = execSync('pnpm audit:checkpoint', { cwd: REPO_ROOT, encoding: 'utf8' });
          const verRes = execSync('pnpm audit:verify', { cwd: REPO_ROOT, encoding: 'utf8' });
          writeFileSync(outFilePath, `${cpRes}\n${verRes}\n`, 'utf8');
          return true;
        } catch (err) {
          const errOutput = `${err?.stdout ?? ''}\n${err?.stderr ?? ''}\n${String(err)}`;
          writeFileSync(outFilePath, errOutput, 'utf8');
          return false;
        }
      },
      outDir: OUT_G3,
      archivosSalida: ['audit-verify-principal.txt'],
      precondiciones: [
        'Base principal con migraciones aplicadas y fila génesis intacta',
        'Variable `AUDIT_HMAC_KEY` configurada en .env',
        'Checkpoint guardado fuera de la base en `~/.alertasegura-lab/audit-checkpoints/`',
      ],
    },
  ];
}

/**
 * Comprobación de estado de un puerto TCP.
 */
function checkPort(port, host = '127.0.0.1', timeoutMs = 800) {
  return new Promise((res) => {
    const socket = createConnection({ port, host });
    socket.setTimeout(timeoutMs);
    socket.on('connect', () => {
      socket.destroy();
      res(true);
    });
    socket.on('timeout', () => {
      socket.destroy();
      res(false);
    });
    socket.on('error', () => res(false));
  });
}

/**
 * Diagnóstico del entorno.
 */
async function checkEnvironment() {
  const envReport = {
    fecha: new Date().toISOString(),
    plataforma: `${platform()} (${process.arch})`,
    nodeVersion: process.version,
    nodeValido: parseInt(process.version.slice(1).split('.')[0], 10) >= 24,
    envFileExists: existsSync(resolve(REPO_ROOT, '.env')),
    envExampleExists: existsSync(resolve(REPO_ROOT, '.env.example')),
    dockerDisponible: false,
    dockerVersion: null,
    chromeDisponible: false,
    chromePath: null,
    puertos: {},
  };

  // Docker
  try {
    const dOut = execSync('docker --version', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    envReport.dockerDisponible = true;
    envReport.dockerVersion = dOut;
  } catch {
    envReport.dockerDisponible = false;
  }

  // Chrome
  const chromeCandidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.CHROME_BIN,
  ].filter(Boolean);

  for (const c of chromeCandidates) {
    if (existsSync(c)) {
      envReport.chromeDisponible = true;
      envReport.chromePath = c;
      break;
    }
  }

  if (!envReport.chromeDisponible) {
    try {
      execSync('chrome --version', { stdio: 'ignore' });
      envReport.chromeDisponible = true;
      envReport.chromePath = 'chrome (en PATH)';
    } catch {}
  }

  // Puertos relevantes
  const portsToCheck = [
    { name: 'postgres_default', port: 5432 },
    { name: 'api_default', port: 3000 },
    { name: 'web_preview_default', port: 5173 },
    { name: 'proxy_test', port: PROXY_PORT },
  ];

  for (const p of portsToCheck) {
    envReport.puertos[p.name] = {
      port: p.port,
      escuchando: await checkPort(p.port),
    };
  }

  return envReport;
}

/**
 * Ejecución en modo simulación (Dry Run).
 */
async function runSimulation(selectedSteps) {
  console.log('\n========================================================================');
  console.log('   SIMULACIÓN Y VERIFICACIÓN SEGURA DE RUTAS DE REGRESIÓN G4 (S4-30)   ');
  console.log('========================================================================\n');

  const envDiag = await checkEnvironment();

  // Asegurar directorios de destino
  for (const dir of [OUT_G1, OUT_G2, OUT_G3, OUT_G3_BROWSER, OUT_G3_PROXY, OUT_PROC]) {
    assertSafePath(dir);
    mkdirSync(dir, { recursive: true });
  }

  const simulationResults = [];

  for (const step of selectedSteps) {
    // Validar seguridad de rutas de salida
    assertSafePath(step.outDir, `outDir de ${step.id}`);
    for (const f of step.archivosSalida) {
      assertSafePath(join(step.outDir, f), `archivo de salida ${f} de ${step.id}`);
    }

    const stepResult = {
      id: step.id,
      gate: step.gate.toUpperCase(),
      pruebas: step.pruebas,
      titulo: step.titulo,
      comando: step.comando,
      directorioSalida: rel(step.outDir),
      archivosSalidaEsperados: step.archivosSalida,
      rutasSalidaSeguras: true,
      sobrescribeHistorico: false,
      precondiciones: step.precondiciones,
      estadoSimulacion: 'VALIDADO_CORRECTO',
    };

    simulationResults.push(stepResult);

    console.log(`[GATE ${step.gate.toUpperCase()}] ${step.id}: ${step.titulo}`);
    console.log(`  Comando: ${step.comando}`);
    console.log(`  Salida:  ${rel(step.outDir)}`);
    console.log(`  Archivos esperados: ${step.archivosSalida.join(', ')}`);
    console.log(`  Rutas de salida: VALIDADAS (sin sobrescritura de g1, g2 ni g3)`);
    console.log('');
  }

  const limitations = [
    'Esta tarea (S4-30) prepara y valida rutas, mapeo y precondiciones de regresión; la ejecución live completa corresponde a S4-31.',
    'La simulación valida rutas de salida, mapeo y opciones --out dinámicas; no evalúa la sintaxis ejecutable en vivo de servicios no levantados.',
    'Docker daemon y contenedor PostgreSQL deben iniciarse antes de ejecutar los tests de integración en vivo.',
    'El archivo .env debe configurarse a partir de .env.example con credenciales y claves de prueba fuera de Git.',
    'P09 en G1 agota deliberadamente el rate limit de login; la API requiere reinicio entre tandas de pruebas de login.',
    'P15 en G2 requiere el perfil Docker g2 (`docker compose ... --profile g2 up`) con el contenedor api corriendo.',
    'G3 Navegador y Proxy requieren Google Chrome headless y la Web compilada en producción (`vite preview`).',
    'tamper-proxy.mjs requiere orquestar los 6 modos de ataque (pasar, alterar-mensaje, alterar-fecha, alterar-manifiesto, borrar-eventos, estado-antiguo).',
  ];

  const report = {
    tarea: 'S4-30',
    descripcion: 'Preparación de regresión G4: validación de rutas y mapeo de pruebas hacia docs/evidence/g4/regresion-*',
    fecha: new Date().toISOString(),
    entorno: envDiag,
    totalSuitesSimuladas: simulationResults.length,
    pasos: simulationResults,
    limitaciones: limitations,
    conclusion: 'La simulación validó exitosamente las rutas de salida, el mapeo de suites y las reglas de aislamiento sin sobrescribir evidencia histórica. La ejecución en vivo y emisión de veredictos finales corresponden a la tarea S4-31.',
  };

  if (OUT_REPORT) {
    const reportPath = resolve(REPO_ROOT, OUT_REPORT);
    assertSafePath(reportPath, 'OUT_REPORT');
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log(`>> Reporte de simulación guardado en: ${rel(reportPath)}`);
  }

  console.log('\n========================================================================');
  console.log('   RESULTADO DE SIMULACIÓN: VALIDACIÓN EXITOSA');
  console.log(`   Suites comprobadas: ${simulationResults.length}`);
  console.log(`   Seguridad de rutas: 100% verificado (G1, G2, G3 protegidos)`);
  console.log('========================================================================\n');

  return report;
}

/**
 * Función principal.
 */
async function main() {
  if (CHECK_ENV_ONLY) {
    console.log('\n--- DIAGNÓSTICO DE ENTORNO PARA REGRESIÓN G4 ---');
    const diag = await checkEnvironment();
    console.log(JSON.stringify(diag, null, 2));
    process.exit(0);
  }

  const allSteps = buildRegressionSteps();

  // Filtrar pasos por Gate o por Step ID
  let selected = allSteps;
  if (STEP_ID) {
    selected = selected.filter((s) => s.id === STEP_ID);
    if (selected.length === 0) {
      console.error(`Error: Paso no encontrado: ${STEP_ID}`);
      process.exit(1);
    }
  } else if (GATE !== 'all') {
    selected = selected.filter((s) => s.gate === GATE);
    if (selected.length === 0) {
      console.error(`Error: Gate no reconocido: '${GATE}'. Opciones: g1, g2, g3, all.`);
      process.exit(1);
    }
  }

  if (IS_DRY_RUN) {
    await runSimulation(selected);
    process.exit(0);
  }

  // Modo ejecución en vivo (tarea S4-31)
  console.log('\n========================================================================');
  console.log('   EJECUCIÓN EN VIVO DE REGRESIÓN G4');
  console.log('   Nota: La preparación y simulación de S4-30 se realiza con `--simular`.');
  console.log('========================================================================\n');

  const envDiag = await checkEnvironment();
  if (!envDiag.envFileExists) {
    console.error('ERROR: Archivo .env no encontrado en la raíz del repositorio.');
    console.error('Cree el archivo .env a partir de .env.example con las credenciales de prueba antes de la ejecución.');
    process.exit(1);
  }

  let failedCount = 0;

  for (const step of selected) {
    console.log(`>>> Ejecutando [${step.id}] (${step.gate.toUpperCase()}): ${step.titulo}`);
    assertSafePath(step.outDir);
    mkdirSync(step.outDir, { recursive: true });

    let stepOk = false;
    if (step.runner === 'custom' && typeof step.customExecute === 'function') {
      stepOk = step.customExecute();
    } else if (step.runner === 'pnpm') {
      const proc = spawnSync('pnpm', step.execArgs, { cwd: REPO_ROOT, stdio: 'inherit', env: process.env });
      stepOk = proc.status === 0;
    } else {
      const proc = spawnSync(process.execPath, step.execArgs, { cwd: REPO_ROOT, stdio: 'inherit', env: process.env });
      stepOk = proc.status === 0;
    }

    if (!stepOk) {
      console.error(`✘ Paso [${step.id}] finalizó con error.`);
      failedCount++;
    } else {
      console.log(`✔ Paso [${step.id}] completado exitosamente.`);
    }
  }

  if (failedCount > 0) {
    console.error(`\n[FALLO] ${failedCount} paso(s) fallaron durante la ejecución de regresión.`);
    process.exit(1);
  } else {
    console.log('\n[ÉXITO] Todos los pasos seleccionados se completaron sin errores.');
    process.exit(0);
  }
}

function printHelp() {
  console.log(`
Uso: node scripts/evidence/g4/regresion.mjs [opciones]

Opciones de ejecución:
  --help, -h                 Muestra esta pantalla de ayuda y finaliza.
  --simular, --dry-run       Valida rutas, opciones --out y precondiciones sin ejecutar servicios.
  --check-env                Revisa el estado de Node, Chrome, Docker y puertos locales.
  --gate <g1|g2|g3|all>      Filtra los pasos a simular o ejecutar por Gate (por defecto: all).
  --step <id>                Ejecuta o simula un único paso (p.ej. g1-acceptance, g2-acceptance, p13-verification).
  --out-report <ruta>        Guarda el reporte JSON con los resultados de la simulación o verificación.
  --out-dir <ruta>           Directorio base de salida de G4 (por defecto: docs/evidence/g4).

Parámetros de conexión y entorno:
  --base <url>               URL base de la API (por defecto: http://localhost:3000/api/v1).
  --web <url>                URL base de la PWA web (por defecto: http://localhost:5173).
  --api-container <name>     Nombre del contenedor de la API para Docker (por defecto: infra-api-1).
  --pg-container <name>      Nombre del contenedor de PostgreSQL (por defecto: infra-postgres-1).
  --root-dir <ruta>          Ruta de la raíz de laboratorio (por defecto: ~/.alertasegura-lab/root).
  --root-jwk <ruta>          Ruta al archivo root.public.jwk.json de laboratorio.
  --proxy-port <puerto>      Puerto local para tamper-proxy (por defecto: 8443).
  --proxy-mode <modo>        Modo de manipulación para tamper-proxy (por defecto: pasar).
                             Modos válidos: pasar, alterar-mensaje, alterar-fecha, alterar-manifiesto, borrar-eventos, estado-antiguo.

Reglas de seguridad:
  * Prohibición absoluta de sobrescribir docs/evidence/g1, docs/evidence/g2 o docs/evidence/g3.
  * Todas las salidas se escriben dinámicamente bajo docs/evidence/g4/regresion-*.
`);
}

main().catch((err) => {
  console.error('[ERROR FATAL]', err);
  process.exit(1);
});
