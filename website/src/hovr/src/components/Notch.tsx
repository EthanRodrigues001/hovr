/**
 * Notch: the single visible surface. A black pill hanging from the top of the screen (or,
 * as an island, floating just below it) that grows into the usage card or settings when opened.
 *
 * The BrowserWindow is a fixed transparent canvas (see shared/notch.ts); only this
 * element is painted. Size is animated with a spring; content layers crossfade.
 * The inverse-corner "flares" at the top blend the notch into the screen edge.
 */
import { AnimatePresence, motion } from 'motion/react'
import { BarChart3, ChevronRight, Download, RefreshCw, Settings as Cog, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { NOTCH } from '../../shared/notch'
import type { CollapsedStyle } from '../../shared/types'
import { primaryRemainingPercent, tightestFirst } from '../../shared/usageMath'
import type { ProviderStatus } from '../../shared/usage'
import { closeNotch, registerNotchElement } from '../hooks/useNotchHover'
import { PROVIDER_META, remainingTone } from '../lib/providers'
import { useStore } from '../store/appStore'
import { AGENT_MS, AGENT_SIZE, AgentPop } from './AgentPop'
import { BACK_MS, BACK_SIZE, BackReset } from './BackReset'
import { Logo } from './Logo'
import { ProviderLogo } from './ProviderLogo'
import { ProviderRing } from './ProviderRing'
import { IdleBackground } from './IdleBackground'
import { DICT_NOTCH, DictationNotch } from './DictationNotch'
import { EdgeGlow } from './EdgeGlow'
import { ScrollArea } from './ScrollArea'
import { SettingsSheet } from './SettingsSheet'
import { AnalyticsView } from './analytics/AnalyticsView'
import { ToastStack } from './Toast'
import { UsageView } from './UsageView'

const FLARE = 8
/** The island floats this far below the screen edge, and is rounder than the notch when open. */
const ISLAND_TOP = 8
const ISLAND_RADIUS = 32
/** Extra black on each side of an open island, so its corners clear the content (see notch.css). */
const ISLAND_INSET = 10
// islandcn's springs (response / damping fraction) as stiffness / damping at mass 1
const spring = (response: number, damping: number) => ({ type: 'spring' as const, stiffness: (2 * Math.PI / response) ** 2, damping: (4 * Math.PI * damping) / response, mass: 1 })
const ISLAND_OPEN = { width: spring(0.517, 0.824), default: spring(0.497, 0.825) }
const ISLAND_CLOSE = { width: spring(0.46, 0.555), default: spring(0.453, 0.928) }

/** How a view's content arrives and leaves; the island also sharpens it from a short blur. */
function reveal(island: boolean, delay: number) {
  const transition = { duration: island ? 0.24 : delay ? 0.16 : 0.14, delay }
  if (!island) return { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition }
  const hidden = { opacity: 0, scale: 0.92, filter: 'blur(10px)' }
  // the filter is dropped once sharp, so settled text is not drawn through it
  return { initial: hidden, animate: { opacity: 1, scale: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }, exit: hidden, transition }
}
const HEADER_H = 46
const FOOTER_H = 30
const MAX_CHIPS = 4

export interface Chip {
  status: ProviderStatus
  remaining: number | null
}

/** Providers that get a chip in the collapsed pill. */
export function useChips(): Chip[] {
  const providers = useStore((s) => s.providers)
  const usage = useStore((s) => s.usage)
  const pillHidden = useStore((s) => s.settings.pillHidden)
  return useMemo(() => {
    const chips: Chip[] = []
    for (const status of providers) {
      if (!status.enabled || !status.installed || !status.supportsLimits) continue
      if (pillHidden.includes(status.id)) continue
      const windows = usage[status.id]?.windows ?? []
      if (windows.length > 0) chips.push({ status, remaining: primaryRemainingPercent(windows) })
      // Signed in but failing: show a "?" so a silent outage is visible.
      // An expired login cannot be fixed from here, so it stays out of the pill (the card still lists it).
      else if (status.authState === 'authenticated' && status.lastError && !/token expired|sign in/i.test(status.lastError)) {
        chips.push({ status, remaining: null })
      }
    }
    return chips
  }, [providers, usage, pillHidden])
}

/** Edge glow gives each tool a slot of its own, so it grows with the count. */
function edgeWidth(count: number): number {
  const slots = Math.min(count, MAX_CHIPS) * 66 + (count > MAX_CHIPS ? 26 : 0)
  return Math.min(NOTCH.collapsedWidth + 40, 38 + slots)
}

/** One tool as logo and figure (the Mini and Edge glow styles). */
function LogoChip({ chip: { status, remaining } }: { chip: Chip }) {
  return (
    <span className="chip" title={`${status.label}: ${remaining === null ? (status.lastError ?? 'no reading yet') : `${remaining}% left`}`}>
      <ProviderLogo id={status.id} size={13} />
      <span className={`chip-pct ${remaining !== null && remainingTone(remaining) === 'critical' ? 'tone-critical' : ''}`}>{remaining === null ? '–' : `${remaining}%`}</span>
    </span>
  )
}

export function CollapsedPill({ chips, style }: { chips: Chip[]; style: CollapsedStyle }) {
  const loaded = useStore((s) => s.providers.length > 0)
  const island = useStore((s) => s.settings.notchShape === 'island')
  if (chips.length === 0) {
    return (
      <div className="pill pill-empty">
        <Logo size={14} />
        <span>{loaded ? 'No tools connected' : 'HOVR'}</span>
      </div>
    )
  }
  if (style === 'mini') {
    return (
      <div className="pill">
        <LogoChip chip={tightestFirst(chips)[0]} />
      </div>
    )
  }
  const shown = chips.slice(0, MAX_CHIPS)
  const extra = chips.length - shown.length
  if (style === 'edge') {
    const width = edgeWidth(chips.length)
    const pad = 7
    const slot = (width - 2 * pad - (extra > 0 ? 26 : 0)) / shown.length
    return (
      <div className={`pill pill-edge ${island ? 'is-island' : ''}`} style={{ width }}>
        <EdgeGlow width={width} tools={shown.map(({ status, remaining }, i) => ({ color: PROVIDER_META[status.id].accent, remaining, x: pad + slot * (i + 0.5) }))} />
        {shown.map((chip) => (
          <LogoChip key={chip.status.id} chip={chip} />
        ))}
        {extra > 0 && <span className="chip-more">+{extra}</span>}
      </div>
    )
  }
  return (
    <div className="pill">
      {shown.map(({ status, remaining }) => {
        const tone = remaining === null ? 'unknown' : remainingTone(remaining)
        return (
          <span className="chip" key={status.id} title={`${status.label}: ${remaining === null ? (status.lastError ?? 'no reading yet') : `${remaining}% left`}`}>
            {style === 'chips' ? (
              <>
                <ProviderRing id={status.id} remaining={remaining} size={18} ring />
                <span className={`chip-pct ${tone === 'critical' ? 'tone-critical' : ''}`}>{remaining === null ? '–' : `${remaining}%`}</span>
              </>
            ) : (
              <span className="ring-num-wrap">
                <ProviderRing id={status.id} remaining={remaining} size={26} ring />
                <span className={`ring-num ${tone === 'critical' ? 'tone-critical' : ''}`}>{remaining === null ? '–' : remaining}</span>
              </span>
            )}
          </span>
        )
      })}
      {extra > 0 && <span className="chip-more">+{extra}</span>}
    </div>
  )
}

export function collapsedWidthFor(count: number, style: CollapsedStyle, loaded: boolean): number {
  if (count === 0) return loaded ? 168 : 110
  if (style === 'edge') return edgeWidth(count)
  if (style === 'mini') return 96
  const per = style === 'chips' ? 62 : 34
  return Math.min(NOTCH.collapsedWidth + 40, 28 + Math.min(count, MAX_CHIPS) * per + (count > MAX_CHIPS ? 26 : 0))
}

export function UsageLayer({ onContentHeight }: { onContentHeight: (h: number) => void }) {
  const refreshing = useStore((s) => s.refreshing)
  const refresh = useStore((s) => s.refresh)
  const openSettings = useStore((s) => s.openSettings)
  const openAnalytics = useStore((s) => s.openAnalytics)
  const update = useStore((s) => s.updateStatus)
  const installUpdate = useStore((s) => s.installUpdate)
  const contentRef = useRef<HTMLDivElement>(null)
  const usage = useStore((s) => s.usage)
  const checked = useStore((s) => s.providers.length > 0)
  const refreshMinutes = useStore((s) => s.settings.usageRefreshMinutes)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])
  const newest = Math.max(0, ...Object.values(usage).map((u) => (u ? Date.parse(u.checkedAt) || 0 : 0)))
  const mins = newest ? Math.floor((now - newest) / 60_000) : null
  const footerText =
    mins === null
      ? checked
        ? 'Nothing to read yet'
        : 'Waiting for the first reading'
      : `Updated ${mins < 1 ? 'just now' : `${mins}m ago`} · refreshes every ${refreshMinutes} min`

  useLayoutEffect(() => {
    const el = contentRef.current
    if (!el) return
    const ro = new ResizeObserver(() => onContentHeight(el.offsetHeight))
    ro.observe(el)
    onContentHeight(el.offsetHeight)
    return () => ro.disconnect()
  }, [onContentHeight])

  return (
    <div className="layer">
      <div className="nhead" style={{ height: HEADER_H }}>
        <Logo size={15} />
        <span className="nhead-title">HOVR</span>
        <span className="spacer" />
        {(update.phase === 'ready' || update.phase === 'downloading') && (
          <button
            className="update-btn"
            disabled={update.phase !== 'ready'}
            onClick={() => void installUpdate()}
            title={update.phase === 'ready' ? `Restart to update to ${update.version}` : `Downloading ${update.version ?? 'the update'}`}
          >
            <Download size={13} />
            {update.phase === 'ready' ? 'Update' : 'Downloading'}
          </button>
        )}
        <div className="head-cap">
          <button className={`icon-btn ${refreshing ? 'spin' : ''}`} onClick={() => void refresh()} title="Refresh now" aria-label="Refresh now">
            <RefreshCw size={15} />
          </button>
          <button className="icon-btn" onClick={() => openAnalytics()} title="Analytics" aria-label="Analytics">
            <BarChart3 size={15} />
          </button>
          <button className="icon-btn" onClick={() => openSettings()} title="Settings" aria-label="Settings">
            <Cog size={15} />
          </button>
        </div>
        <button className="icon-btn head-close" onClick={closeNotch} title="Close" aria-label="Close">
          <X size={15} />
        </button>
      </div>
      <ScrollArea className="nbody">
        <div ref={contentRef}>
          <UsageView />
        </div>
      </ScrollArea>
      <div className="nfoot" style={{ height: FOOTER_H }}>
        <span className="nfoot-text">{footerText}</span>
        <span className="spacer" />
        <button className="nfoot-link" onClick={() => openAnalytics()}>
          Analytics <ChevronRight size={13} />
        </button>
      </div>
    </div>
  )
}

