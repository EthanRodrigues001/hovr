/**
 * The setup window: Welcome -> Your tools -> Model -> Download -> Microphone -> Try it -> Done.
 * Words on the left, the app's own notch and UI on the right. "Done" is the only thing that marks setup finished; the main process puts the
 * voice typing switch back if the window is closed before that.
 */
import { useEffect, useRef, useState } from 'react'
import { DEFAULT_MODEL_ID, formatBytes } from '../shared/dictation/models'
import type { DictationModelRow } from '../shared/dictation/ipcTypes'
import { Logo } from './components/Logo'
import { Notch } from './components/Notch'
import { SetupTools, toolRows } from './components/SetupTools'
import { Doodle, Waves } from './components/SetupArt'
import { useDictationSettings, useMicrophones, useModels } from './components/settings/dictationHooks'
import { describeDownloadError } from './dictation/errorText'
import { bus } from './dictation/ui/levelBus'
import { useReduceMotion } from './hooks/useReduceMotion'
import { edge } from './lib/edge'
import { applyReduceMotion } from './lib/theme'
import { useStore } from './store/appStore'
import './styles/a11y.css'

const SCREENS = ['welcome', 'tools', 'model', 'download', 'mic', 'blocked', 'try', 'done'] as const
type Step = (typeof SCREENS)[number]
const DOT: Record<Step, number> = { welcome: 0, tools: 1, model: 2, download: 2, mic: 3, blocked: 3, try: 4, done: 5 }
const STEP_DOTS: ReadonlyArray<[Step, string]> = [['welcome', 'Welcome'], ['tools', 'Your tools'], ['model', 'Model'], ['mic', 'Microphone'], ['try', 'Try it'], ['done', 'Done']]

const installedQuant = (m?: DictationModelRow): boolean => !!m && m.quants.some((q) => q.install === 'installed')
const bestQuant = (m: DictationModelRow) => m.quants.find((q) => q.quant === m.recommendedQuant) ?? m.quants[0]
const SAY = 'Let’s ship it on Friday, and I’ll write the notes tonight.'.split(' ')
const keyName = (k: string): string => (k === 'Control' ? 'Ctrl' : k)

/** Opens one microphone and reports its level, so "it hears me" is visible. */
function useMicLevel(deviceId: string, attempt = 0): { state: 'checking' | 'ok' | 'denied'; level: number } {
  const [state, setState] = useState<'checking' | 'ok' | 'denied'>('checking')
  const [level, setLevel] = useState(0)
  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    let ctx: AudioContext | undefined
    let timer: number | undefined
    navigator.mediaDevices
      ?.getUserMedia({ audio: deviceId ? { deviceId: { exact: deviceId } } : true })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop())
        stream = s
        ctx = new AudioContext()
        const an = ctx.createAnalyser()
        an.fftSize = 512
        ctx.createMediaStreamSource(s).connect(an)
        const buf = new Uint8Array(an.fftSize)
        setState('ok')
        timer = window.setInterval(() => {
          an.getByteTimeDomainData(buf)
          let peak = 0
          for (const v of buf) peak = Math.max(peak, Math.abs(v - 128))
          setLevel(Math.min(1, (peak / 128) * 2.2))
        }, 80)
      })
      .catch(() => !stopped && setState('denied'))
    return () => {
      stopped = true
      window.clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
      void ctx?.close().catch(() => undefined)
    }
  }, [deviceId, attempt])
  return { state, level }
}

function Row(props: { checked: boolean; onPick: () => void; title: string; tag?: string; sub?: string; end?: React.ReactNode }) {
  return (
    <button className="ob-m" role="radio" aria-checked={props.checked} onClick={props.onPick}>
      <span className="ob-t">
        <b>
          {props.title}
          {props.tag && <span className="ob-tag">{props.tag}</span>}
        </b>
        {props.sub && <small>{props.sub}</small>}
      </span>
      {props.end}
      <span className="ob-tick" aria-hidden />
    </button>
  )
}

