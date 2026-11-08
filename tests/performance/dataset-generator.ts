/**
 * Generador reproducible de conjuntos de datos de rendimiento P12 para AlertaSegura.
 *
 * S4-10: Preparación de 500 alertas firmadas válidas y casos alterados para el benchmark P12 (S4-11).
 *
 * Reglas de seguridad:
 * - Claves efímeras ECDSA P-256 generadas en memoria y descartadas tras firmar.
 * - Ninguna clave privada se serializa, exporta o almacena en disco/Git.
 * - Generación y firma ocurren FUERA del tramo cronometrado de verificación.
 * - Datos sintéticos deterministas reproducibles a partir de una semilla (seed).
 */

import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import {
  bytesToBase64Url,
  canonicalize,
  computeKid,
  verifyAlerta,
  type ResultadoAlerta,
  type VerifyAlertaInput,
} from '../../packages/verification/dist/index.js';
import {
  DEPARTAMENTOS,
  NIVELES_ALERTA,
  TIPOS_ALERTA,
  type ComprobacionId,
  type Departamento,
  type EstadoVerificacion,
  type NivelAlerta,
  type PublicJwk,
  type SignedEnvelope,
  type TipoAlerta,
} from '../../packages/shared/dist/esm/index.js';

export interface P12BenchmarkItem {
  id: string;
  index: number;
  input: VerifyAlertaInput;
  expected: {
    estado: EstadoVerificacion;
    decidida_por: ComprobacionId | null;
  };
  tamperInfo?: {
    type: 'payload_tampered' | 'signature_corrupted' | 'unauthorized_emitter';
    description: string;
  };
}

export interface P12DatasetMetadata {
  countValid: number;
  countAltered: number;
  seed: number;
  generatedAt: string;
  ahora: string;
  keyIdRoot: string;
  keyIdSigner: string;
  emitterId: string;
  generationDurationMs: number;
}

export interface P12Dataset {
  valid: P12BenchmarkItem[];
  altered: P12BenchmarkItem[];
  rootJwk: PublicJwk;
  ahora: Date;
  metadata: P12DatasetMetadata;
}

export interface P12GeneratorOptions {
  /** Cantidad de alertas válidas a generar (por defecto: 500) */
  count?: number;
  /** Fecha de referencia fija para evaluación determinista (por defecto: 2026-11-08T12:00:00Z) */
  ahora?: Date;
  /**
   * Semilla para el generador pseudoaleatorio determinista (por defecto: 42).
   *
   * NOTA IMPORTANTE SOBRE REPRODUCIBILIDAD:
   * La `seed` fija de forma determinista el contenido sintético de los documentos
   * (UUIDs v4, departamentos, municipios, tipos de alerta, severidades y mensajes).
   * Por razones de seguridad criptográfica estricta, las claves ECDSA P-256 (raíz y firmante)
   * se generan efímeramente en RAM en cada corrida usando entropía del sistema operativo;
   * por tanto, las claves (`kid`) y firmas son frescas en cada ejecución pero el contenido
   * del conjunto de datos es 100% reproducible.
   */
  seed?: number;
  /** UUID del emisor autorizado en el manifiesto (por defecto: UUID sintético oficial) */
  emitterId?: string;
  /** Si debe incluir casos alterados para pruebas negativas (por defecto: true) */
  includeAltered?: boolean;
}

