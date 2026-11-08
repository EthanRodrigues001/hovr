/**
 * Settings > Appearance: how dictation looks. A live preview of the real notch and pill reacting to a simulated
 * voice sits on top, so every choice below can be judged as you pick it.
 */
import { useEffect, useRef, useState } from 'react'
import type { Accent, Background, DictationSettings, DitherMethod, NotchAnimation, PillLayout } from '../../../shared/dictation/settings'
import { createAnimation, applyTaper } from '../../dictation/ui/anim'
import { createBackground } from '../../dictation/ui/background'
import { bus } from '../../dictation/ui/levelBus'
import { ACCENT_HEX, hexToRgb } from '../../dictation/ui/palette'
import { useStore } from '../../store/appStore'
import { DICT_NOTCH, DictationNotch } from '../DictationNotch'
import { DictationPill, type PillWord } from '../DictationPill'
import { Row, Segmented } from '../ui'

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

type PreviewState = 'recording' | 'transcribing' | 'done' | 'failed'
type Wallpaper = 'dark' | 'colour' | 'light'
const WALL: Record<Wallpaper, string> = {
  dark: '#1b1b1d',
  colour: 'linear-gradient(135deg,#3a2f6b,#1f6f8b 55%,#e07a5f)',
  light: '#dcdcdf'
}

const SAMPLE = 'Okay so the plan is to ship the dictation update on Friday and then look at the pill'.split(' ')

/** Simulated voice for the preview (only while this tab is open). */
function useFakeVoice(active: boolean): void {
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => {
      const t = performance.now() / 1000
      bus.target = Math.max(0, Math.sin(t * 5.1) * Math.sin(t * 1.3) * 0.5 + 0.45)
    }, 80)
    return () => {
      window.clearInterval(id)
      bus.target = 0
    }
  }, [active])
}

/** Words arrive one by one; each turns white once two more have followed (same idea as the real tracker). */
function useReplayWords(replayKey: number): PillWord[] {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(0)
    let i = 0
    const id = window.setInterval(() => {
      i += 1
      if (i > SAMPLE.length + 3) i = 0 // loop with a short pause
      setN(Math.min(i, SAMPLE.length))
    }, 330)
    return () => window.clearInterval(id)
  }, [replayKey])
  const shown = SAMPLE.slice(0, n)
  return shown.map((text, idx) => ({ text, final: idx < n - 2 || n === SAMPLE.length })).slice(-9)
}

/** A small looping canvas used by the option cards. */
function Swatch({ draw, w, h, active }: { draw: (ctx: CanvasRenderingContext2D, t: number) => void; w: number; h: number; active: boolean }) {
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
  return <canvas ref={ref} width={w} height={h} className={`ap-canvas ${active ? 'on' : ''}`} />
}

