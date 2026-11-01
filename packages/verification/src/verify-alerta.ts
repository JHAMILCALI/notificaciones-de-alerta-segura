import {
  ESTADO_FRESCURA_MAX_SEGUNDOS,
  TOLERANCIA_RELOJ_SEGUNDOS,
  type AlertaDocumento,
  type Comprobacion,
  type ComprobacionId,
  type EstadoDocumento,
  type EstadoVerificacion,
  type EventoDocumento,
  type ManifiestoDocumento,
  type ResultadoVerificacion,
} from '@alertasegura/shared';
import { verifyCancelacion, verifyDocument, verifyManifest } from './documents.ts';
import { VerificationError } from './errors.ts';

export interface VerifyAlertaInput {
  /** Sobres tal como los entrega la API: nada se da por bueno hasta verificarlo aquí. */
  alerta: unknown;
  eventos: readonly unknown[];
  /** `null` o ausente (por ejemplo sin conexión): el resultado nunca podrá ser VIGENTE. */
  estado: unknown;
  manifiesto: unknown;
  /** Raíz de confianza anclada en la aplicación (JWK pública). */
  rootJwk: unknown;
  ahora: Date;
  /** Mayor versión de manifiesto vista y verificada antes; 0 si no hay ninguna. */
  versionMinimaVista: number;
}

export interface EventoVerificado {
  aceptado: boolean;
  /** Por qué se aceptó o se rechazó, apto para mostrarse. */
  motivo: string;
  /** El documento solo se informa si el evento fue aceptado. */
  evento: EventoDocumento | null;
}

/** `ResultadoVerificacion` del contrato más lo necesario para mostrar el detalle de una alerta. */
export interface ResultadoAlerta extends ResultadoVerificacion {
  /** Solo si su firma verificó con una clave del manifiesto (aunque luego sea NO_CONFIABLE por revocada). */
  alerta: AlertaDocumento | null;
  /** Un elemento por evento recibido, en el mismo orden. Vacío si la verificación terminó antes. */
  eventos: EventoVerificado[];
  /** Solo si es válido, de confianza y de esta alerta (aunque esté caducado). */
  estadoFirmado: EstadoDocumento | null;
  /** Solo si verificó con la raíz anclada. La PWA lo usa para actualizar la versión máxima vista. */
  manifiestoVerificado: ManifiestoDocumento | null;
}

function reason(error: unknown): string {
  if (error instanceof VerificationError) return `${error.code}: ${error.message}`;
  return 'Entrada no interpretable';
}

/** Extrae el `key_id` declarado por un sobre sin fiarse de su forma. */
function envelopeKeyId(envelope: unknown): string | null {
  if (typeof envelope !== 'object' || envelope === null) return null;
  const keyId = (envelope as { key_id?: unknown }).key_id;
  return typeof keyId === 'string' ? keyId : null;
}

/**
 * Verifica una alerta publicada y decide su estado con la precedencia de docs/plan-semana3.md §3:
 * la primera comprobación que decide fija el estado y VIGENTE solo aparece si todo pasa.
 * Es pura: no usa red ni reloj propio y nunca lanza; cualquier entrada defectuosa acaba en un estado
 * que no es VIGENTE.
 */
export async function verifyAlerta(input: VerifyAlertaInput): Promise<ResultadoAlerta> {
  try {
    return await evaluate(input);
  } catch {
    // Defensa en profundidad: una entrada que rompa la verificación jamás puede acabar en VIGENTE.
    return {
      estado: 'NO_COMPROBABLE',
      decidida_por: 'manifiesto',
      evidencia: [{ id: 'manifiesto', ok: false, detalle: 'La verificación no pudo completarse con los datos recibidos' }],
      alerta: null,
      eventos: [],
      estadoFirmado: null,
      manifiestoVerificado: null,
    };
  }
}

