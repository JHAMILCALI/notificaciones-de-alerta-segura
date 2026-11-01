import { NIVEL_ALERTA_ETIQUETAS, type NivelAlerta } from '@alertasegura/shared'

/** Insignia con el color del nivel; el texto siempre lo nombra (el color no es el único canal). */
export function NivelBadge({ nivel }: { nivel: NivelAlerta }) {
  return <span className={`badge nivel nivel-${nivel.toLowerCase()}`}>{NIVEL_ALERTA_ETIQUETAS[nivel]}</span>
}
