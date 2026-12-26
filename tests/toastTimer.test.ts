import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// the store touches `window.edge` only in actions we do not call
vi.stubGlobal('window', { edge: {}, matchMedia: () => ({ matches: false, addEventListener() {} }) })
const { useStore } = await import('../src/store/appStore')

describe('toast timer', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useStore.setState({ toasts: [], open: false })
  })
  afterEach(() => vi.useRealTimers())

  it('keeps a toast pushed while the notch is closed until it has been visible for a while', () => {
    useStore.getState().pushToast({ id: 'a', message: 'hi', tone: 'error' })
    vi.advanceTimersByTime(10_000)
    expect(useStore.getState().toasts).toHaveLength(1)
    useStore.setState({ open: true })
    vi.advanceTimersByTime(1_000)
    expect(useStore.getState().toasts).toHaveLength(1)
    vi.advanceTimersByTime(4_000)
    expect(useStore.getState().toasts).toHaveLength(0)
  })

  it('dismisses a toast shown while open after the usual delay', () => {
    useStore.setState({ open: true })
    useStore.getState().pushToast({ id: 'b', message: 'hi', tone: 'info' })
    vi.advanceTimersByTime(5_000)
    expect(useStore.getState().toasts).toHaveLength(0)
  })
})
