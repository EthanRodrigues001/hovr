import { beforeEach, describe, expect, it, vi } from 'vitest'

let reply: (patch: Record<string, unknown>) => Promise<unknown>
const updateSettings = vi.fn((patch: Record<string, unknown>) => reply(patch))
vi.stubGlobal('window', { edge: { updateSettings }, matchMedia: () => ({ matches: false, addEventListener() {} }) })
const { useStore } = await import('../src/store/appStore')

describe('settings patches', () => {
  beforeEach(() => {
    reply = async (p) => ({ ...useStore.getState().settings, ...p })
  })

  it('two quick dictation changes both land', async () => {
    const st = useStore.getState()
    const a = st.patchDictation({ enabled: true })
    const b = st.patchDictation({ autoSubmit: true })
    await Promise.all([a, b])
    const d = useStore.getState().settings.dictation as unknown as Record<string, unknown>
    expect(d.enabled).toBe(true)
    expect(d.autoSubmit).toBe(true)
  })

  it('rolls back when main rejects', async () => {
    const before = useStore.getState().settings.reduceMotion
    reply = () => Promise.reject(new Error('nope'))
    await useStore.getState().patchSettings({ reduceMotion: !before })
    expect(useStore.getState().settings.reduceMotion).toBe(before)
  })

  it('a late reply to an older patch does not overwrite a newer one', async () => {
    const before = useStore.getState().settings.reduceMotion
    let first!: (v: unknown) => void
    reply = () => new Promise((r) => (first = r))
    const old = useStore.getState().patchSettings({ reduceMotion: !before })
    reply = async (p) => ({ ...useStore.getState().settings, ...p })
    await useStore.getState().patchSettings({ reduceMotion: before })
    first({ ...useStore.getState().settings, reduceMotion: !before })
    await old
    expect(useStore.getState().settings.reduceMotion).toBe(before)
  })
})
