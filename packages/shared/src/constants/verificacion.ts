/**
 * Resultado del verificador local de la PWA (semana 3, §04 M4 y §10). La precedencia está en
 * docs/plan-semana3.md §3: la primera comprobación que decide fija el estado; VIGENTE solo si todo pasa.
 */
export const ESTADOS_VERIFICACION = [
  'VIGENTE',
  'VENCIDA',
  'CANCELADA',
  'MANIPULADA',
  'NO_CONFIABLE',
  'NO_COMPROBABLE',
] as const;
export type EstadoVerificacion = (typeof ESTADOS_VERIFICACION)[number];

export const ESTADO_VERIFICACION_ETIQUETAS: Readonly<Record<EstadoVerificacion, string>> = {
  VIGENTE: 'Vigente',
  VENCIDA: 'Vencida',
  CANCELADA: 'Cancelada',
  MANIPULADA: 'Manipulada',
  NO_CONFIABLE: 'No confiable',
  NO_COMPROBABLE: 'No comprobable',
};

/** Identificadores de las comprobaciones, en orden de evaluación. */
export const COMPROBACIONES = [
  'manifiesto',
  'firma_alerta',
  'clave_confiable',
  'eventos',
  'cancelacion',
  'vigencia',
  'estado_fresco',
] as const;
export type ComprobacionId = (typeof COMPROBACIONES)[number];

/** Una línea del panel de evidencia: qué se comprobó, si pasó y por qué (sin datos secretos). */
export interface Comprobacion {
  id: ComprobacionId;
  ok: boolean;
  detalle: string;
}

export interface ResultadoVerificacion {
  estado: EstadoVerificacion;
  /** Comprobación que decidió el estado (null cuando es VIGENTE). */
  decidida_por: ComprobacionId | null;
  evidencia: Comprobacion[];
}

/** Tolerancia de reloj para `issued_at` futuros del manifiesto y del estado (H-1). */
export const TOLERANCIA_RELOJ_SEGUNDOS = 300;
