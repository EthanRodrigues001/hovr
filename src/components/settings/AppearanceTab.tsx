/**
 * Settings > Appearance: how the notch and the dictation pill look. A live preview sits on top (always on a dark
 * backdrop, so it is easy to see) and every choice below is a visual card you can click.
 */
import { useEffect, useRef, useState } from 'react'
import type { CollapsedStyle } from '../../../shared/types'
import type { ProviderId } from '../../../shared/usage'
import type { Accent, Background, DictationSettings, DitherMethod, NotchAnimation, PillLayout } from '../../../shared/dictation/settings'
import { applyTaper, createAnimation } from '../../dictation/ui/anim'
import { createBackground } from '../../dictation/ui/background'
import { bus } from '../../dictation/ui/levelBus'
import { ACCENT_HEX, hexToRgb } from '../../dictation/ui/palette'
import { PROVIDER_META } from '../../lib/providers'
import { useStore } from '../../store/appStore'
import { DICT_NOTCH, DictationNotch } from '../DictationNotch'
import { DictationPill, type PillStatus, type PillWord } from '../DictationPill'
import { IdleBackground } from '../IdleBackground'
import { CollapsedPill, collapsedWidthFor, useChips } from '../Notch'
import { ProviderPicker } from '../ProviderPicker'
import { Row, Segmented, Switch } from '../ui'

const ANIMS: ReadonlyArray<{ id: NotchAnimation; label: string }> = [
  { id: 'bolt', label: 'Bolt' },
  { id: 'arc', label: 'Arc' },
  { id: 'silk', label: 'Silk' },
  { id: 'strands', label: 'Strands' },
  { id: 'dotscope', label: 'Dot scope' }
]
const BGS: ReadonlyArray<{ id: Background; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'contours', label: 'Contours' },
  { id: 'contoursFine', label: 'Contours, fine' },
  { id: 'ripples', label: 'Ripples' }
]
const DITHERS: ReadonlyArray<{ value: DitherMethod; label: string }> = [
  { value: 'bayer2', label: 'Bayer 2' },
  { value: 'bayer4', label: 'Bayer 4' },
  { value: 'bayer8', label: 'Bayer 8' },
  { value: 'blueNoise', label: 'Blue noise' },
  { value: 'atkinson', label: 'Atkinson' }
]
const ACCENT_LIST = Object.keys(ACCENT_HEX) as Accent[]

type PreviewState = 'idle' | 'recording' | 'transcribing' | 'done' | 'failed'

const SAMPLE = 'Okay so the plan is to ship the dictation update on Friday and then look at the pill'.split(' ')

/** Simulated voice for the preview (only while this tab is open). */
function useFakeVoice(): void {
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = performance.now() / 1000
      bus.target = Math.max(0, Math.sin(t * 5.1) * Math.sin(t * 1.3) * 0.5 + 0.45)
    }, 80)
    return () => {
      window.clearInterval(id)
      bus.target = 0
    }
  }, [])
}

/** Words arrive one by one; each turns white once two more have followed (same idea as the real tracker). */
function useReplayWords(replayKey: number): PillWord[] {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(0)
    let i = 0
    const id = window.setInterval(() => {
      i += 1
      if (i > SAMPLE.length + 3) i = 0
      setN(Math.min(i, SAMPLE.length))
    }, 330)
    return () => window.clearInterval(id)
  }, [replayKey])
  return SAMPLE.slice(0, n)
    .map((text, idx) => ({ text, final: idx < n - 2 || n === SAMPLE.length }))
    .slice(-9)
}

/** A small looping canvas used by the option cards. */
function Swatch({ draw, w, h }: { draw: (ctx: CanvasRenderingContext2D, t: number) => void; w: number; h: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const fn = useRef(draw)
  fn.current = draw
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    let raf = 0
    let last = 0
    const start = performance.now()
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame)
      if (now - last < 1000 / 20) return
      last = now
      fn.current(ctx, (now - start) / 1000)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <canvas ref={ref} width={w} height={h} className="ap-canvas" />
}

