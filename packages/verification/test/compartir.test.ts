import { describe, expect, it } from 'vitest';
import {
  COMPARTIBLE_MAX_CARACTERES,
  decodeCompartible,
  encodeCompartible,
  verifyDocument,
  VerificationError,
} from '../src/index.ts';
import { alerta, makeKey, signDocument } from './helpers.ts';

describe('alerta compartible (enlace / QR)', () => {
  it('ida y vuelta: recupera los mismos sobres, con el hash recalculado, y la firma sigue verificando', async () => {
    const key = await makeKey();
    const a = signDocument(alerta(key.kid), key);
    const e = signDocument({ ...alerta(key.kid), mensaje: 'Estado de prueba válido.' }, key);
    const texto = encodeCompartible({ alerta: a, estado: e });
    expect(texto).toMatch(/^[A-Za-z0-9_.~-]+$/);
    const out = await decodeCompartible(texto);
    expect(out.alerta).toEqual(a);
    expect(out.estado).toEqual(e);
    expect(out.eventos).toEqual([]);
    await expect(verifyDocument({ envelope: out.alerta, jwk: key.jwk, tipoEsperado: 'ALERTA' })).resolves.toMatchObject({ tipo_doc: 'ALERTA' });
  });

  it('acepta un enlace completo y sin estado', async () => {
    const key = await makeKey();
    const a = signDocument(alerta(key.kid), key);
    const out = await decodeCompartible(`https://alertas.example/v#${encodeCompartible({ alerta: a })}`);
    expect(out.alerta).toEqual(a);
    expect(out.estado).toBeNull();
  });

  it('una alerta de mensaje habitual cabe en un QR (< 2 KB); la de mensaje máximo sigue cabiendo en un enlace', async () => {
    const key = await makeKey();
    const habitual = signDocument({ ...alerta(key.kid), mensaje: 'á'.repeat(200) }, key);
    expect(encodeCompartible({ alerta: habitual }).length).toBeLessThan(2000);
    // 1000 caracteres de 2 bytes: excede un QR (≈2,9 KB) pero el enlace lo admite; la interfaz lo avisa.
    const maxima = signDocument({ ...alerta(key.kid), mensaje: 'á'.repeat(1000) }, key);
    expect(encodeCompartible({ alerta: maxima }).length).toBeLessThan(COMPARTIBLE_MAX_CARACTERES);
  });

  it('un payload alterado ya no verifica: el hash se recalcula, no se confía en el texto', async () => {
    const key = await makeKey();
    const a = signDocument(alerta(key.kid), key);
    const [version, sobre] = encodeCompartible({ alerta: a }).split('~') as [string, string];
    const [payload, firma, kid] = sobre.split('.') as [string, string, string];
    const alterado = `${version}~${payload.slice(0, -4)}AAAA.${firma}.${kid}~`;
    const out = await decodeCompartible(alterado);
    await expect(verifyDocument({ envelope: out.alerta, jwk: key.jwk, tipoEsperado: 'ALERTA' })).rejects.toBeInstanceOf(VerificationError);
  });

  it.each([
    ['vacía', ''],
    ['solo espacios', '   '],
    ['versión desconocida', '9~a.b.c'],
    ['sin alerta', '1~'],
    ['caracteres no permitidos', '1~abc def.x.y'],
    ['sobre con dos partes', '1~abc.def'],
    ['base64url imposible', `1~${'A'.repeat(5)}.${'A'.repeat(86)}.${'A'.repeat(43)}`],
    ['firma de longitud errónea', `1~AAAA.AAAA.${'A'.repeat(43)}`],
    ['demasiado grande', `1~${'A'.repeat(COMPARTIBLE_MAX_CARACTERES)}`],
  ])('rechaza %s', async (_nombre, texto) => {
    await expect(decodeCompartible(texto)).rejects.toBeInstanceOf(VerificationError);
  });

  it('rechaza más eventos de los admitidos', async () => {
    const key = await makeKey();
    const a = signDocument(alerta(key.kid), key);
    expect(() => encodeCompartible({ alerta: a, eventos: [a, a, a, a, a] })).toThrow(VerificationError);
    const sobre = encodeCompartible({ alerta: a }).split('~')[1]!;
    await expect(decodeCompartible(['1', sobre, '', sobre, sobre, sobre, sobre, sobre].join('~'))).rejects.toBeInstanceOf(VerificationError);
  });
});
