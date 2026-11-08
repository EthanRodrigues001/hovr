/**
 * Root of the pill window (loaded with ?pill=1). Shows the live dictation text, or a short state message.
 * No focus, no clicks: it only displays what the main process pushes.
 */
import { useEffect, useState } from 'react'
import { DictationPill, type PillWord } from './components/DictationPill'
import { bus, stepLevel } from './dictation/ui/levelBus'
import { edge } from './lib/edge'
import { useStore } from './store/appStore'

type View = { kind: 'listening' } | { kind: 'text'; words: PillWord[]; committed: boolean } | { kind: 'transcribing' } | { kind: 'message'; text: string }

const words = (s: string, final: boolean): PillWord[] => s.split(/\s+/).filter(Boolean).map((text) => ({ text, final }))

export default function PillApp() {
  const d = useStore((s) => s.settings.dictation)
  const reduceMotion = useStore((s) => s.settings.reduceMotion)
  const [view, setView] = useState<View>({ kind: 'listening' })

  useEffect(() => {
    const { hydrate, setSettings } = useStore.getState()
    void hydrate()
    const offSettings = edge.onSettings(setSettings)
    let session = -1
    const offUi = edge.onDictationUi((e) => {
      if (e.type === 'level') {
        bus.target = e.level
        return
      }
      if (e.type === 'phase' && e.session !== session) session = e.session
      if (e.session !== session) return
      if (e.type === 'text') {
        const w = [...words(e.final, true), ...words(e.tentative, false)]
        setView(w.length ? { kind: 'text', words: w.slice(-12), committed: false } : { kind: 'listening' })
      } else if (e.type === 'result') {
        const n = words(e.text, true).length
        setView({ kind: 'message', text: n > 0 ? `Pasted · ${n} word${n === 1 ? '' : 's'}` : 'Pasted' })
      } else if (e.type === 'phase') {
        switch (e.phase) {
          case 'starting':
          case 'listening':
          case 'locked':
            setView((v) => (v.kind === 'text' ? v : { kind: 'listening' }))
            break
          case 'processing':
            setView((v) => (v.kind === 'text' ? { kind: 'text', committed: true, words: v.words.map((w) => ({ ...w, final: true })) } : { kind: 'transcribing' }))
            break
          case 'no-speech':
            setView({ kind: 'message', text: "Didn't catch that" })
            break
          case 'muted':
            setView({ kind: 'message', text: 'Microphone is muted' })
            break
          case 'error':
            setView({ kind: 'message', text: e.message || 'Something went wrong' })
            break
        }
      }
    })
    return () => {
      offSettings()
      offUi()
    }
  }, [])

  // Level smoothing for the background (only needed when one is shown).
  useEffect(() => {
    if (d.pillBackground === 'none') return
    const id = window.setInterval(() => stepLevel(1 / 30), 33)
    return () => window.clearInterval(id)
  }, [d.pillBackground])

  const wordsToShow = view.kind === 'text' ? view.words : []
  const placeholder = view.kind === 'message' ? view.text : view.kind === 'transcribing' ? 'Transcribing' : 'Listening'
  return (
    <div className="pill-root">
      <DictationPill words={wordsToShow} layout={d.pillLayout} background={d.pillBackground} look={d} reduceMotion={reduceMotion} placeholder={placeholder} />
    </div>
  )
}
