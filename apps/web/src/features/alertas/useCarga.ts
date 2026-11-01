import { useEffect, useState } from 'react'
import { describeError } from '../../hooks/useResource.ts'

export type CargaState<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; message: string }

/** Se vuelve a cargar cada 30 s para que un ESTADO que caduca deje de mostrarse como vigente. */
export const REFRESCO_MS = 30_000

interface Settled<T> {
  loader: () => Promise<T>
  value: CargaState<T>
}

/** Como useResource, pero conserva los datos anteriores mientras refresca y no parpadea a «cargando». */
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
          // Un fallo de refresco no borra lo que ya se estaba mostrando.
          if (cancelled) return
          setSettled((previous) =>
            previous?.loader === loader && previous.value.status === 'ready'
              ? previous
              : { loader, value: { status: 'error', message: describeError(error) } },
          )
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