async function evaluate(input: VerifyAlertaInput): Promise<ResultadoAlerta> {
  const evidencia: Comprobacion[] = [];
  const eventos: EventoVerificado[] = [];
  let alerta: AlertaDocumento | null = null;
  let estadoFirmado: EstadoDocumento | null = null;
  let manifiestoVerificado: ManifiestoDocumento | null = null;

  const add = (id: ComprobacionId, ok: boolean, detalle: string) => evidencia.push({ id, ok, detalle });
  const done = (estado: EstadoVerificacion, decidida_por: ComprobacionId | null): ResultadoAlerta => ({
    estado,
    decidida_por,
    evidencia,
    alerta,
    eventos,
    estadoFirmado,
    manifiestoVerificado,
  });

  // 1. Manifiesto: sin una confianza establecida no se puede afirmar nada.
  if (!(input.ahora instanceof Date) || !Number.isFinite(input.ahora.getTime())) {
    add('manifiesto', false, 'La hora de referencia no es válida');
    return done('NO_COMPROBABLE', 'manifiesto');
  }
  let manifiesto: ManifiestoDocumento;
  try {
    manifiesto = await verifyManifest({
      envelope: input.manifiesto,
      rootJwk: input.rootJwk,
      ahora: input.ahora,
      versionMinima: input.versionMinimaVista,
    });
  } catch (error) {
    add('manifiesto', false, reason(error));
    return done('NO_COMPROBABLE', 'manifiesto');
  }
  manifiestoVerificado = manifiesto;
  add('manifiesto', true, `Manifiesto v${manifiesto.version} firmado por la raíz anclada, vigente hasta ${manifiesto.expires_at}`);

  const jwkDe = (keyId: string | null) => manifiesto.claves.find((c) => c.key_id === keyId)?.jwk ?? null;
  const revocada = (keyId: string) => manifiesto.revocadas.includes(keyId);
  /** Clave de confianza: figura en el manifiesto y no está revocada. */
  const claveConfiable = (keyId: string | null) => (keyId !== null && !revocada(keyId) ? jwkDe(keyId) : null);

  // 2. Firma de la ALERTA. Su clave solo puede venir del manifiesto: el sobre no lleva JWK.
  const alertaKeyId = envelopeKeyId(input.alerta);
  const alertaJwk = jwkDe(alertaKeyId);
  if (alertaJwk === null) {
    // Sin clave en el manifiesto no hay con qué comprobar la firma: es una clave ajena (P04).
    add('firma_alerta', false, 'La firma no puede comprobarse: la clave del sobre no figura en el manifiesto');
    add('clave_confiable', false, `La clave ${alertaKeyId ?? '(ausente)'} no figura en el manifiesto de confianza`);
    return done('NO_CONFIABLE', 'clave_confiable');
  }
  try {
    alerta = await verifyDocument({ envelope: input.alerta, jwk: alertaJwk, tipoEsperado: 'ALERTA' });
  } catch (error) {
    add('firma_alerta', false, reason(error));
    return done('MANIPULADA', 'firma_alerta');
  }
  add('firma_alerta', true, 'Firma ECDSA P-256 válida sobre los bytes recibidos; hash, key_id y tipo_doc coinciden');

  // 3. La clave debe estar en el manifiesto y no revocada. Revocar invalida TODAS sus firmas.
  const alertaKid = alertaKeyId as string;
  if (revocada(alertaKid)) {
    add('clave_confiable', false, `La clave ${alertaKid} está revocada en el manifiesto`);
    return done('NO_CONFIABLE', 'clave_confiable');
  }
  // B1 (§07.2): además de la clave, el emisor debe estar autorizado por el manifiesto.
  if (!manifiesto.emisores_autorizados.includes(alerta.emisor_id)) {
    add('clave_confiable', false, `Emisor no autorizado: ${alerta.emisor_id} no figura en emisores_autorizados del manifiesto`);
    return done('NO_CONFIABLE', 'clave_confiable');
  }
  add('clave_confiable', true, `La clave ${alertaKid} figura en el manifiesto, no está revocada y el emisor está autorizado`);

  // 4. Eventos: los que fallan se rechazan y se muestran, pero no cambian el estado por sí solos.
  let canceladaPorEvento = false;
  for (const envelope of Array.isArray(input.eventos) ? input.eventos : []) {
    const jwk = claveConfiable(envelopeKeyId(envelope));
    if (jwk === null) {
      eventos.push({ aceptado: false, evento: null, motivo: 'Rechazado: su clave no es de confianza (ajena o revocada)' });
      continue;
    }
    try {
      const { evento } = await verifyCancelacion(input.alerta, envelope, alertaJwk, jwk);
      eventos.push({ aceptado: true, evento, motivo: 'Aceptado: firma de confianza y hash_alerta coincide con esta alerta' });
      canceladaPorEvento = true;
    } catch (error) {
      eventos.push({ aceptado: false, evento: null, motivo: `Rechazado: ${reason(error)}` });
    }
  }
  const rechazados = eventos.filter((e) => !e.aceptado).length;
  add(
    'eventos',
    rechazados === 0,
    eventos.length === 0
      ? 'Sin eventos'
      : `${eventos.length - rechazados} aceptado(s) y ${rechazados} rechazado(s) de ${eventos.length}`,
  );

  // Estado firmado: válido, de confianza y de esta alerta. La frescura se mira en el paso 7.
  let estadoDetalle = 'No hay un ESTADO firmado (¿sin conexión?)';
  if (input.estado !== null && input.estado !== undefined) {
    const jwk = claveConfiable(envelopeKeyId(input.estado));
    if (jwk === null) {
      estadoDetalle = 'El ESTADO está firmado con una clave que no es de confianza';
    } else {
      try {
        const candidato = await verifyDocument({ envelope: input.estado, jwk, tipoEsperado: 'ESTADO' });
        if (candidato.alerta_id === alerta.alerta_id) estadoFirmado = candidato;
        else estadoDetalle = 'El ESTADO pertenece a otra alerta';
      } catch (error) {
        estadoDetalle = `ESTADO no válido: ${reason(error)}`;
      }
    }
  }

  // 5. Cancelación: un evento válido, o un ESTADO válido que diga CANCELADA (aunque el proxy borre eventos).
  if (canceladaPorEvento || estadoFirmado?.estado === 'CANCELADA') {
    add(
      'cancelacion',
      false,
      canceladaPorEvento ? 'Hay un evento de cancelación válido' : 'El ESTADO firmado indica CANCELADA',
    );
    return done('CANCELADA', 'cancelacion');
  }
  add('cancelacion', true, 'Sin cancelación');

  // 6. Vigencia propia de la alerta.
  const ahoraMs = input.ahora.getTime();
  const expiraAlerta = Date.parse(alerta.expira_en);
  if (!Number.isFinite(expiraAlerta)) {
    add('vigencia', false, 'La fecha de expiración de la alerta no es válida');
    return done('NO_COMPROBABLE', 'vigencia');
  }
  if (ahoraMs >= expiraAlerta) {
    add('vigencia', false, `La alerta venció el ${alerta.expira_en}`);
    return done('VENCIDA', 'vigencia');
  }
  add('vigencia', true, `La alerta vence el ${alerta.expira_en}`);

  // 7. ESTADO fresco y coherente. Sin él no se puede afirmar que siga vigente.
  if (estadoFirmado === null) {
    add('estado_fresco', false, estadoDetalle);
    return done('NO_COMPROBABLE', 'estado_fresco');
  }
  const emitido = Date.parse(estadoFirmado.issued_at);
  const expira = Date.parse(estadoFirmado.expires_at);
  const aceptados = eventos.filter((e) => e.aceptado).length;
  let fallo: string | null = null;
  if (!Number.isFinite(emitido) || !Number.isFinite(expira)) fallo = 'Las fechas del ESTADO no son válidas';
  else if (emitido > ahoraMs + TOLERANCIA_RELOJ_SEGUNDOS * 1000) fallo = 'El ESTADO declara una fecha de emisión en el futuro';
  else if (ahoraMs >= expira) fallo = `El ESTADO caducó el ${estadoFirmado.expires_at}`;
  else if ((expira - emitido) / 1000 > ESTADO_FRESCURA_MAX_SEGUNDOS) fallo = 'El ESTADO declara una vigencia superior a 10 minutos';
  else if (estadoFirmado.secuencia !== aceptados) {
    fallo = `La secuencia del ESTADO (${estadoFirmado.secuencia}) no coincide con los eventos válidos (${aceptados})`;
  }
  if (fallo !== null) {
    add('estado_fresco', false, fallo);
    return done('NO_COMPROBABLE', 'estado_fresco');
  }
  // Un ESTADO fresco que dice VENCIDA (por ejemplo por deriva del reloj local) no se contradice.
  if (estadoFirmado.estado === 'VENCIDA') {
    add('estado_fresco', false, 'El ESTADO firmado indica VENCIDA');
    return done('VENCIDA', 'estado_fresco');
  }
  add('estado_fresco', true, `ESTADO fresco, válido hasta ${estadoFirmado.expires_at}, secuencia ${estadoFirmado.secuencia}`);

  // 8. Todo comprobado y el ESTADO dice VIGENTE: solo ahora puede mostrarse como vigente.
  return done('VIGENTE', null);
}
