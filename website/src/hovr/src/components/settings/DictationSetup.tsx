/**
 * Dictation setup tour (modelled on Hex's first run): Welcome -> Get ready -> Try it -> Done.
 * The speech model starts downloading the moment "Set up" is pressed, the microphone is checked live,
 * and the last step is a real practice dictation into a box. Leaving early puts the master switch back
 * the way it was, so "Not now" really means nothing changed.
 */
import { Check, Mic, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { DictationMode } from '../../../shared/dictation/controller'
import { formatBytes } from '../../../shared/dictation/models'
import { edge } from '../../lib/edge'
import { useStore } from '../../store/appStore'
import { Segmented, Select } from '../ui'
import { useDictationSettings, useMicrophones, useModels } from './dictationHooks'
import { Keys } from './kit'

type Step = 'welcome' | 'ready' | 'try' | 'done'
const STEPS: readonly Step[] = ['welcome', 'ready', 'try', 'done']

export const SHORTCUTS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'Control+Space', label: 'Ctrl + Space' },
  { value: 'Control+Shift+Space', label: 'Ctrl + Shift + Space' },
  { value: 'Control+Alt+D', label: 'Ctrl + Alt + D' },
  { value: 'F9', label: 'F9' }
]

/** Opens the chosen microphone and reports its level, so "it hears me" is visible before the first dictation. */
function useMicCheck(deviceId: string, active: boolean): { state: 'idle' | 'checking' | 'ok' | 'denied'; level: number } {
  const [state, setState] = useState<'idle' | 'checking' | 'ok' | 'denied'>('idle')
  const [level, setLevel] = useState(0)
  useEffect(() => {
    if (!active) return
    let stopped = false
    let stream: MediaStream | undefined
    let ctx: AudioContext | undefined
    let raf = 0
    setState('checking')
    navigator.mediaDevices
      ?.getUserMedia({ audio: deviceId ? { deviceId: { exact: deviceId } } : true })
      .then((s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        ctx = new AudioContext()
        const an = ctx.createAnalyser()
        an.fftSize = 512
        ctx.createMediaStreamSource(s).connect(an)
        const buf = new Uint8Array(an.fftSize)
        setState('ok')
        let last = 0
        const tick = (t: number): void => {
          an.getByteTimeDomainData(buf)
          let peak = 0
          for (const v of buf) peak = Math.max(peak, Math.abs(v - 128))
          if (t - last > 50) {
            last = t
            setLevel(Math.min(1, (peak / 128) * 2.2))
          }
          raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
      })
      .catch(() => !stopped && setState('denied'))
    return () => {
      stopped = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
      void ctx?.close().catch(() => undefined)
      setLevel(0)
    }
  }, [deviceId, active])
  return { state, level }
}

type Practice = 'waiting' | 'listening' | 'transcribing' | 'landed' | 'lost' | 'missed' | 'failed'

/** Follows the live dictation events while the practice step is open. */
function usePractice(active: boolean): { practice: Practice; warming: boolean; text: string; message: string } {
  const [practice, setPractice] = useState<Practice>('waiting')
  const [warming, setWarming] = useState(false)
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!active) return
    let warmTimer: number | undefined
    const off = edge.onDictationUi((e) => {
      if (e.type === 'result') {
        setText(e.text)
        // The paste goes to whatever has focus, so look in the box before claiming success.
        window.setTimeout(() => setPractice(document.querySelector<HTMLTextAreaElement>('.su-box')?.value.trim() ? 'landed' : 'lost'), 500)
        return
      }
      if (e.type !== 'phase') return
      window.clearTimeout(warmTimer)
      setWarming(false)
      if (e.phase === 'starting') {
        setPractice('listening')
        // The first start after install builds GPU shaders and can take a while.
        warmTimer = window.setTimeout(() => setWarming(true), 2500)
      } else if (e.phase === 'listening' || e.phase === 'locked') setPractice('listening')
      else if (e.phase === 'processing') setPractice('transcribing')
      else if (e.phase === 'no-speech' || e.phase === 'muted') setPractice('missed')
      else if (e.phase === 'error') {
        setPractice('failed')
        setMessage(e.message ?? 'Something went wrong.')
      }
    })
    return () => {
      off()
      window.clearTimeout(warmTimer)
    }
  }, [active])
  return { practice, warming, text, message }
}

function verb(mode: DictationMode): string {
  return mode === 'hold' ? 'Hold' : mode === 'toggle' ? 'Tap' : 'Hold'
}

