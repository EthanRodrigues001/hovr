/**
 * Root of the pill window (loaded with ?pill=1). Shows the live dictation text, or a short state message.
 * No focus, no clicks: it only displays what the main process pushes.
 */
import { useEffect, useState } from 'react'
import { DictationPill, type PillStatus, type PillWord } from './components/DictationPill'
import { bus, stepLevel } from './dictation/ui/levelBus'
import { edge } from './lib/edge'
import { useStore } from './store/appStore'

type View = { kind: 'listening' } | { kind: 'text'; words: PillWord[] } | { kind: 'status'; status: PillStatus }

const TRANSCRIBING: PillStatus = { icon: 'spinner', title: 'Transcribing', scramble: true }
const LISTENING: PillStatus = { title: 'Listening', detail: 'say something', esc: true }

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
    let phase = 'idle'
    const offUi = edge.onDictationUi((e) => {
      if (e.type === 'level') {
        bus.target = e.level
        return
      }
      if (e.type === 'phase' && e.session !== session) session = e.session
      if (e.session !== session) return
      if (e.type === 'text') {
        const w = [...words(e.final, true), ...words(e.tentative, false)]
        setView(w.length ? { kind: 'text', words: w.slice(-12) } : { kind: 'listening' })
      } else if (e.type === 'result') {
        const n = words(e.text, true).length
        setView({ kind: 'status', status: { icon: 'check', title: 'Pasted', detail: n > 0 ? `${n} word${n === 1 ? '' : 's'}` : undefined } })
      } else if (e.type === 'phase') {
        if (e.phase === 'idle' && (phase === 'listening' || phase === 'locked')) setView({ kind: 'status', status: { icon: 'x', title: 'Cancelled', detail: 'nothing pasted' } })
        phase = e.phase
        switch (e.phase) {
          case 'starting':
          case 'listening':
          case 'locked':
            setView((v) => (v.kind === 'text' ? v : { kind: 'listening' }))
            break
          case 'processing':
            setView((v) => (v.kind === 'text' ? { kind: 'text', words: v.words.map((w) => ({ ...w, final: true })) } : { kind: 'status', status: TRANSCRIBING }))
            break
          case 'no-speech':
            setView({ kind: 'status', status: { icon: 'quiet', title: "Didn't catch that", detail: 'move closer', shake: true } })
            break
          case 'muted':
            setView({ kind: 'status', status: { icon: 'micoff', title: 'Microphone is muted' } })
            break
          case 'error':
            setView({ kind: 'status', status: { icon: /micro/i.test(e.message ?? '') ? 'micoff' : 'alert', title: e.message || 'Something went wrong' } })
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
  const status = view.kind === 'status' ? view.status : LISTENING
  return (
    <div className="pill-root">
      <DictationPill words={wordsToShow} status={status} layout={d.pillLayout} background={d.pillBackground} look={d} reduceMotion={reduceMotion} />
    </div>
  )
}
