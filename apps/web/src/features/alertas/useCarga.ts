import { useEffect, useState } from 'react'
import { describeError } from '../../hooks/useResource.ts'

export type CargaState<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; message: string }

/** Se vuelve a cargar cada 30 s para que un ESTADO que caduca deje de mostrarse como vigente. */
export const REFRESCO_MS = 30_000

interface Settled<T> {
  loader: () => Promise<T>
  value: CargaState<T>
}

/** Como useResource, pero refresca solo: mientras recarga muestra lo anterior, y si el refresco falla pasa a error. */
export function useCarga<T>(loader: () => Promise<T>, intervalMs = REFRESCO_MS): CargaState<T> {
  const [settled, setSettled] = useState<Settled<T> | null>(null)

  useEffect(() => {
    let cancelled = false
    const run = () => {
      loader().then(
        (data) => {
          if (!cancelled) setSettled({ loader, value: { status: 'ready', data } })
        },
        (error: unknown) => {
          // Un fallo de refresco NO conserva lo anterior: un resultado calculado hace minutos podría seguir
          // diciendo VIGENTE con un ESTADO ya caducado. Los loaders ya recurren a la copia guardada si pueden.
          if (!cancelled) setSettled({ loader, value: { status: 'error', message: describeError(error) } })
        },
      )
    }
    run()
    const timer = setInterval(run, intervalMs)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [loader, intervalMs])

  // El resultado guardado solo vale para este loader: al cambiar de alerta vuelve a «cargando».
  return settled !== null && settled.loader === loader ? settled.value : { status: 'loading' }
}