/** A voice line that swells with the level. */
function Wave({ level }: { level: number }) {
  let d = 'M1 9'
  for (let x = 3; x < 64; x += 2) d += ` L${x} ${(9 + 8 * level * Math.sin(x / 3) * Math.sin((x / 64) * Math.PI)).toFixed(1)}`
  return (
    <svg className="ob-wave" viewBox="0 0 64 18" aria-hidden>
      <path d={d} />
    </svg>
  )
}

function MicRow(props: { id: string; label: string; checked: boolean; onPick: () => void }) {
  const { level } = useMicLevel(props.id)
  // the notch above follows whichever mic is picked
  useEffect(() => {
    if (props.checked) bus.target = level
  }, [props.checked, level])
  return <Row checked={props.checked} onPick={props.onPick} title={props.label} end={<Wave level={level} />} />
}

/** Words on the left, the app's own UI for that step on the right. */
function Screen({ title, text, actions, children, top }: { title: string; text: React.ReactNode; actions: React.ReactNode; children?: React.ReactNode; top?: boolean }) {
  return (
    <>
      <div className="ob-words" aria-live="polite">
        <h1>{title}</h1>
        <p>{text}</p>
        <div className="ob-acts">{actions}</div>
      </div>
      <div className={`ob-on ${top ? 'top' : ''}`}>{children}</div>
    </>
  )
}

/** Every microphone with its own voice line; blocked access takes over the screen. */
function Mic({ go, attempt, retry, blocked }: { go: (s: Step) => void; attempt: number; retry: () => void; blocked: boolean }) {
  const { d, set } = useDictationSettings()
  const mics = useMicrophones()
  const system = useMicLevel('', attempt)

  useEffect(() => {
    if (system.state === 'denied' && !blocked) go('blocked')
    if (system.state === 'ok' && blocked) go('mic')
  }, [system.state, blocked, go])
  // Windows gives no event when the switch is flipped, so look again every couple of seconds.
  useEffect(() => {
    if (!blocked) return
    const t = window.setInterval(retry, 2000)
    return () => window.clearInterval(t)
  }, [blocked, retry])

  if (blocked)
    return (
      <Screen
        title="Windows is blocking the mic"
        text="Turn this switch on in Windows settings. HOVR carries on by itself."
        actions={
          <button className="ob-go" onClick={() => void edge.openMicrophoneSettings()}>
            Open Settings
          </button>
        }
      >
        <div className="ob-card ob-row">
          <span>
            Let desktop apps access your microphone
            <small>Privacy &amp; security › Microphone</small>
          </span>
          <span className="ob-switch" aria-hidden>
            <i />
          </span>
        </div>
      </Screen>
    )

  const chosen = mics.some((m) => m.id === d.microphoneId) ? d.microphoneId : ''
  return (
    <Screen
      title="Say something"
      text={system.state === 'ok' && mics.length === 0 ? 'No microphone found. Plug one in and it shows up here.' : 'Pick the microphone whose line moves when you talk.'}
      actions={
        <>
          <button className="ob-go" disabled={system.state !== 'ok'} onClick={() => go('try')}>
            Use this mic
          </button>
          <button className="ob-txt" onClick={() => void edge.openMicrophoneSettings()}>
            Nothing moves?
          </button>
        </>
      }
    >
      <div className="ob-card" role="radiogroup" aria-label="Microphone">
        <MicRow id="" label="Windows default" checked={chosen === ''} onPick={() => set({ microphoneId: '' })} />
        {mics.map((m) => (
          <MicRow key={m.id} id={m.id} label={m.label} checked={chosen === m.id} onPick={() => set({ microphoneId: m.id })} />
        ))}
      </div>
    </Screen>
  )
}