export function Notch() {
  const open = useStore((s) => s.open)
  const view = useStore((s) => s.view)
  const settings = useStore((s) => s.settings)
  const chips = useChips()
  const [contentH, setContentH] = useState(160)
  const onContentHeight = useCallback((h: number) => setContentH(h), [])

  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    registerNotchElement(ref.current)
    return () => registerNotchElement(null)
  }, [])

  const loaded = useStore((s) => s.providers.length > 0)
  const dictMode = useStore((s) => s.dictMode)
  const inSetup = useStore((s) => s.setup !== null)
  const atHome = useStore((s) => s.settingsTab === 'home')
  const analyticsH = useStore((s) => s.analyticsH)
  const dictating = !open && dictMode !== 'off'
  const back = useStore((s) => s.back)
  const showBack = back !== null && !open && !dictating
  const agent = useStore((s) => s.agent)
  const showAgent = agent !== null && !open && !dictating && !showBack
  useEffect(() => {
    if (!showAgent) return
    const dismiss = (): void => useStore.setState({ agent: null })
    const t = window.setTimeout(dismiss, AGENT_MS)
    return () => {
      window.clearTimeout(t)
      dismiss()
    }
  }, [showAgent])
  // Played once: it is dropped after its time, or as soon as something else takes the notch.
  // shortcut: a reset that lands while a fullscreen app hides the notch goes unseen; queue on show if that matters.
  useEffect(() => {
    if (!showBack) return
    const dismiss = (): void => useStore.setState({ back: null })
    const t = window.setTimeout(dismiss, BACK_MS)
    return () => {
      window.clearTimeout(t)
      dismiss()
    }
  }, [showBack])
  const collapsedW = collapsedWidthFor(chips.length, settings.collapsedStyle, loaded)
  const island = settings.notchShape === 'island'
  const target = dictating
    ? { width: DICT_NOTCH.width, height: DICT_NOTCH.height, radius: 17 }
    : showBack
    ? { ...BACK_SIZE[settings.resetStyle], radius: BACK_SIZE[settings.resetStyle].height / 2 }
    : showAgent
    ? { ...AGENT_SIZE, radius: AGENT_SIZE.height / 2 }
    : !open
    ? { width: collapsedW, height: NOTCH.collapsedHeight, radius: NOTCH.collapsedHeight / 2 }
    : view === 'settings'
      ? { width: NOTCH.settingsWidth, height: inSetup ? Math.min(500, NOTCH.settingsHeight) : atHome ? NOTCH.settingsHomeHeight : NOTCH.settingsHeight, radius: 26 }
      : view === 'analytics'
        ? { width: NOTCH.analyticsWidth, height: Math.min(NOTCH.analyticsHeight, analyticsH ?? NOTCH.analyticsHeight), radius: 28 }
        : { width: NOTCH.cardWidth, height: Math.min(NOTCH.cardMaxHeight, contentH + HEADER_H + FOOTER_H + 14), radius: 26 }

  const motionOff = settings.reduceMotion
  const shape = motionOff
    ? { duration: 0 }
    : island
      ? open ? ISLAND_OPEN : ISLAND_CLOSE
      : { type: 'spring' as const, stiffness: 360, damping: 34, mass: 0.85 }
  const radius = island && open ? ISLAND_RADIUS : target.radius
  const topRadius = island ? radius : 0
  const soft = island && !motionOff

  return (
    <div className={`root ${island ? 'island' : ''}`}>
      <motion.div
        ref={ref}
        className={`notch ${open ? 'is-open' : ''}`}
        initial={false}
        animate={{
          top: island ? ISLAND_TOP : 0,
          width: target.width + (island && open ? ISLAND_INSET * 2 : 0),
          height: target.height,
          borderTopLeftRadius: topRadius,
          borderTopRightRadius: topRadius,
          borderBottomLeftRadius: radius,
          borderBottomRightRadius: radius
        }}
        transition={shape}
        style={{ x: '-50%' }}
      >
        {!island && (
          <>
            <span className="flare flare-l" style={{ width: FLARE, height: FLARE }}>
              <svg width={FLARE} height={FLARE} viewBox={`0 0 ${FLARE} ${FLARE}`}>
                <path d={`M0 0 H${FLARE} V${FLARE} A${FLARE} ${FLARE} 0 0 0 0 0 Z`} fill="#000" />
              </svg>
            </span>
            <span className="flare flare-r" style={{ width: FLARE, height: FLARE }}>
              <svg width={FLARE} height={FLARE} viewBox={`0 0 ${FLARE} ${FLARE}`}>
                <path d={`M${FLARE} 0 H0 V${FLARE} A${FLARE} ${FLARE} 0 0 1 ${FLARE} 0 Z`} fill="#000" />
              </svg>
            </span>
          </>
        )}

        <div className="clip">
          <AnimatePresence initial={false}>
            {dictating && (
              <motion.div key="dictation" className="layer" {...reveal(soft, 0)}>
                <DictationNotch mode={dictMode as Exclude<typeof dictMode, 'off'>} look={settings.dictation} reduceMotion={settings.reduceMotion} />
              </motion.div>
            )}
            {showBack && back && (
              <motion.div key="back" className="layer layer-center" {...reveal(soft, 0)}>
                <BackReset back={back} />
              </motion.div>
            )}
            {showAgent && agent && (
              <motion.div key="agent" className="layer layer-center" {...reveal(soft, 0)}>
                <AgentPop event={agent} />
              </motion.div>
            )}
            {!open && !dictating && !showBack && !showAgent && (
              <motion.div key="collapsed" className="layer layer-center" {...reveal(soft, 0)}>
                <IdleBackground kind={settings.dictation.baseBackground} look={settings.dictation} reduceMotion={settings.reduceMotion} />
                <CollapsedPill chips={chips} style={settings.collapsedStyle} />
              </motion.div>
            )}
            {open && view === 'usage' && (
              <motion.div key="usage" className="layer-wrap" {...reveal(soft, 0.04)}>
                <UsageLayer onContentHeight={onContentHeight} />
              </motion.div>
            )}
            {open && view === 'analytics' && (
              <motion.div key="analytics" className="layer-wrap" {...reveal(soft, 0.04)}>
                <AnalyticsView />
              </motion.div>
            )}
            {open && view === 'settings' && (
              <motion.div key="settings" className="layer-wrap" {...reveal(soft, 0.04)}>
                <SettingsSheet />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <ToastStack />
      </motion.div>
    </div>
  )
}
