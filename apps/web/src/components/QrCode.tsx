import qrcode from 'qrcode-generator'
import { useMemo } from 'react'

const MARGEN = 4 // módulos de zona silenciosa que exige el estándar

/** Trazado SVG del QR (nivel L, byte): una barra por cada racha de módulos oscuros. `null` si no cabe. */
function qrPath(texto: string): { path: string; lado: number } | null {
  try {
    const qr = qrcode(0, 'L')
    qr.addData(texto, 'Byte')
    qr.make()
    const n = qr.getModuleCount()
    let path = ''
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!qr.isDark(r, c)) continue
        let fin = c
        while (fin + 1 < n && qr.isDark(r, fin + 1)) fin++
        path += `M${c + MARGEN} ${r + MARGEN}h${fin - c + 1}v1h-${fin - c + 1}z`
        c = fin
      }
    }
    return { path, lado: n + MARGEN * 2 }
  } catch {
    // Texto más largo que la capacidad máxima de un QR (≈2,9 KB).
    return null
  }
}

/** Siempre negro sobre blanco, también en modo oscuro: los lectores necesitan el contraste. */
export function QrCode({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const qr = useMemo(() => qrPath(texto), [texto])
  if (qr === null) {
    return (
      <p role="status" className="alert warn">
        Esta alerta es demasiado larga para un código QR. Usa el enlace.
      </p>
    )
  }
  return (
    <svg
      className="qr"
      role="img"
      aria-label={etiqueta}
      viewBox={`0 0 ${qr.lado} ${qr.lado}`}
      shapeRendering="crispEdges"
    >
      <rect width={qr.lado} height={qr.lado} fill="#fff" />
      <path d={qr.path} fill="#000" />
    </svg>
  )
}
