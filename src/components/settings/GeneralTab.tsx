/**
 * General tab: how the notch behaves. Everything applies immediately.
 * Three picture cards, a preview of the limit warnings, then the short rows.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { DisplayInfo } from '../../../shared/types'
import { applyTaper, createAnimation } from '../../dictation/ui/anim'
import { ACCENT_HEX, hexToRgb } from '../../dictation/ui/palette'
import { edge } from '../../lib/edge'
import { PROVIDER_META } from '../../lib/providers'
import { useStore } from '../../store/appStore'
import { Logo } from '../Logo'
import { CollapsedPill, useChips } from '../Notch'
import { Segmented, Switch } from '../ui'
import { useAtRest } from './previewRest'
import '../../styles/settingsGeneral.css'

const INTERVALS = [1, 5, 10, 15, 30]

/** The same wording electron/main/alerts.ts sends, with example numbers. */
const WARNINGS = [
  ['Claude Code · 5 hour: 8% left', 'This limit is almost used up.'],
  ['Codex · Weekly may run out', 'At this pace it runs out around Sat 18:00, before it resets.']
]

/** The notch as it really looks: black, flared into the top edge. */
export function MiniNotch({ width, height, children }: { width?: number; height?: number; children: ReactNode }) {
  return (
    <span className="gn-notch" style={{ width, height, borderRadius: height ? `0 0 ${height / 2}px ${height / 2}px` : undefined }}>
      <svg className="gn-flare l" viewBox="0 0 8 8">
        <path d="M0 0H8V8A8 8 0 0 0 0 0Z" />
      </svg>
      <svg className="gn-flare r" viewBox="0 0 8 8">
        <path d="M8 0H0V8A8 8 0 0 1 8 0Z" />
      </svg>
      <span className="gn-in">{children}</span>
    </span>
  )
}