function AnimCard({ id, label, on, accent, onPick }: { id: NotchAnimation; label: string; on: boolean; accent: Accent; onPick: () => void }) {
  const anim = useRef(createAnimation(id))
  const color = hexToRgb(ACCENT_HEX[accent])
  return (
    <button type="button" className={`ap-card ${on ? 'on' : ''}`} onClick={onPick} aria-pressed={on}>
      <Swatch
        w={92}
        h={26}
        draw={(ctx, t) => {
          ctx.clearRect(0, 0, 92, 26)
          anim.current.draw(ctx, { w: 92, h: 26, t, level: 0.5 + 0.4 * Math.sin(t * 2.3), color, mode: 'recording' })
          applyTaper(ctx, 92, 26)
        }}
      />
      <span>{label}</span>
    </button>
  )
}

function BgCard({ id, label, on, look, onPick }: { id: Background; label: string; on: boolean; look: DictationSettings; onPick: () => void }) {
  const bg = useRef(createBackground())
  return (
    <button type="button" className={`ap-card ${on ? 'on' : ''}`} onClick={onPick} aria-pressed={on}>
      <Swatch
        w={92}
        h={34}
        draw={(ctx, t) =>
          bg.current.draw(ctx, { w: 92, h: 34, t, level: 0.5 + 0.4 * Math.sin(t * 2.3), color: hexToRgb(ACCENT_HEX[look.accent]), intensity: 1, dither: look.dither, kind: id })
        }
      />
      <span>{label}</span>
    </button>
  )
}

function BackgroundGrid({ value, look, onPick }: { value: Background; look: DictationSettings; onPick: (b: Background) => void }) {
  return (
    <div className="ap-grid">
      {BGS.map((b) => (
        <BgCard key={b.id} id={b.id} label={b.label} on={value === b.id} look={look} onPick={() => onPick(b.id)} />
      ))}
    </div>
  )
}

