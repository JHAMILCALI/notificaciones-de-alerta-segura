# Módulo de Rendimiento P12 — Generador y Contrato de Benchmark

Este directorio contiene los artefactos preparados por **S4-10 (Antigravity)** para la tarea **S4-11 (Codex Rendimiento)**, conforme al plan oficial de la semana 4 ([`docs/plan-semana4.md`](../../docs/plan-semana4.md) §1, §4, §5) y el protocolo de entornos G4 ([`docs/coordination/semana4-entornos.md`](../../docs/coordination/semana4-entornos.md)).

---

## 1. Responsabilidades y Separación de Fases

| Tarea | Dueño | Responsabilidad |
|---|---|---|
| **S4-10** | Antigravity Preparación | Generador reproducible de 500 alertas firmadas válidas y casos alterados. Claves efímeras, datos sintéticos y comprobación base de aceptación. |
| **S4-11** | Codex Rendimiento | Medición cronometrada (individual y lote de 500 alertas). Estadísticas p50, p95, máximo, total y reporte de cumplimiento frente a las metas de la propuesta. |

> [!IMPORTANT]
> **Aislamiento cronométrico:** La generación de pares de claves y la firma de manifiestos, alertas y estados **deben ejecutarse antes de iniciar el cronómetro** de medición (`performance.now()`). La medición de S4-11 debe medir exclusivamente la ejecución de `verifyAlerta()`.

---

## 2. Contrato Técnico para el Agente S4-11

### 2.1 Archivos del Módulo

- **Generador programático:** [`tests/performance/dataset-generator.ts`](./dataset-generator.ts) (o importando desde [`tests/performance/index.ts`](./index.ts)).
- **Comprobación reproducible:** [`tests/performance/verify-dataset.ts`](./verify-dataset.ts).
- **Evidencia estructurada:** [`docs/evidence/g4/p12/resultado-s4-10.json`](../../docs/evidence/g4/p12/resultado-s4-10.json).

### 2.2 Firma de la Función Principal

```typescript
import { generateP12Dataset, type P12Dataset, type P12GeneratorOptions } from './dataset-generator.ts';

export interface P12GeneratorOptions {
  /** Cantidad de alertas válidas a generar (por defecto: 500) */
  count?: number;
  /** Fecha de referencia fija para evaluación determinista (por defecto: 2026-11-08T12:00:00Z) */
  ahora?: Date;
  /** Semilla para el generador pseudoaleatorio determinista (por defecto: 42) */
  seed?: number;
  /** UUID del emisor autorizado (por defecto: UUID sintético oficial) */
  emitterId?: string;
  /** Si debe incluir casos alterados para pruebas negativas (por defecto: true) */
  includeAltered?: boolean;
}

export async function generateP12Dataset(options?: P12GeneratorOptions): Promise<P12Dataset>;
```

### 2.3 Estructura del Conjunto de Datos (`P12Dataset`)

```typescript
export interface P12Dataset {
  /** Exactamente N (500) casos válidos listos para `verifyAlerta(item.input)` */
  valid: P12BenchmarkItem[];
  /** Casos alterados para verificar el rechazo criptográfico o de confianza */
  altered: P12BenchmarkItem[];
  /** Raíz de confianza pública (JWK pública sin material privado) */
  rootJwk: PublicJwk;
  /** Fecha de referencia asociada al dataset */
  ahora: Date;
  /** Metadatos de auditoría y reproducibilidad */
  metadata: P12DatasetMetadata;
}

export interface P12BenchmarkItem {
  id: string; // ej. "alerta-0001"
  index: number; // 0..499
  /** Entrada completa y pura, compatible directamente con `verifyAlerta(item.input)` */
  input: VerifyAlertaInput;
  expected: {
    estado: 'VIGENTE' | 'MANIPULADA' | 'NO_CONFIABLE' | 'NO_COMPROBABLE' | 'CANCELADA' | 'VENCIDA';
    decidida_por: ComprobacionId | null;
  };
  tamperInfo?: {
    type: 'payload_tampered' | 'signature_corrupted' | 'unauthorized_emitter';
    description: string;
  };
}
```

---

## 3. Guía de Uso para el Benchmark S4-11

### 3.1 Medición de Alerta Individual (con Calentamiento y 30+ Muestras)

```typescript
import { generateP12Dataset } from './tests/performance/dataset-generator.ts';
import { verifyAlerta } from './packages/verification/dist/index.js';

// 1. Preparación previa (FUERA del cronómetro)
const dataset = await generateP12Dataset({ count: 500, seed: 42 });
const sampleInput = dataset.valid[0].input;

// 2. Calentamiento (warmup) del motor V8
for (let i = 0; i < 5; i++) {
  await verifyAlerta(sampleInput);
}

// 3. Mediciones individuales repetidas (ej. 30 repeticiones)
const samples: number[] = [];
for (let i = 0; i < 30; i++) {
  const t0 = performance.now();
  const res = await verifyAlerta(sampleInput);
  const t1 = performance.now();
  if (res.estado !== 'VIGENTE') throw new Error('Fallo inesperado de verificación');
  samples.push(t1 - t0);
}

// 4. Calcular p50, p95, promedio, min, max
```