export default function SetupApp() {
  const { d, set } = useDictationSettings()
  const hydrated = useStore((s) => s.hydrated)
  const { models, progress, refresh } = useModels()
  const [screen, setScreen] = useState<Step>(() => {
    // Dev mock only: ?screen=mic jumps there for screenshots.
    const q = import.meta.env.DEV ? new URLSearchParams(location.search).get('screen') : null
    return SCREENS.includes(q as Step) ? (q as Step) : 'welcome'
  })
  const [attempt, setAttempt] = useState(0)
  const retryMic = useRef(() => setAttempt((n) => n + 1)).current
  const reduceMotion = useReduceMotion()
  useEffect(() => applyReduceMotion(reduceMotion), [reduceMotion])

  useEffect(() => {
    document.title = 'HOVR setup'
    document.documentElement.classList.add('setup')
    void useStore.getState().hydrate()
    const off = [edge.onSettings(useStore.getState().setSettings), edge.onUsage(useStore.getState().setUsageState)]
    return () => off.forEach((f) => f())
  }, [])

  // ---- tools ----
  const providers = useStore((s) => s.providers)
  const rescan = useStore((s) => s.refresh)
  const refreshing = useStore((s) => s.refreshing)
  const tools = toolRows(providers)
  const found = tools.some((p) => p.installed && !p.installable)

  // ---- model ----
  const [picked, setPicked] = useState('')
  const row =
    models.find((m) => m.id === picked) ??
    models.find((m) => m.id === d.modelId && installedQuant(m)) ??
    models.find(installedQuant) ??
    models.find((m) => m.id === d.modelId) ??
    models[0]
  const installed = installedQuant(row)
  const prog = row ? progress[row.id] : undefined
  const pct = installed ? 100 : prog && prog.total > 0 ? Math.min(99, Math.floor((prog.received / prog.total) * 100)) : 0
  const failed = !installed && prog?.phase === 'failed'
  const size = row ? bestQuant(row).size : 0

  const download = (): void => {
    if (row) void edge.downloadDictationModel(row.id, bestQuant(row).quant).then(refresh)
  }
  const useModel = (): void => {
    if (!row) return
    set({ modelId: row.id })
    if (installed) return setScreen('mic')
    download()
    setScreen('download')
  }

  // ---- try it ----
  const [phase, setPhase] = useState('')
  const [said, setSaid] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (screen !== 'try' || !hydrated) return
    // The shortcut only works while voice typing is on.
    if (!useStore.getState().settings.dictation.enabled) set({ enabled: true })
    void edge.warmDictation()
    box.current?.focus()
    return edge.onDictationUi((e) => {
      if (e.type === 'result') setSaid(true)
      else if (e.type === 'phase') setPhase(e.phase === 'error' ? (e.message ?? 'Something went wrong.') : e.phase)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, hydrated])
  const listening = phase === 'starting' || phase === 'listening' || phase === 'locked'

  // ---- the app's own notch on the right ----
  const [demo, setDemo] = useState<'closed' | 'open' | 'voice'>('open')
  useEffect(() => {
    if (screen !== 'welcome') return
    if (reduceMotion) return setDemo('open')
    let t = 0
    const next = (to: 'closed' | 'open' | 'voice'): void => {
      setDemo(to)
      t = window.setTimeout(() => next(to === 'closed' ? 'open' : to === 'open' ? 'voice' : 'closed'), to === 'closed' ? 1200 : to === 'open' ? 5600 : 6400)
    }
    next('closed')
    return () => window.clearTimeout(t)
  }, [screen, reduceMotion])

  const [typed, setTyped] = useState(0)
  useEffect(() => {
    setTyped(0)
    if (demo !== 'voice' || screen !== 'welcome') return
    const words = window.setInterval(() => setTyped((n) => n + 1), 260)
    const level = window.setInterval(() => {
      const t = performance.now() / 1000
      bus.target = Math.max(0, Math.sin(t * 5.1) * Math.sin(t * 1.3) * 0.5 + 0.45)
    }, 80)
    return () => {
      window.clearInterval(words)
      window.clearInterval(level)
    }
  }, [demo, screen])

  const heard = useMicLevel(d.microphoneId, attempt)
  useEffect(() => {
    if (screen === 'try') bus.target = heard.level
  }, [screen, heard.level])

  const dictMode =
    screen === 'welcome' ? (demo === 'voice' ? 'recording' : 'off') : screen === 'mic' ? 'recording' : screen === 'try' ? (listening ? 'recording' : phase === 'processing' ? 'transcribing' : 'off') : 'off'
  const open = screen === 'welcome' && demo === 'open'
  useEffect(() => {
    useStore.setState({ open, view: 'usage', dictMode })
  }, [open, dictMode, hydrated])

  const finish = (): void => {
    set({ enabled: true, setupDone: true })
    window.setTimeout(() => window.close(), 200)
  }

  if (!hydrated) return <div className="ob" />
  const combo = d.shortcut.split('+').map(keyName).join(' + ')
  const hold = d.mode === 'toggle' ? 'Tap' : 'Hold'
  const note = (
    <div className="ob-card ob-pad">
      <header>Untitled – Notepad</header>
      {screen === 'try' ? (
        <textarea ref={box} name="dictation-practice" aria-label="Practice text" placeholder={listening ? 'Listening…' : 'Your words land here…'} spellCheck={false} autoComplete="off" />
      ) : (
        <div>{typed ? SAY.slice(0, typed).join(' ') : <span className="ob-ph">Listening…</span>}</div>
      )}
    </div>
  )
  const ring = (value: number, colour: string) => (
    <div className="ob-ring">
      <i style={{ background: `conic-gradient(${colour} ${value}%, #ffffff24 0)` }} />
      <b>{value}%</b>
    </div>
  )
  const art =
    screen === 'welcome' ? (demo === 'closed' ? null : demo) : screen === 'model' ? (installed ? 'model' : null) : screen === 'download' ? (failed ? 'failed' : installed ? null : 'download') : screen

  return (
    <div className="ob">
      <aside className="ob-say">
        <div className="ob-brand">
          <Logo size={17} />
          HOVR
        </div>
        <div className="ob-foot">
        <nav className="ob-dots" aria-label="Setup steps">
          {STEP_DOTS.map(([to, name], i) => (
            // only earlier steps can be picked: later ones are reached by finishing this one
            <button key={to} className={i === DOT[screen] ? 'on' : ''} disabled={i >= DOT[screen]} aria-current={i === DOT[screen] ? 'step' : undefined} aria-label={i < DOT[screen] ? `Back to ${name}` : name} title={i < DOT[screen] ? `Back to ${name}` : undefined} onClick={() => setScreen(to)} />
          ))}
        </nav>
          {screen !== 'done' && (
            <button className="ob-txt ob-skip" onClick={() => window.close()}>
              Skip setup
            </button>
          )}
        </div>
      </aside>
      <section className="ob-stage">
        <Waves still={reduceMotion} />
        {['welcome', 'mic', 'try', 'done'].includes(screen) && (
          <div className={`ob-notch ${open ? 'is-open' : ''}`} inert>
            <Notch />
          </div>
        )}
        <div className="ob-ctl">
          <button aria-label="Minimise" onClick={() => void edge.minimiseSetup()}>
            –
          </button>
          <button aria-label="Close" onClick={() => window.close()}>
            ✕
          </button>
        </div>
      </section>

      {screen === 'welcome' && (
        <Screen
          title="Your AI limits and your voice, at the top of your screen"
          text="Point at the notch to see what’s left of each plan. Or talk, and HOVR types it for you."
          actions={
            <button className="ob-go" onClick={() => setScreen('tools')}>
              Get started
            </button>
          }
        >
          {demo === 'voice' && note}
        </Screen>
      )}

      {screen === 'tools' && (
        <Screen
          title="Your tools"
          text={tools.length ? 'HOVR shows the limits for these. Install any you’re missing.' : 'Looking for your AI tools…'}
          actions={
            <>
              <button className="ob-go" disabled={!found} onClick={() => setScreen('model')}>
                Continue
              </button>
              <button className="ob-txt" disabled={refreshing} onClick={() => void rescan()}>
                {refreshing ? 'Checking…' : 'Check again'}
              </button>
              {!found && (
                <button className="ob-txt" onClick={() => setScreen('model')}>
                  Skip
                </button>
              )}
            </>
          }
        >
          {tools.length > 0 && <SetupTools rows={tools} />}
        </Screen>
      )}

      {screen === 'model' && (
        <Screen
          title="Choose a speech model"
          text={installed ? 'This one is already on your computer. Nothing to download.' : 'It downloads once and runs on this PC.'}
          actions={
            <button className="ob-go" disabled={!row} onClick={useModel}>
              {installed ? 'Continue' : `Install ${formatBytes(size)}`}
            </button>
          }
        >
          <div className="ob-card" role="radiogroup" aria-label="Speech model">
            {models.map((m) => (
              <Row
                key={m.id}
                checked={m.id === row?.id}
                onPick={() => setPicked(m.id)}
                title={m.name}
                tag={m.id === DEFAULT_MODEL_ID ? 'Recommended' : undefined}
                sub={m.description}
                end={<span className="ob-meta">{installedQuant(m) ? 'On this PC' : formatBytes(bestQuant(m).size)}</span>}
              />
            ))}
          </div>
        </Screen>
      )}

      {screen === 'download' &&
        (failed ? (
          <Screen
            title="The download stopped"
            text={<span role="alert">{describeDownloadError(prog?.error)}</span>}
            actions={
              <>
                <button className="ob-go" onClick={download}>
                  Retry
                </button>
                <button className="ob-txt" onClick={() => setScreen('model')}>
                  Pick another
                </button>
              </>
            }
          >
            {ring(pct, '#f87171')}
          </Screen>
        ) : (
          <Screen
            title={installed ? 'Model installed' : 'Downloading the model'}
            text={`${row?.name ?? ''}. You can skip this and finish later.`}
            actions={
              <button className="ob-go" disabled={!installed} onClick={() => setScreen('mic')}>
                Continue
              </button>
            }
          >
            {ring(pct, '#fff')}
            <div className="ob-under" role="progressbar" aria-valuenow={pct}>
              {prog?.phase === 'verifying' ? 'Checking the download…' : `${formatBytes(installed ? size : (prog?.received ?? 0))} of ${formatBytes(size)}`}
            </div>
          </Screen>
        ))}

      {(screen === 'mic' || screen === 'blocked') && <Mic go={setScreen} attempt={attempt} retry={retryMic} blocked={screen === 'blocked'} />}

      {screen === 'try' && (
        <Screen
          title="Try it"
          text={`${hold} ${combo}, say a sentence, then ${d.mode === 'toggle' ? 'tap again' : 'let go'}.`}
          actions={
            <>
              <button className="ob-go" disabled={!said} onClick={() => setScreen('done')}>
                Continue
              </button>
              {!said && (
                <button className="ob-txt" onClick={() => setScreen('done')}>
                  Skip
                </button>
              )}
            </>
          }
        >
          {note}
          <p className="ob-status" role="status">
            {phase === 'no-speech' || phase === 'muted' ? 'Didn’t catch anything. Try again, a little closer.' : phase === 'starting' ? 'Starting. The first time can take half a minute.' : !listening && !['', 'idle', 'processing', 'done'].includes(phase) && !said ? phase : ''}
          </p>
        </Screen>
      )}

      {screen === 'done' && (
        <Screen
          title="You’re set"
          text={`Point at the top of your screen for your limits. ${hold} ${combo} anywhere to type.`}
          actions={
            <button className="ob-go" onClick={finish}>
              Done
            </button>
          }
        />
      )}
      {/* the tools card grows with its rows, so its arrow moves up with the card's top edge */}
      {screen !== 'tools' ? <Doodle at={art} /> : tools[0]?.authState === 'authenticated' && tools.length <= 5 && <Doodle at="tools" lift={(tools.length - 3) * 27} />}
    </div>
  )
}
