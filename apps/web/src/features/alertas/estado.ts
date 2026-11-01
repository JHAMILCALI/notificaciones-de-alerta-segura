import type { EstadoVerificacion } from '@alertasegura/shared'
import type { AlertaVerificada } from './verificar.ts'

export const ESTADO_EXPLICACION: Record<EstadoVerificacion, string> = {
  VIGENTE: 'Todas las comprobaciones pasaron y el estado firmado es reciente.',
  VENCIDA: 'La alerta cumplió su plazo de vigencia.',
  CANCELADA: 'El emisor canceló esta alerta.',
  MANIPULADA: 'El contenido no coincide con su firma digital. No lo uses.',
  NO_CONFIABLE: 'Está firmada por una clave que no es de confianza.',
  NO_COMPROBABLE:
    'No se puede confirmar si sigue vigente: falta conexión, el estado firmado caducó o no hay confianza establecida.',
}

/** Solo se muestra el contenido de una alerta cuya firma verificó con una clave de confianza. */
export function contenidoConfiable({ resultado }: AlertaVerificada) {
  return resultado.estado === 'NO_CONFIABLE' ? null : resultado.alerta
}
