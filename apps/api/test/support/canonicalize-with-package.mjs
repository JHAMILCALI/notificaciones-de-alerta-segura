// Canonicaliza con el `canonicalize` REAL de @alertasegura/verification (ESM puro; la API corre como CommonJS).
// Entra un arreglo JSON por stdin y sale otro con la cadena canónica de cada elemento.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const entry = path.resolve(import.meta.dirname, '../../../../packages/verification/dist/index.js');
const { canonicalize } = await import(pathToFileURL(entry).href);
const values = JSON.parse(readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify(values.map((v) => canonicalize(v))));
