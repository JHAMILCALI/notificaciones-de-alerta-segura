import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { QrCode } from './QrCode.tsx'

describe('QrCode', () => {
  it('dibuja un SVG accesible con zona silenciosa para un enlace del tamaño de una alerta', () => {
    const texto = `https://alertas.example/v#1~${'A'.repeat(1500)}`
    render(<QrCode texto={texto} etiqueta="QR de prueba" />)
    const svg = screen.getByRole('img', { name: 'QR de prueba' })
    expect(svg.querySelector('path')?.getAttribute('d')?.length).toBeGreaterThan(100)
    const [x, y, ancho, alto] = (svg.getAttribute('viewBox') ?? '').split(' ')
    // Cuadrado, con 4 módulos de margen a cada lado.
    expect([x, y]).toEqual(['0', '0'])
    expect(ancho).toBe(alto)
    expect(Number(ancho) - 8).toBeGreaterThan(100)
  })

  it('avisa en vez de fallar cuando el texto no cabe en un QR', () => {
    render(<QrCode texto={'x'.repeat(4000)} etiqueta="QR" />)
    expect(screen.getByRole('status')).toHaveTextContent(/demasiado larga/i)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