export function AppearanceTab() {
  const settings = useStore((s) => s.settings)
  const patch = useStore((s) => s.patchSettings)
  const d = settings.dictation
  const set = (change: Partial<DictationSettings>): void => void patch({ dictation: { ...d, ...change } })

  const [state, setState] = useState<PreviewState>(() => (new URLSearchParams(location.search).get('pstate') as PreviewState | null) ?? 'recording')
  const [replay, setReplay] = useState(0)
  useFakeVoice()
  const words = useReplayWords(replay)
  const pillWords = state === 'recording' ? words : state === 'transcribing' ? words.map((w) => ({ ...w, final: true })) : []
  const pillStatus: PillStatus =
    state === 'done'
      ? { icon: 'check', title: 'Pasted into VS Code', detail: '14 words' }
      : state === 'failed'
        ? { icon: 'quiet', title: "Didn't catch that", detail: 'move closer', shake: true }
        : state === 'transcribing'
          ? { icon: 'spinner', title: 'Transcribing', scramble: true }
          : { title: 'Listening', detail: 'say something', esc: true }

  const chips = useChips()
  const loaded = useStore((s) => s.providers.length > 0)
  const providers = useStore((s) => s.providers)
  const pillable = providers.filter((p) => p.enabled && p.installed && p.supportsLimits)
  const hidden = new Set(settings.pillHidden as ProviderId[])
  const togglePill = (id: ProviderId): void => {
    const next = new Set(hidden)
    if (next.has(id)) next.delete(id)
    else if (pillable.filter((p) => !next.has(p.id)).length > 1) next.add(id) // keep at least one on
    void patch({ pillHidden: [...next] })
  }
  const idleW = collapsedWidthFor(chips.length, settings.collapsedStyle, loaded)

  return (
    <div className="tab-body">
      <div className="tab-head">
        <div>
          <h2>Appearance</h2>
          <p className="muted">How the notch and the dictation pill look. The preview reacts to a simulated voice.</p>
        </div>
      </div>

      <div className="ap-preview">
        {state === 'idle' ? (
          <div className="ap-idle" style={{ width: idleW }}>
            <IdleBackground kind={d.baseBackground} look={d} reduceMotion={settings.reduceMotion} />
            <CollapsedPill chips={chips} style={settings.collapsedStyle} />
          </div>
        ) : (
          <div className="ap-notch" style={{ width: DICT_NOTCH.width, height: DICT_NOTCH.height }}>
            <DictationNotch mode={state} look={d} reduceMotion={settings.reduceMotion} />
          </div>
        )}
        <div className="ap-pillrow" style={{ visibility: state === 'idle' ? 'hidden' : 'visible' }}>
          <DictationPill
            words={pillWords}
            layout={d.pillLayout}
            background={d.pillBackground}
            look={d}
            reduceMotion={settings.reduceMotion}
            status={pillStatus}
          />
        </div>
        <div className="ap-controls">
          <Segmented<PreviewState>
            value={state}
            onChange={setState}
            options={[
              { value: 'idle', label: 'Idle' },
              { value: 'recording', label: 'Recording' },
              { value: 'transcribing', label: 'Transcribing' },
              { value: 'done', label: 'Done' },
              { value: 'failed', label: 'Failed' }
            ]}
          />
          <button className="btn btn-ghost" onClick={() => setReplay((n) => n + 1)}>
            Replay text
          </button>
        </div>
      </div>

      <h3 className="sgroup">Everyday notch</h3>
      <Row stack title="Style" hint="What the collapsed notch shows for each tool.">
        <div className="ap-grid">
          {(
            [
              ['chips', 'Percentages'],
              ['compact', 'Compact']
            ] as Array<[CollapsedStyle, string]>
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`ap-card wide ${settings.collapsedStyle === value ? 'on' : ''}`}
              onClick={() => void patch({ collapsedStyle: value })}
              aria-pressed={settings.collapsedStyle === value}
            >
              <div className="ap-mini">
                <CollapsedPill chips={chips} style={value} />
              </div>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </Row>
      {pillable.length > 1 && (
        <Row stack title="Tools in the notch" hint="Pick which tools the collapsed notch shows. At least one stays on.">
          <ProviderPicker items={pillable.map((p) => ({ id: p.id, name: PROVIDER_META[p.id].short }))} hidden={hidden} onToggle={togglePill} allLabel="All tools" />
        </Row>
      )}
      <Row stack title="Background" hint="A dithered pattern in the top-left corner of the everyday notch.">
        <BackgroundGrid value={d.baseBackground} look={d} onPick={(baseBackground) => {
          set({ baseBackground })
          setState('idle') // the everyday notch is what this changes, so show it
        }} />
      </Row>

      <h3 className="sgroup">While dictating</h3>
      <Row stack title="Animation" hint="Plays in the notch while you speak.">
        <div className="ap-grid">
          {ANIMS.map((a) => (
            <AnimCard key={a.id} id={a.id} label={a.label} on={d.notchAnimation === a.id} accent={d.accent} onPick={() => set({ notchAnimation: a.id })} />
          ))}
        </div>
      </Row>
      <Row title="Accent colour" hint="Tints the animation and every background.">
        <div className="ap-swatches">
          {ACCENT_LIST.map((a) => (
            <button
              key={a}
              type="button"
              className={`ap-dot ${d.accent === a ? 'on' : ''}`}
              style={{ background: ACCENT_HEX[a] }}
              onClick={() => set({ accent: a })}
              title={a}
              aria-label={a}
              aria-pressed={d.accent === a}
            />
          ))}
        </div>
      </Row>
      <Row stack title="Background" hint="For the notch and the pill while dictating (the pill shows it at half strength).">
        <BackgroundGrid value={d.notchBackground} look={d} onPick={(b) => set({ notchBackground: b, pillBackground: b })} />
      </Row>
      <Row title="Dither style" hint="How every background pattern is built.">
        <Segmented<DitherMethod> value={d.dither} onChange={(dither) => set({ dither })} options={DITHERS} />
      </Row>
      <Row title="Show the pill" hint="The bar near the bottom that shows your words live. Off means it is never created, which saves a little memory and work.">
        <Switch checked={d.showPill} onChange={(showPill) => set({ showPill })} label="Show the pill" />
      </Row>
      <Row title="Pill layout" hint="Just the words, or the words with an Esc hint.">
        <Segmented<PillLayout>
          value={d.pillLayout}
          onChange={(pillLayout) => set({ pillLayout })}
          options={[
            { value: 'text', label: 'Text only' },
            { value: 'escHint', label: 'Esc hint' }
          ]}
        />
      </Row>
    </div>
  )
}