/** Your own voice animation: stepping at 7 frames a second when the setting is off, fluid when it is on. */
function Wave({ smooth }: { smooth: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const d = useStore((s) => s.settings.dictation)
  const reduceMotion = useStore((s) => s.settings.reduceMotion)
  const rest = useAtRest()
  const at = useRef(1.3) // the moment on screen, kept across rests
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const anim = createAnimation(d.notchAnimation)
    const color = hexToRgb(ACCENT_HEX[d.accent])
    const draw = (t: number): void => {
      ctx.clearRect(0, 0, 150, 48)
      anim.draw(ctx, { w: 150, h: 48, t, level: 0.55 + 0.4 * Math.sin(t * 2.1), color, mode: 'recording' })
      applyTaper(ctx, 150, 48)
    }
    draw(at.current)
    if (reduceMotion || rest) return
    let raf = 0
    let shown = -1
    let offset: number | undefined
    const loop = (ms: number): void => {
      raf = requestAnimationFrame(loop)
      offset ??= at.current - ms / 1000
      const s = ms / 1000 + offset
      const t = smooth ? s : Math.floor(s * 7) / 7
      if (t !== shown) draw((shown = at.current = t))
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [smooth, d.notchAnimation, d.accent, reduceMotion, rest])
  return <canvas ref={ref} className="gn-wave" width={150} height={48} />
}

const Pointer = () => (
  <svg className="gn-pointer" viewBox="0 0 12 16">
    <path d="M1 1v12l3-3 2 5 2-1-2-4h4z" />
  </svg>
)

export function PicCard({ kind, title, hint, on, onChange, tip, role = 'switch', children }: { kind: string; title: string; hint: string; on: boolean; onChange: (on: boolean) => void; tip?: string; role?: 'switch' | 'radio'; children: ReactNode }) {
  return (
    <button type="button" role={role} aria-checked={on} className={`gn-card ${kind} ${on ? 'on' : ''}`} title={tip} onClick={() => onChange(!on)}>
      <span className="gn-art" aria-hidden>
        {children}
      </span>
      <b>{title}</b>
      <small>{hint}</small>
      <i className="gn-tick" aria-hidden />
    </button>
  )
}

export function GeneralTab() {
  const settings = useStore((s) => s.settings)
  const patch = useStore((s) => s.patchSettings)
  const [displays, setDisplays] = useState<DisplayInfo[]>([])
  const [sent, setSent] = useState(0)
  // Two tools at most: that is what fits a card.
  const chips = useChips().slice(0, 2)
  const [notchW, setNotchW] = useState(96)
  const pill = <CollapsedPill chips={chips} style={settings.collapsedStyle} onWidth={setNotchW} />

  useEffect(() => {
    void edge.getDisplays().then(setDisplays)
  }, [])

  const current = displays.find((d) => d.isCurrent)
  const every = settings.usageRefreshMinutes
  const nextEvery = INTERVALS[(INTERVALS.indexOf(every) + 1) % INTERVALS.length]

  return (
    <div className="gn">
      <h2 className="gn-sr">General</h2>

      <div className="gn-cards">
        <PicCard kind="full" title="Hide in fullscreen" hint="Over games and videos" on={settings.suppressInFullscreen} onChange={(suppressInFullscreen) => void patch({ suppressInFullscreen })}>
          <span className="gn-video">
            <span className="gn-play" />
            <span className="gn-time">
              <span />
            </span>
            <svg className="gn-fsb" viewBox="0 0 14 14">
              <path d="M2 5V2h3M9 2h3v3M12 9v3H9M5 12H2V9" />
            </svg>
          </span>
          <MiniNotch width={notchW}>{pill}</MiniNotch>
          <Pointer />
        </PicCard>
        <PicCard kind="calm" title="Reduce motion" hint="Opens instantly" on={settings.reduceMotion} onChange={(reduceMotion) => void patch({ reduceMotion })}>
          <MiniNotch width={notchW}>
            {pill}
            <span className="gn-usage">
              {chips.map(({ status, remaining }) => (
                <span key={status.id}>
                  {PROVIDER_META[status.id].short}
                  <i>
                    <i style={{ width: `${remaining ?? 0}%`, background: PROVIDER_META[status.id].accent }} />
                  </i>
                </span>
              ))}
            </span>
          </MiniNotch>
          <Pointer />
        </PicCard>
        <PicCard
          kind="smooth"
          title="Smoother animation"
          hint="Needs a restart"
          tip="Draws with the graphics card. Helps on large screens and while screen recording. Uses a little more memory."
          on={settings.smoothAnimation}
          onChange={(smoothAnimation) => void patch({ smoothAnimation })}
        >
          <MiniNotch>
            <Wave smooth={settings.smoothAnimation} />
          </MiniNotch>
        </PicCard>
      </div>

      <div className="gn-warn">
        <div className="gn-row">
          <span>
            <b>Limit warnings</b>
            <small>Windows tells you before a limit ends</small>
          </span>
          <button
            className="btn"
            onClick={() => {
              setSent((n) => n + 1)
              void edge.testAlert()
            }}
          >
            Send test
          </button>
          <Switch checked={settings.notifications} onChange={(notifications) => void patch({ notifications })} label="Limit warnings" />
        </div>
        <div className="gn-desk">
          {settings.notifications ? (
            <div className="gn-toasts" key={sent} aria-label="Example warnings">
              {WARNINGS.map(([title, body]) => (
                <div className="gn-toast" key={title}>
                  <div>
                    <Logo size={16} />
                    hovr<span>now</span>
                  </div>
                  <b>{title}</b>
                  <p>{body}</p>
                </div>
              ))}
            </div>
          ) : (
            <span className="gn-off">Warnings are off</span>
          )}
        </div>
      </div>

      <div className="gn-list">
        <div className="gn-row">
          <span>
            <b>Check usage every</b>
            <small>How often hovr reads your limits</small>
          </span>
          <button className="btn gn-every" aria-label={`Every ${every} minutes. Change to ${nextEvery}`} onClick={() => void patch({ usageRefreshMinutes: nextEvery })}>
            {every} min <i aria-hidden>⇅</i>
          </button>
        </div>
        <div className="gn-row">
          <span>
            <b>Dollar estimates</b>
            <small>Downloads a public price list once a day</small>
          </span>
          <Switch checked={settings.showCostEstimates} onChange={(showCostEstimates) => void patch({ showCostEstimates })} label="Dollar estimates in Analytics" />
        </div>
        <div className="gn-row">
          <span>
            <b>Start with Windows</b>
            <small>Open when you sign in</small>
          </span>
          <Switch checked={settings.launchAtLogin} onChange={(launchAtLogin) => void patch({ launchAtLogin })} label="Start with Windows" />
        </div>
        {displays.length > 1 && (
          <div className="gn-row">
            <span>
              <b>Show on display</b>
              {current && <small>Now: {current.name}</small>}
            </span>
            <Segmented<number>
              value={current?.id ?? displays[0].id}
              onChange={(stickDisplayId) => void patch({ stickDisplayId })}
              options={displays.map((d, i) => ({ value: d.id, label: d.isPrimary ? 'Primary' : `Display ${i + 1}` }))}
            />
          </div>
        )}
      </div>
    </div>
  )
}
