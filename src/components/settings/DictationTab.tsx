/**
 * Voice typing page: on/off with a live demo, the three press styles, then shortcut, microphone, model and setup.
 */
import { ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { DictationMode } from '../../../shared/dictation/controller'
import type { DictationSettings } from '../../../shared/dictation/settings'
import { useStore } from '../../store/appStore'
import { DICT_NOTCH, DictationNotch } from '../DictationNotch'
import { Select, Switch } from '../ui'
import { useFakeVoice } from './AppearanceTab'
import { useDictationSettings, useMicrophones, useModels, useStatus } from './dictationHooks'
import { useAtRest } from './previewRest'
import '../../styles/settingsVoice.css'

const SHORTCUTS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'Control+Space', label: 'Ctrl + Space' },
  { value: 'Control+Shift+Space', label: 'Ctrl + Shift + Space' },
  { value: 'Control+Alt+D', label: 'Ctrl + Alt + D' },
  { value: 'F9', label: 'F9' }
]

const SENTENCE = 'Send the build notes to the team before lunch.'
const STYLES: ReadonlyArray<[DictationMode, string, string]> = [
  ['hold', 'Hold', 'Keep the keys down while you talk. Let go to finish.'],
  ['toggle', 'Tap', 'Press once, talk hands free, press again to finish.'],
  ['hold-or-tap', 'Both', 'Hold for a quick line, or tap for a long one.']
]
const between = (t: number, a: number, b: number) => t >= a && t < b

/** Milliseconds since mount, 10 times a second. Stays at one telling frame under reduced motion. */
function useClock(still: boolean): number {
  const [ms, setMs] = useState(0)
  const rest = useAtRest()
  useEffect(() => {
    if (still || rest) return
    const id = window.setInterval(() => setMs((t) => t + 100), 100)
    return () => window.clearInterval(id)
  }, [still, rest])
  return still ? 2500 : ms
}

/** What the keys, the notch and the caption do at this moment of a 7 second round. */
function moment(style: 'hold' | 'toggle', ms: number) {
  const c = ms % 7000
  const live = between(c, 900, 4600)
  const done = c >= 4600 && c < 6200
  if (style === 'hold') return { c, live, pressed: live, say: live ? 'Holding, listening' : done ? 'Let go, typed' : 'Ready' }
  const first = between(c, 900, 1400)
  const last = between(c, 4600, 5100)
  return { c, live, pressed: first || last, say: first ? 'Tap to start' : live ? 'Listening, hands off' : last ? 'Tap to stop' : done ? 'Typed' : 'Ready' }
}

const keyNames = (combo: string) => combo.split('+').map((k) => (k === 'Control' ? 'Ctrl' : k))

function Keys({ combo, pressed }: { combo: string; pressed: boolean }) {
  return (
    <span className={`vt-keys ${pressed ? 'down' : ''}`}>
      {keyNames(combo).map((k) => (
        <kbd key={k}>{k}</kbd>
      ))}
    </span>
  )
}

const flare = (side: 'l' | 'r') => (
  <svg className={`vt-flare ${side}`} viewBox="0 0 8 8">
    <path d="M0 0H8V8A8 8 0 0 0 0 0Z" />
  </svg>
)

/** The real dictation notch, closed until `live`. */
function MiniNotch({ live, look, reduceMotion }: { live: boolean; look: DictationSettings; reduceMotion: boolean }) {
  return (
    <span className={`vt-notch ${live ? 'live' : ''}`} aria-hidden>
      {flare('l')}
      {flare('r')}
      {live && (
        <span className="vt-screen" style={{ width: DICT_NOTCH.width, height: DICT_NOTCH.height }}>
          <DictationNotch mode="recording" look={look} reduceMotion={reduceMotion} />
        </span>
      )}
    </span>
  )
}

