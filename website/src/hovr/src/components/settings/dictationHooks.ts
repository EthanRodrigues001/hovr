/** Shared state for the Dictation settings pages. */
import { useEffect, useState } from 'react'
import type { DeviceChoice, DictationModelProgress, DictationModelRow, DictationStatus } from '../../../shared/dictation/ipcTypes'
import type { DictationSettings } from '../../../shared/dictation/settings'
import { edge } from '../../lib/edge'
import { useStore } from '../../store/appStore'

export function useDictationSettings(): { d: DictationSettings; set: (change: Partial<DictationSettings>) => void } {
  const d = useStore((s) => s.settings.dictation)
  const patch = useStore((s) => s.patchDictation)
  return { d, set: (change) => void patch(change) }
}

export function useStatus(): DictationStatus | null {
  const [s, setS] = useState<DictationStatus | null>(null)
  useEffect(() => {
    void edge.getDictationStatus().then(setS)
    return edge.onDictationStatus(setS)
  }, [])
  return s
}

export function useMicrophones(): Array<{ id: string; label: string }> {
  const [mics, setMics] = useState<Array<{ id: string; label: string }>>([])
  useEffect(() => {
    let alive = true
    const load = (): void => {
      void navigator.mediaDevices
        ?.enumerateDevices()
        .then((list) => {
          if (!alive) return
          setMics(
            list
              .filter((x) => x.kind === 'audioinput' && x.deviceId !== '' && x.deviceId !== 'default' && x.deviceId !== 'communications')
              .map((x, i) => ({ id: x.deviceId, label: x.label || `Microphone ${i + 1}` }))
          )
        })
        .catch(() => undefined)
    }
    load()
    navigator.mediaDevices?.addEventListener?.('devicechange', load)
    return () => {
      alive = false
      navigator.mediaDevices?.removeEventListener?.('devicechange', load)
    }
  }, [])
  return mics
}

export function useModels(): { models: DictationModelRow[]; progress: Record<string, DictationModelProgress>; gpus: DeviceChoice[]; refresh: () => void; load: 'loading' | 'ready' | 'error'; retry: () => void } {
  const [models, setModels] = useState<DictationModelRow[]>([])
  const [load, setLoad] = useState<'loading' | 'ready' | 'error'>('loading')
  const [progress, setProgress] = useState<Record<string, DictationModelProgress>>({})
  const [gpus, setGpus] = useState<DeviceChoice[]>([])
  const refresh = (): void =>
    void edge
      .getDictationModels()
      .then((m) => {
        setModels(m)
        setLoad('ready')
      })
      .catch(() => setLoad('error'))
  const retry = (): void => {
    setLoad('loading')
    refresh()
  }
  useEffect(() => {
    refresh()
    // a call that never answers must not look like loading forever
    const slow = window.setTimeout(() => setLoad((l) => (l === 'loading' ? 'error' : l)), 10_000)
    void edge.getDictationDevices().then(setGpus).catch(() => undefined)
    const off = edge.onDictationProgress((p) => {
      setProgress((prev) => ({ ...prev, [p.modelId]: p }))
      if (p.phase === 'done' || p.phase === 'failed' || p.phase === 'cancelled') refresh()
    })
    return () => {
      window.clearTimeout(slow)
      off()
    }
  }, [])
  return { models, progress, gpus, refresh, load, retry }
}
