/**
 * Módulo de rendimiento P12 para AlertaSegura.
 *
 * S4-10: Preparación de casos y generador reproducible.
 * S4-11: Benchmark cronometrado individual y por lote.
 */

export {
  assertNoSecretsInDataset,
  generateP12Dataset,
  type P12BenchmarkItem,
  type P12Dataset,
  type P12DatasetMetadata,
  type P12GeneratorOptions,
} from './dataset-generator.ts';