export function DictationTab() {
  const { d, set } = useDictationSettings()
  const reduceMotion = useStore((s) => s.settings.reduceMotion)
  const setTab = useStore((s) => s.setSettingsTab)
  const startSetup = useStore((s) => s.startSetup)
  const status = useStatus()
  const mics = useMicrophones()
  const { models } = useModels()
  const model = models.find((m) => m.id === d.modelId)
  const hasModel = !!model && model.quants.some((q) => q.install === 'installed')
  useFakeVoice()
  const ms = useClock(reduceMotion)

  // "Both" shows a hold round, then a tap round.
  const styleNow = (mode: DictationMode) => (mode === 'hold-or-tap' ? (Math.floor(ms / 7000) % 2 ? 'toggle' : 'hold') : mode)
  const demo = moment(styleNow(d.mode), ms)
  const typed = demo.c < 1400 || demo.c >= 6200 ? '' : SENTENCE.slice(0, Math.floor((demo.c - 1400) / 70))
  const warning = status?.problem ?? (d.enabled && !hasModel ? 'Pick a speech model first.' : null)

  return (
    <div className="vt">
      <h2 className="vt-sr">Voice typing</h2>
      <section className="vt-hero">
        <div className="vt-top">
          <span>
            <b>Voice typing</b>
            <small className={warning ? 'warn' : ''}>{warning ?? 'Your voice stays on this PC and is never saved.'}</small>
          </span>
          <Switch checked={d.enabled} onChange={(enabled) => (enabled && !hasModel ? startSetup() : set({ enabled }))} label="Voice typing" />
        </div>
        <div className="vt-desk">
          {d.enabled ? (
            <>
              <MiniNotch live={demo.live} look={d} reduceMotion={reduceMotion} />
              <span className="vt-field" aria-hidden>
                {typed}
                <i />
              </span>
              <Keys combo={d.shortcut} pressed={demo.pressed} />
            </>
          ) : (
            <span className="vt-off">Off. Nothing runs until you turn it on.</span>
          )}
        </div>
      </section>

      <div className="vt-styles" role="radiogroup" aria-label="Press style">
        {STYLES.map(([mode, title, hint]) => {
          const m = moment(styleNow(mode), ms)
          return (
            <button key={mode} type="button" role="radio" aria-checked={d.mode === mode} className={`vt-card ${d.mode === mode ? 'on' : ''}`} onClick={() => set({ mode })}>
              <span className="vt-art" aria-hidden>
                <MiniNotch live={m.live} look={d} reduceMotion={reduceMotion} />
                <Keys combo={d.shortcut} pressed={m.pressed} />
                <em>{m.say}</em>
              </span>
              <b>{title}</b>
              <i className="vt-tick" aria-hidden />
              <small>{hint}</small>
            </button>
          )
        })}
      </div>

      <div className="vt-list">
        <div className="vt-row">
          <span>
            <b>Shortcut</b>
            <small>Pick one no other app uses</small>
          </span>
          <Select<string> value={d.shortcut} onChange={(shortcut) => set({ shortcut })} options={SHORTCUTS} />
        </div>
        <div className="vt-row">
          <span>
            <b>Microphone</b>
            <small>{mics.length === 0 ? 'Others are listed after your first dictation' : 'Where hovr listens'}</small>
          </span>
          <Select value={d.microphoneId} onChange={(microphoneId) => set({ microphoneId })} options={[{ value: '', label: 'System default' }, ...mics.map((m) => ({ value: m.id, label: m.label }))]} />
        </div>
        <button type="button" className="vt-row" onClick={() => setTab('dictation-models')}>
          <span>
            <b>Speech model</b>
            <small>{model ? `${model.name}${status?.device ? ` · ${status.device}` : ''}` : 'None chosen yet'}</small>
          </span>
          <ChevronRight size={14} aria-hidden />
        </button>
        <button type="button" className="vt-row" onClick={startSetup}>
          <span>
            <b>Setup tour</b>
            <small>{d.setupDone ? 'Model, microphone and shortcut again' : 'Two minutes: get ready and try it'}</small>
          </span>
          <ChevronRight size={14} aria-hidden />
        </button>
      </div>
    </div>
  )
}
