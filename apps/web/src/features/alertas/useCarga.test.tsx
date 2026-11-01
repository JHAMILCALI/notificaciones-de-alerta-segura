import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { REFRESCO_MS, useCarga } from './useCarga.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useCarga', () => {
  it('refresca solo y un fallo de refresco no deja el resultado anterior (podría ser un VIGENTE caducado)', async () => {
    const loader = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce('vigente')
      .mockRejectedValueOnce(new Error('sin red'))
      .mockResolvedValueOnce('de nuevo')
    const { result } = renderHook(() => useCarga(loader))
    expect(result.current.status).toBe('loading')

    await act(async () => {})
    expect(result.current).toEqual({ status: 'ready', data: 'vigente' })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REFRESCO_MS)
    })
    expect(result.current.status).toBe('error')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REFRESCO_MS)
    })
    expect(result.current).toEqual({ status: 'ready', data: 'de nuevo' })
  })

  it('deja de refrescar al desmontar', async () => {
    const loader = vi.fn<() => Promise<string>>().mockResolvedValue('x')
    const { unmount } = renderHook(() => useCarga(loader))
    await act(async () => {})
    unmount()
    await vi.advanceTimersByTimeAsync(REFRESCO_MS * 3)
    expect(loader).toHaveBeenCalledTimes(1)
  })
})
