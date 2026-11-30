import { ESTADO_VERIFICACION_ETIQUETAS, type EstadoVerificacion } from '@alertasegura/shared'

const ICONOS: Record<EstadoVerificacion, string> = {
  VIGENTE: '✔',
  VENCIDA: '⏱',
  CANCELADA: '✖',
  MANIPULADA: '⚠',
  NO_CONFIABLE: '⛔',
  NO_COMPROBABLE: '?',
}

/** El estado se comunica con texto e icono, nunca solo con color. */
export function EstadoBadge({ estado }: { estado: EstadoVerificacion }) {
  return (
    <span className={`badge estado estado-${estado.toLowerCase().replace('_', '-')}`}>
      <span aria-hidden="true">{ICONOS[estado]}</span> {ESTADO_VERIFICACION_ETIQUETAS[estado]}
    </span>
  )
}