/** PRNG Mulberry32 determinista para reproducibilidad */
function createPrng(seed: number) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Genera un UUID v4 determinista a partir de la semilla y el índice */
function seededUuid(prng: () => number, index: number): string {
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    bytes[i] = Math.floor(prng() * 256);
  }
  // Inyectar el índice en los últimos 4 bytes para unicidad estricta
  bytes[12] = (index >>> 24) & 0xff;
  bytes[13] = (index >>> 16) & 0xff;
  bytes[14] = (index >>> 8) & 0xff;
  bytes[15] = index & 0xff;
  // Versión 4 (0100) en byte 6
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  // Variante RFC 4122 (10xx) en byte 8
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Formatea una fecha en ISO 8601 UTC con segundos exactos (sin milisegundos) */
function toIsoUtcSeconds(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** Municipios representativos por departamento de Bolivia */
const MUNICIPIOS_POR_DEPTO: Record<Departamento, string[]> = {
  LA_PAZ: ['La Paz', 'El Alto', 'Viacha', 'Achocalla', 'Caranavi', 'Patacamaya'],
  COCHABAMBA: ['Cochabamba', 'Quillacollo', 'Sacaba', 'Tiquipaya', 'Colcapirhua', 'Punata'],
  SANTA_CRUZ: ['Santa Cruz de la Sierra', 'Warnes', 'Montero', 'La Guardia', 'Cotoca', 'San Ignacio'],
  ORURO: ['Oruro', 'Huanuni', 'Challapata', 'Caracollo'],
  POTOSI: ['Potosí', 'Llallagua', 'Tupiza', 'Villazón', 'Uyuni'],
  CHUQUISACA: ['Sucre', 'Monteagudo', 'Camargo', 'Tarabuco'],
  TARIJA: ['Tarija', 'Yacuiba', 'Bermejo', 'Villa Montes'],
  BENI: ['Trinidad', 'Riberalta', 'Guayaramerín', 'Rurrenabaque'],
  PANDO: ['Cobija', 'Porvenir', 'Puerto Rico'],
};

interface EphemeralSigner {
  privateKey: KeyObject;
  jwk: PublicJwk;
  kid: string;
}

/** Crea un par de claves efímero ECDSA P-256 en memoria */
async function createEphemeralSigner(): Promise<EphemeralSigner> {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const rawJwk = publicKey.export({ format: 'jwk' });
  if (typeof rawJwk.x !== 'string' || typeof rawJwk.y !== 'string') {
    throw new Error('Exportación de clave pública JWK inválida');
  }
  const jwk: PublicJwk = {
    kty: 'EC',
    crv: 'P-256',
    x: rawJwk.x,
    y: rawJwk.y,
  };
  const kid = await computeKid(jwk);
  return { privateKey, jwk, kid };
}

/** Firma un documento con una clave efímera produciendo un SignedEnvelope */
function signEnvelope(document: unknown, signer: EphemeralSigner): SignedEnvelope {
  const canonical = canonicalize(document);
  const bytes = Buffer.from(canonical, 'utf8');
  const hash = createHash('sha256').update(bytes).digest('hex');
  const rawSig = sign('sha256', bytes, {
    key: signer.privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return {
    payload_canonico: bytesToBase64Url(bytes),
    hash_payload: hash,
    firma: bytesToBase64Url(rawSig),
    key_id: signer.kid,
  };
}

/**
 * Genera el conjunto de datos de rendimiento P12 de forma reproducible.
 *
 * Contrato principal para S4-11:
 * - Invocar esta función ANTES de iniciar el cronómetro.
 * - Recibe un objeto con 500 elementos `valid` (todos deben resultar en VIGENTE)
 *   y elementos `altered` (que deben ser rechazados como MANIPULADA o NO_CONFIABLE).
 * - Cada elemento contiene un campo `input: VerifyAlertaInput` listo para ser
 *   pasado directamente a `verifyAlerta(item.input)`.
 */
export async function generateP12Dataset(options: P12GeneratorOptions = {}): Promise<P12Dataset> {
  const startTime = performance.now();
  const count = options.count ?? 500;
  const seed = options.seed ?? 42;
  const includeAltered = options.includeAltered ?? true;

  // Fecha de referencia fija por defecto para reproducibilidad estricta
  const ahora = options.ahora ?? new Date('2026-11-08T12:00:00Z');
  const ahoraMs = ahora.getTime();

  const prng = createPrng(seed);

  // Emitter ID autorizada (UUID sintético determinista)
  const emisorId = options.emitterId ?? '9b2e7f10-4a6d-4d58-8c33-5e0f1a7b2d44';

  // 1. Generar pares efímeros de claves (Raíz y Firmante de Alertas)
  const root = await createEphemeralSigner();
  const signer = await createEphemeralSigner();

  // Fechas relativas a `ahora`
  const manifestIssuedAt = toIsoUtcSeconds(new Date(ahoraMs - 2 * 3600 * 1000));
  const manifestExpiresAt = toIsoUtcSeconds(new Date(ahoraMs + 24 * 3600 * 1000));

  const alertIssuedAt = toIsoUtcSeconds(new Date(ahoraMs - 10 * 60 * 1000));
  const alertExpiresAt = toIsoUtcSeconds(new Date(ahoraMs + 6 * 3600 * 1000));

  const estadoIssuedAt = toIsoUtcSeconds(new Date(ahoraMs - 2 * 60 * 1000));
  const estadoExpiresAt = toIsoUtcSeconds(new Date(ahoraMs + 8 * 60 * 1000)); // Vigencia 10 min

  // 2. Crear y firmar el manifiesto con la clave raíz
  const manifestDoc = {
    tipo_doc: 'MANIFIESTO',
    version: 1,
    root_key_id: root.kid,
    issued_at: manifestIssuedAt,
    expires_at: manifestExpiresAt,
    key_id_activo: signer.kid,
    claves: [{ key_id: signer.kid, jwk: signer.jwk }],
    revocadas: [] as string[],
    emisores_autorizados: [emisorId],
  };
  const manifestEnvelope = signEnvelope(manifestDoc, root);

  // 3. Generar las N alertas sintéticas y sus respectivos estados firmados
  const validItems: P12BenchmarkItem[] = [];

  for (let i = 0; i < count; i++) {
    const alertId = seededUuid(prng, i);

    const deptoIndex = Math.floor(prng() * DEPARTAMENTOS.length);
    const departamento = DEPARTAMENTOS[deptoIndex];
    const municipios = MUNICIPIOS_POR_DEPTO[departamento];
    const municipio = municipios[Math.floor(prng() * municipios.length)];

    const tipoIndex = Math.floor(prng() * TIPOS_ALERTA.length);
    const tipo: TipoAlerta = TIPOS_ALERTA[tipoIndex];

    const severidadIndex = Math.floor(prng() * NIVELES_ALERTA.length);
    const severidad: NivelAlerta = NIVELES_ALERTA[severidadIndex];

    const alertDoc = {
      tipo_doc: 'ALERTA',
      version: 1,
      key_id: signer.kid,
      alerta_id: alertId,
      emisor_id: emisorId,
      tipo,
      zona: { departamento, municipio },
      severidad,
      mensaje: `Alerta sintética #${i + 1} de ${tipo} en ${municipio}, ${departamento}. Nivel ${severidad}. Monitoreo preventivo del sistema AlertaSegura.`,
      emitida_en: alertIssuedAt,
      expira_en: alertExpiresAt,
    };
    const alertEnvelope = signEnvelope(alertDoc, signer);

    const estadoDoc = {
      tipo_doc: 'ESTADO',
      version: 1,
      key_id: signer.kid,
      alerta_id: alertId,
      secuencia: 0,
      ultimo_evento_hash: null,
      estado: 'VIGENTE',
      issued_at: estadoIssuedAt,
      expires_at: estadoExpiresAt,
    };
    const estadoEnvelope = signEnvelope(estadoDoc, signer);

    const input: VerifyAlertaInput = {
      alerta: alertEnvelope,
      eventos: [],
      estado: estadoEnvelope,
      manifiesto: manifestEnvelope,
      rootJwk: root.jwk,
      ahora,
      versionMinimaVista: 0,
    };

    validItems.push({
      id: `alerta-${String(i + 1).padStart(4, '0')}`,
      index: i,
      input,
      expected: {
        estado: 'VIGENTE',
        decidida_por: null,
      },
    });
  }

  // 4. Generar casos alterados (al menos uno exigido; proporcionamos 3 casos representativos)
  const alteredItems: P12BenchmarkItem[] = [];

  if (includeAltered && validItems.length > 0) {
    // Caso alterado 1: Mensaje manipulado en el payload (hash recalculado pero firma no válida)
    const baseItem0 = validItems[0];
    const originalAlertEnvelope = baseItem0.input.alerta as SignedEnvelope;
    const docTampered = JSON.parse(
      Buffer.from(originalAlertEnvelope.payload_canonico, 'base64url').toString('utf8'),
    );
    docTampered.mensaje = 'ALERTA MANIPULADA: contenido modificado ilícitamente por un atacante en tránsito.';
    const bytesTampered = Buffer.from(canonicalize(docTampered), 'utf8');
    const tamperedPayloadEnvelope: SignedEnvelope = {
      ...originalAlertEnvelope,
      payload_canonico: bytesToBase64Url(bytesTampered),
      hash_payload: createHash('sha256').update(bytesTampered).digest('hex'),
      // Firma original conservada (inválida para el nuevo contenido)
    };

    alteredItems.push({
      id: 'alterada-01-payload-manipulado',
      index: -1,
      input: {
        ...baseItem0.input,
        alerta: tamperedPayloadEnvelope,
      },
      expected: {
        estado: 'MANIPULADA',
        decidida_por: 'firma_alerta',
      },
      tamperInfo: {
        type: 'payload_tampered',
        description: 'Texto del mensaje alterado tras la firma; firma ECDSA no coincide con los bytes canónicos.',
      },
    });

    // Caso alterado 2: Firma corrupta (un carácter volteado en base64url)
    if (validItems.length > 1) {
      const baseItem1 = validItems[1];
      const origEnv1 = baseItem1.input.alerta as SignedEnvelope;
      const corruptChar = origEnv1.firma[0] === 'A' ? 'B' : 'A';
      const corruptedSigEnvelope: SignedEnvelope = {
        ...origEnv1,
        firma: corruptChar + origEnv1.firma.slice(1),
      };

      alteredItems.push({
        id: 'alterada-02-firma-corrupta',
        index: -2,
        input: {
          ...baseItem1.input,
          alerta: corruptedSigEnvelope,
        },
        expected: {
          estado: 'MANIPULADA',
          decidida_por: 'firma_alerta',
        },
        tamperInfo: {
          type: 'signature_corrupted',
          description: 'Firma ECDSA alterada directamente en tránsito (rechazo criptográfico inmediato).',
        },
      });
    }

    // Caso alterado 3: Emisor no autorizado en el manifiesto
    if (validItems.length > 2) {
      const baseItem2 = validItems[2];
      const unauthEmitterId = 'c0a80101-0000-4000-8000-000000000001';
      const origAlertDoc2 = JSON.parse(
        Buffer.from((baseItem2.input.alerta as SignedEnvelope).payload_canonico, 'base64url').toString('utf8'),
      );
      origAlertDoc2.emisor_id = unauthEmitterId;
      const unauthEnvelope = signEnvelope(origAlertDoc2, signer);

      alteredItems.push({
        id: 'alterada-03-emisor-no-autorizado',
        index: -3,
        input: {
          ...baseItem2.input,
          alerta: unauthEnvelope,
        },
        expected: {
          estado: 'NO_CONFIABLE',
          decidida_por: 'clave_confiable',
        },
        tamperInfo: {
          type: 'unauthorized_emitter',
          description: 'Firma válida pero emisor_id no está en emisores_autorizados del manifiesto (B1).',
        },
      });
    }
  }

  const durationMs = performance.now() - startTime;

  // Las claves privadas `root.privateKey` y `signer.privateKey` ya no se referencian
  // y el recolector de basura las limpiará. No se devuelven en el dataset.
  return {
    valid: validItems,
    altered: alteredItems,
    rootJwk: root.jwk,
    ahora,
    metadata: {
      countValid: validItems.length,
      countAltered: alteredItems.length,
      seed,
      generatedAt: new Date().toISOString(),
      ahora: toIsoUtcSeconds(ahora),
      keyIdRoot: root.kid,
      keyIdSigner: signer.kid,
      emitterId: emisorId,
      generationDurationMs: Number(durationMs.toFixed(2)),
    },
  };
}

/**
 * Validador de seguridad: comprueba que ningún objeto serializado contenga claves privadas.
 */
export function assertNoSecretsInDataset(dataset: P12Dataset): void {
  const serialized = JSON.stringify(dataset);
  if (/"d"\s*:|PRIVATE KEY/i.test(serialized)) {
    throw new Error('Violación de seguridad: se detectó material de clave privada en el conjunto de datos');
  }
}
