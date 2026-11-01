#!/usr/bin/env node
/**
 * Genera los iconos PNG de la PWA (S3-46) sin dependencias: un escudo-alerta (signo de exclamación blanco
 * sobre el color de la marca) en 192 y 512 px, y una versión «maskable» con margen de seguridad.
 * Uso: node apps/web/scripts/make-icons.mjs   →  apps/web/public/icon-192.png, icon-512.png, icon-maskable-512.png
 */
import { crc32, deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
mkdirSync(out, { recursive: true });

const BRAND = [0x8f, 0x1d, 0x17]; // --primary
const WHITE = [0xff, 0xff, 0xff];

/** Dibuja el icono en un lienzo `size`×`size`; `safe` reduce el dibujo para la máscara adaptable. */
function draw(size, { rounded, safe }) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = safe ? 0.66 : 0.9;
  const cx = size / 2;
  const half = (size * scale) / 2;
  const radius = rounded ? size * 0.18 : 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      // Fondo: cuadrado completo (maskable) o con esquinas redondeadas.
      const dx = Math.max(Math.abs(x + 0.5 - cx) - (cx - radius), 0);
      const dy = Math.max(Math.abs(y + 0.5 - cx) - (cx - radius), 0);
      const inside = dx * dx + dy * dy <= radius * radius || radius === 0;
      let color = inside ? BRAND : null;
      // Signo de exclamación: barra + punto, dentro del área segura.
      const u = (x + 0.5 - cx) / half;
      const v = (y + 0.5 - cx) / half;
      const bar = Math.abs(u) <= 0.14 - (v + 0.6) * 0.04 && v >= -0.62 && v <= 0.22;
      const dot = u * u + (v - 0.5) * (v - 0.5) <= 0.17 * 0.17;
      if (inside && (bar || dot)) color = WHITE;
      if (color) pixels.set([...color, 255], i);
    }
  }
  return pixels;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size, options) {
  const raw = draw(size, options);
  const rows = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    rows[y * (size * 4 + 1)] = 0; // filtro «none»
    raw.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, size, options] of [
  ['icon-192.png', 192, { rounded: true, safe: false }],
  ['icon-512.png', 512, { rounded: true, safe: false }],
  ['icon-maskable-512.png', 512, { rounded: false, safe: true }],
]) {
  writeFileSync(join(out, name), png(size, options));
  console.log(`Escrito public/${name} (${size}×${size})`);
}
