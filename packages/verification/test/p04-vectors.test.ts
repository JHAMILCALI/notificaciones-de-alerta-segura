import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { verifyAlerta } from '../src/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(resolve(here, '../../../tests/fixtures/crypto/p04-vectors.json'), 'utf8');

interface Envelope {
  payload_canonico: string;
  hash_payload: string;
  firma: string;
  key_id: string;
}
const fixture = JSON.parse(raw) as {
  rootJwk: { kty: 'EC'; crv: 'P-256'; x: string; y: string };
  ahora: string;
  vectors: Array<{
    id: string;
    description: string;
    input: { alerta: Envelope; eventos: Envelope[]; estado: Envelope; manifiesto: Envelope; versionMinimaVista: number };
    expected: { estado: string; decidida_por: string | null };
  }>;
};

describe('P04: clave ajena o revocada (vectores versionados)', () => {
  it('el fixture contiene solo material público', () => {
    expect(fixture.rootJwk).not.toHaveProperty('d');
    expect(raw).not.toMatch(/"d"\s*:/);
    expect(raw).not.toMatch(/PRIVATE KEY/);
  });

  it('cubre una clave ajena y una clave revocada, ambas NO_CONFIABLE', () => {
    const noConfiables = fixture.vectors.filter((v) => v.expected.estado === 'NO_CONFIABLE').map((v) => v.id);
    expect(noConfiables).toContain('clave-ajena');
    expect(noConfiables).toContain('clave-revocada');
  });

  for (const vector of fixture.vectors) {
    it(`${vector.id}: ${vector.description}`, async () => {
      const result = await verifyAlerta({ ...vector.input, rootJwk: fixture.rootJwk, ahora: new Date(fixture.ahora) });
      expect({ estado: result.estado, decidida_por: result.decidida_por }).toEqual(vector.expected);
    });
  }
});