### 3.2 Medición de Lote Completo de 500 Alertas

```typescript
// 1. Preparación previa (FUERA del cronómetro)
const dataset = await generateP12Dataset({ count: 500, seed: 42 });

// 2. Cronometrar únicamente el bucle de verificación
const tStart = performance.now();
for (const item of dataset.valid) {
  const res = await verifyAlerta(item.input);
  if (res.estado !== 'VIGENTE') throw new Error(`Alerta ${item.id} no fue VIGENTE`);
}
const totalBatchDurationMs = performance.now() - tStart;
console.log(`Lote de 500 verificado en ${totalBatchDurationMs.toFixed(2)} ms`);
```

### 3.3 Verificación de Entradas Alteradas

```typescript
for (const altered of dataset.altered) {
  const res = await verifyAlerta(altered.input);
  // Ninguna entrada alterada puede resultar en 'VIGENTE'
  if (res.estado === 'VIGENTE') throw new Error(`Alerta alterada ${altered.id} fue aceptada como VIGENTE`);
  // Debe coincidir con la expectativa documentada
  if (res.estado !== altered.expected.estado || res.decidida_por !== altered.expected.decidida_por) {
    throw new Error(`Resultado de rechazo inesperado para ${altered.id}`);
  }
}
```

---

## 4. Casos Alterados Incluidos

1. **`alterada-01-payload-manipulado`**: Mensaje alterado tras la firma. El hash SHA-256 se recalcula para simular un atacante que intenta engañar comprobaciones superficiales de integridad, pero la firma ECDSA P-256 no es recalculada.
   - **Resultado esperado:** `estado: 'MANIPULADA'`, `decidida_por: 'firma_alerta'`.
2. **`alterada-02-firma-corrupta`**: La firma ECDSA P-1363 en base64url tiene un bit alterado.
   - **Resultado esperado:** `estado: 'MANIPULADA'`, `decidida_por: 'firma_alerta'`.
3. **`alterada-03-emisor-no-autorizado`**: La alerta está correctamente firmada por una clave confiable del manifiesto, pero el `emisor_id` (UUID sintético) no figura en `emisores_autorizados` del manifiesto (regla B1 de la propuesta).
   - **Resultado esperado:** `estado: 'NO_CONFIABLE'`, `decidida_por: 'clave_confiable'`.

---

## 5. Seguridad y Diseño Criptográfico

- **Distinción entre Semilla (`seed`) y Claves Efímeras:**
  - La **semilla** (`seed`, por defecto `42`) alimenta el generador pseudoaleatorio determinista (Mulberry32) para fijar el contenido sintético de los documentos (UUIDs v4, departamento, municipio, tipo de alerta, severidad y mensaje). Con la misma semilla, el contenido de las alertas es 100% determinista e idéntico entre ejecuciones.
  - Las **claves ECDSA P-256** (raíz y firmante) son efímeras y se generan frescas en RAM en cada ejecución mediante `generateKeyPairSync('ec', { namedCurve: 'P-256' })` utilizando la entropía criptográfica del sistema operativo. Esto garantiza que nunca se reutilicen claves privadas estáticas ni se versionen secretos. En consecuencia, cada corrida produce identificadores de clave (`kid`) y firmas digitales nuevos sobre el contenido determinista reproducible.
- **Sin secretos en Git ni dependencias extras:** No se crearon ni modificaron archivos `.env`, no se requieren variables de entorno secretas ni se agregaron librerías externas.
- **Protección de Evidencia Histórica:** El script `verify-dataset.ts` restringe estrictamente el argumento `--out` a rutas dentro de `docs/evidence/g4/p12/`, rechazando cualquier intento de sobrescribir evidencias históricas de G1, G2 o G3.
- **Datos sintéticos realistas:** Se utilizan los catálogos oficiales de Bolivia (`DEPARTAMENTOS`, `TIPOS_ALERTA`, `NIVELES_ALERTA`) de `@alertasegura/shared` y municipios bolivianos reales.
- **Conformidad de esquemas:** Todos los documentos generados cumplen estrictamente con `AlertaDocumentoSchema`, `EstadoDocumentoSchema` y `ManifiestoDocumentoSchema`.

---

## 6. Comprobación y Reproducibilidad

Para ejecutar la verificación completa y regenerar la evidencia:

```bash
node tests/performance/verify-dataset.ts --count 500 --seed 42 --out docs/evidence/g4/p12/resultado-s4-10.json
```