export function DictationSetup() {
  const { d, set } = useDictationSettings()
  const endSetup = useStore((s) => s.endSetup)
  const openSettings = useStore((s) => s.openSettings)
  const [step, setStep] = useState<Step>(() => {
    // Dev mock only: ?setup=ready jumps to a step for screenshots.
    const q = import.meta.env.DEV ? new URLSearchParams(location.search).get('setup') : null
    return STEPS.includes(q as Step) ? (q as Step) : 'welcome'
  })
  const mics = useMicrophones()
  const { models, progress, refresh } = useModels()

  // ---- model: starts downloading as soon as "Set up" is pressed ----
  const row = models.find((m) => m.id === d.modelId) ?? models[0]
  const installed = !!row && row.quants.some((q) => q.install === 'installed')
  const prog = row ? progress[row.id] : undefined
  const busy = !!prog && (prog.phase === 'downloading' || prog.phase === 'verifying')
  const pct = prog && prog.total > 0 ? Math.min(100, Math.round((prog.received / prog.total) * 100)) : 0
  const quant = row?.quants.find((q) => q.quant === row.recommendedQuant) ?? row?.quants[0]
  const started = useRef(false)
  const download = (): void => {
    if (!row || !quant) return
    void edge.downloadDictationModel(row.id, quant.quant).then(refresh)
  }
  useEffect(() => {
    if (step === 'welcome' || started.current || !row || installed || busy) return
    started.current = true
    download()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, row?.id, installed, busy])

  // ---- microphone ----
  const mic = useMicCheck(d.microphoneId, step === 'ready' && d.enabled)
  const micOk = mic.state === 'ok'
  const ready = installed && micOk

  // ---- practice ----
  const pr = usePractice(step === 'try')
  // Load the engine while the person reads the instructions, so the practice is not a cold start.
  useEffect(() => {
    if (step === 'try') void edge.warmDictation()
  }, [step])

  const go = (s: Step): void => setStep(s)
  const begin = (): void => {
    // Dictation must be on for the microphone check and the practice; leaving early restores the old value.
    if (!d.enabled) set({ enabled: true })
    go('ready')
  }
  const finish = (): void => {
    set({ enabled: true, setupDone: true })
    endSetup(true)
  }
  const modelNote = installed
    ? `${row?.name ?? 'Speech model'} · ready`
    : prog?.phase === 'failed'
      ? (prog.error ?? 'The download failed.')
      : prog?.phase === 'verifying'
        ? 'Checking the download…'
        : busy
          ? `${pct}%${prog?.rate ? ` · ${formatBytes(prog.rate)}/s` : ''}`
          : 'Starting…'

  const idx = STEPS.indexOf(step)
  return (
    <div className="layer sheet su">
      <button className="icon-btn su-close" onClick={() => endSetup(false)} title="Close setup" aria-label="Close setup">
        <X size={15} />
      </button>

      <div className="su-body" key={step}>
        {step === 'welcome' && (
          <>
            <div className="su-glyph">
              <Mic size={22} />
            </div>
            <h2>Dictation</h2>
            <p>Hold a key, say what you mean, and hovr types it wherever your cursor is. Your voice is transcribed on this PC and never saved or sent anywhere.</p>
            <div className="su-actions">
              <button className="btn btn-primary su-btn" onClick={begin}>
                Set up
              </button>
              <button className="btn su-btn" onClick={() => endSetup(false)}>
                Not now
              </button>
            </div>
            <small className="su-fine">It stays off until you finish setup or turn it on yourself. The speech model needs about 730 MB of disk.</small>
          </>
        )}

        {step === 'ready' && (
          <>
            <h2>Get ready</h2>
            <p>The speech model downloads once and stays on this PC.</p>
            <div className="su-rows">
              <div className="su-row">
                <div className="su-t">
                  <b>Speech model</b>
                  <small>
                    {row?.name ?? '…'}
                    {quant ? ` · ${formatBytes(quant.size)}` : ''}
                  </small>
                </div>
                <div className="su-state">
                  {installed ? (
                    <span className="su-ok">
                      <Check size={14} /> Ready
                    </span>
                  ) : prog?.phase === 'failed' ? (
                    <button className="btn su-sm" onClick={download}>
                      Try again
                    </button>
                  ) : (
                    <span className="su-dim">{modelNote}</span>
                  )}
                </div>
                {!installed && prog?.phase !== 'failed' && (
                  <div className="su-bar" role="progressbar" aria-valuenow={prog?.phase === 'verifying' ? 100 : pct}>
                    <i style={{ width: `${prog?.phase === 'verifying' ? 100 : pct}%` }} />
                  </div>
                )}
              </div>

              <div className="su-row">
                <div className="su-t">
                  <b>Microphone</b>
                  <small>
                    {mic.state === 'denied'
                      ? 'No access. Allow microphones for desktop apps in Windows Settings > Privacy > Microphone.'
                      : mic.state === 'ok'
                        ? 'Say something to see it move.'
                        : 'Checking…'}
                  </small>
                </div>
                <div className="su-state">
                  <Select
                    value={d.microphoneId}
                    onChange={(microphoneId) => set({ microphoneId })}
                    options={[{ value: '', label: 'System default' }, ...mics.map((m) => ({ value: m.id, label: m.label }))]}
                  />
                </div>
                <div className={`su-meter ${micOk ? '' : 'off'}`} aria-hidden>
                  <i style={{ width: `${Math.round(mic.level * 100)}%` }} />
                </div>
              </div>

              <div className="su-row">
                <div className="su-t">
                  <b>Shortcut</b>
                  <small>Pick one that no other app uses.</small>
                </div>
                <div className="su-state">
                  <Select<string> value={d.shortcut} onChange={(shortcut) => set({ shortcut })} options={SHORTCUTS} />
                  <Segmented<DictationMode>
                    value={d.mode}
                    onChange={(mode) => set({ mode })}
                    options={[
                      { value: 'hold', label: 'Hold' },
                      { value: 'toggle', label: 'Tap' },
                      { value: 'hold-or-tap', label: 'Both' }
                    ]}
                  />
                </div>
              </div>
            </div>
            <div className="su-actions">
              <button className="btn su-btn" onClick={() => go('welcome')}>
                Back
              </button>
              <button className="btn btn-primary su-btn" disabled={!ready} onClick={() => go('try')}>
                Continue
              </button>
            </div>
            {!ready && (
              <small className="su-fine">
                {mic.state === 'denied' ? 'Fix the microphone to continue, or ' : 'Waiting for the model and the microphone. '}
                <button className="su-link" onClick={() => openSettings('dictation-models')}>
                  choose another model
                </button>
                .
              </small>
            )}
          </>
        )}

        {step === 'try' && (
          <>
            <h2>Try it</h2>
            <p>
              Click the box, then {verb(d.mode).toLowerCase()} <Keys combo={d.shortcut} />
              {d.mode === 'toggle' ? ', speak, and tap it again.' : ', say a sentence, and let go.'}
            </p>
            <textarea className="su-box" name="dictation-practice" placeholder="Your words appear here" spellCheck={false} autoComplete="off" rows={3} />
            <div className={`su-status ${pr.practice}`} role="status">
              {pr.practice === 'waiting' && 'Waiting for you…'}
              {pr.practice === 'listening' && (pr.warming ? 'Warming up the speech engine. The first time can take up to half a minute.' : 'Listening…')}
              {pr.practice === 'transcribing' && 'Transcribing…'}
              {pr.practice === 'landed' && (
                <>
                  <Check size={14} /> That worked.
                </>
              )}
              {pr.practice === 'lost' && 'I heard you, but the words didn’t land here. Click the box and try again.'}
              {pr.practice === 'missed' && 'Didn’t catch anything. Try again, a little closer to the microphone.'}
              {pr.practice === 'failed' && pr.message}
            </div>
            <div className="su-actions">
              <button className="btn su-btn" onClick={() => go('ready')}>
                Back
              </button>
              {pr.practice === 'landed' ? (
                <button className="btn btn-primary su-btn" onClick={() => go('done')}>
                  Continue
                </button>
              ) : (
                <button className="btn su-btn" onClick={() => go('done')}>
                  Skip
                </button>
              )}
            </div>
          </>
        )}

        {step === 'done' && (
          <>
            <div className="su-glyph ok">
              <Check size={22} />
            </div>
            <h2>You’re set</h2>
            <p>
              {verb(d.mode)} <Keys combo={d.shortcut} /> in any app to dictate. Vocabulary, output and the look of the notch are in Settings &gt; Dictation.
            </p>
            <div className="su-actions">
              <button className="btn btn-primary su-btn" onClick={finish}>
                Done
              </button>
            </div>
          </>
        )}
      </div>

      <div className="su-dots" aria-hidden>
        {STEPS.map((s, i) => (
          <i key={s} className={i === idx ? 'on' : i < idx ? 'past' : ''} />
        ))}
      </div>
    </div>
  )
}
