'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { DictationPill, type PillStatus, type PillWord } from '@/hovr/src/components/DictationPill'
import { bus } from '@/hovr/src/dictation/ui/levelBus'
import { useStore } from '@/hovr/src/store/appStore'

const LINES = [
  'the plan is to ship the dictation update on Friday',
  'remind me to check the Codex weekly limit before lunch',
  'add a forecast tab and keep the pill as it is'
]

type Stage = 'idle' | 'listening' | 'transcribing' | 'done'

/**
 * Voice typing on the real notch: the app's own dictation notch and pill, fed by a fake voice.
 * Hold the key (or press Ctrl + Space); it also plays itself until the visitor tries it.
 */
export function VoiceDemo({ onTouch }: { onTouch: () => void }) {
  const [stage, setStage] = useState<Stage>('idle')
  const [shown, setShown] = useState(0)
  const [typed, setTyped] = useState('')
  const line = useRef(0)
  const timers = useRef<number[]>([])
  const live = useRef(false)
  const dictation = useStore((s) => s.settings.dictation)
  const reduce = useStore((s) => s.settings.reduceMotion)

  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = []
  }
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms))
  const words = LINES[line.current % LINES.length].split(' ')

  const start = useCallback(() => {
    if (live.current) return
    live.current = true
    clear()
    setTyped('')
    setShown(0)
    setStage('listening')
    useStore.getState().setDictMode('recording')
  }, [])

  const release = useCallback(() => {
    if (!live.current) return
    live.current = false
    clear()
    const text = LINES[line.current % LINES.length]
    setStage('transcribing')
    useStore.getState().setDictMode('transcribing')
    later(() => {
      setStage('done')
      useStore.getState().setDictMode('done')
      setTyped(text)
      line.current++
    }, 900)
    later(() => {
      useStore.getState().setDictMode('off')
      setStage('idle')
    }, 2600)
  }, [])

  // words arrive while the key is held; the mic level is a fake wave
  useEffect(() => {
    if (stage !== 'listening') return
    const id = window.setInterval(() => setShown((n) => Math.min(n + 1, words.length)), 330)
    const lv = window.setInterval(() => {
      const t = performance.now() / 1000
      bus.target = Math.max(0, Math.sin(t * 5.1) * Math.sin(t * 1.3) * 0.5 + 0.45)
    }, 80)
    return () => {
      window.clearInterval(id)
      window.clearInterval(lv)
    }
  }, [stage, words.length])

  // plays itself until someone uses the key
  const touched = useRef(false)
  useEffect(() => {
    let off = false
    const loop = () => {
      if (off || touched.current) return
      start()
      later(() => !touched.current && release(), 700 + words.length * 330 + 500)
      later(loop, 700 + words.length * 330 + 500 + 3600)
    }
    later(loop, 700)
    return () => {
      off = true
      clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.code === 'Space' && !e.repeat) {
        e.preventDefault()
        touched.current = true
        onTouch()
        start()
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Control') release()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      clear()
      live.current = false
      useStore.getState().setDictMode('off')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, release])

  const pillWords: PillWord[] = words.slice(0, shown).map((text, i, a) => ({ text, final: i < a.length - 2 }))
  const status: PillStatus | undefined =
    stage === 'transcribing'
      ? { icon: 'spinner', title: 'Transcribing', scramble: true }
      : stage === 'done'
        ? { icon: 'check', title: 'Typed' }
        : undefined

  return (
    <>
      <div className="absolute left-0 right-0 flex justify-center" style={{ top: 64, minHeight: 34 }}>
        {stage !== 'idle' && (
          <DictationPill
            words={stage === 'listening' ? pillWords : []}
            status={status}
            layout={dictation.pillLayout}
            background={dictation.pillBackground}
            look={dictation}
            reduceMotion={reduce}
          />
        )}
      </div>

      <div className="absolute left-1/2 top-[250px] w-[620px] -translate-x-1/2">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/35">Any app, any text box</div>
          <div className="min-h-[56px] text-[18px] leading-snug text-white/90">
            {typed || <span className="text-white/25">Your words land here.</span>}
            {stage === 'listening' && <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-white/70" />}
          </div>
        </div>
        <div className="mt-5 flex items-center justify-center gap-3">
          <button
            type="button"
            aria-label="Hold to talk"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              touched.current = true
              onTouch()
              start()
            }}
            onPointerUp={release}
            onPointerCancel={release}
            className={`select-none rounded-full border px-5 py-2.5 text-[13px] font-medium transition-colors ${stage === 'listening' ? 'border-white bg-white text-black' : 'border-white/20 bg-white/[0.06] text-white hover:bg-white/10'}`}
          >
            <kbd className="font-sans">Ctrl</kbd> + <kbd className="font-sans">Space</kbd>
            <span className="ml-2 opacity-60">{stage === 'listening' ? 'release to type' : 'hold to talk'}</span>
          </button>
        </div>
        <p className="mt-3 text-center text-[12px] text-white/35">Esc cancels a locked recording. Audio is never saved; the model runs on your PC.</p>
      </div>
    </>
  )
}