function AnimCard({ id, label, on, accent, onPick }: { id: NotchAnimation; label: string; on: boolean; accent: Accent; onPick: () => void }) {
  const anim = useRef(createAnimation(id))
  const color = hexToRgb(ACCENT_HEX[accent])
  return (
    <button type="button" className={`ap-card ${on ? 'on' : ''}`} onClick={onPick} aria-pressed={on}>
      <Swatch
        w={92}
        h={26}
        active={on}
        draw={(ctx, t) => {
          ctx.clearRect(0, 0, 92, 26)
          const level = 0.5 + 0.4 * Math.sin(t * 2.3)
          anim.current.draw(ctx, { w: 92, h: 26, t, level, color, mode: 'recording' })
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
        active={on}
        draw={(ctx, t) => {
          const level = 0.5 + 0.4 * Math.sin(t * 2.3)
          bg.current.draw(ctx, { w: 92, h: 34, t, level, color: hexToRgb(ACCENT_HEX[look.accent]), intensity: 0.8, dither: look.dither, kind: id })
        }}
      />
      <span>{label}</span>
    </button>
  )
}

export function AppearanceTab() {
  const settings = useStore((s) => s.settings)
  const patch = useStore((s) => s.patchSettings)
  const d = settings.dictation
  const set = (change: Partial<DictationSettings>): void => void patch({ dictation: { ...d, ...change } })

  const [state, setState] = useState<PreviewState>('recording')
  const [wall, setWall] = useState<Wallpaper>('dark')
  const [replay, setReplay] = useState(0)
  useFakeVoice(true)
  const words = useReplayWords(replay)
  const pillWords = state === 'recording' ? words : state === 'transcribing' ? words.map((w) => ({ ...w, final: true })) : []

  return (
    <div className="tab-body">
      <div className="tab-head">
        <div>
          <h2>Appearance</h2>
          <p className="muted">How dictation looks in the notch and the pill. The preview reacts to a simulated voice.</p>
        </div>
      </div>

      <div className="ap-preview" style={{ background: WALL[wall] }}>
        <div className="ap-notch" style={{ width: DICT_NOTCH.width, height: DICT_NOTCH.height }}>
          <DictationNotch mode={state} look={d} reduceMotion={settings.reduceMotion} />
        </div>
        <div className="ap-pillrow">
          <DictationPill
            words={pillWords}
            layout={d.pillLayout}
            background={d.pillBackground}
            look={d}
            reduceMotion={settings.reduceMotion}
            placeholder={state === 'transcribing' ? 'Transcribing' : state === 'done' ? 'Pasted into VS Code' : state === 'failed' ? "Didn't catch that" : 'Listening'}
          />
        </div>
        <div className="ap-controls">
          <Segmented<PreviewState>
            value={state}
            onChange={setState}
            options={[
              { value: 'recording', label: 'Recording' },
              { value: 'transcribing', label: 'Transcribing' },
              { value: 'done', label: 'Done' },
              { value: 'failed', label: 'Failed' }
            ]}
          />
          <Segmented<Wallpaper>
            value={wall}
            onChange={setWall}
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'colour', label: 'Colour' },
              { value: 'light', label: 'Light' }
            ]}
          />
          <button className="btn btn-ghost" onClick={() => setReplay((n) => n + 1)}>
            Replay text
          </button>
        </div>
      </div>

      <h3 className="sgroup">Notch</h3>
      <Row stack title="Animation" hint="Plays in the notch while you speak.">
        <div className="ap-grid">
          {ANIMS.map((a) => (
            <AnimCard key={a.id} id={a.id} label={a.label} on={d.notchAnimation === a.id} accent={d.accent} onPick={() => set({ notchAnimation: a.id })} />
          ))}
        </div>
      </Row>
      <Row title="Accent colour" hint="Tints the animation and the background.">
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
      <Row stack title="Notch background" hint="A dithered pattern that grows from the corner.">
        <div className="ap-grid">
          {BGS.map((b) => (
            <BgCard key={b.id} id={b.id} label={b.label} on={d.notchBackground === b.id} look={d} onPick={() => set({ notchBackground: b.id })} />
          ))}
        </div>
      </Row>
      <Row title="Dither style" hint="How the background pattern is built.">
        <Segmented<DitherMethod> value={d.dither} onChange={(dither) => set({ dither })} options={DITHERS} />
      </Row>

      <h3 className="sgroup">Pill</h3>
      <Row title="Layout" hint="Just the words, or the words with an Esc hint.">
        <Segmented<PillLayout>
          value={d.pillLayout}
          onChange={(pillLayout) => set({ pillLayout })}
          options={[
            { value: 'text', label: 'Text only' },
            { value: 'escHint', label: 'Esc hint' }
          ]}
        />
      </Row>
      <Row stack title="Pill background" hint="Drawn at half strength so the text stays readable.">
        <div className="ap-grid">
          {BGS.map((b) => (
            <BgCard key={b.id} id={b.id} label={b.label} on={d.pillBackground === b.id} look={d} onPick={() => set({ pillBackground: b.id })} />
          ))}
        </div>
      </Row>
    </div>
  )
}
