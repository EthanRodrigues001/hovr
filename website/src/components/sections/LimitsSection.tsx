'use client'

import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Notch } from '@/hovr/src/components/Notch'
import { useStore } from '@/hovr/src/store/appStore'
import { DitherWallpaper } from '../DitherWallpaper'
import { Taskbar } from '../HeroLaptop'
import { SectionHeading } from '../SectionHeading'
import { Notes, PillRow, type Note } from './ShowcaseParts'

const STEP_MS = 14000
const PHONE_SCALE = 0.7

const NOTES: Note[][] = [
  [
    { text: 'every limit,\nhow much is left', x: 30, y: 425, arrow: 'swoosh', ax: 152, ay: 340, flip: 'y' },
    { text: 'analytics\nlives here', x: 968, y: 62, arrow: 'arc', ax: 844, ay: 26, flip: 'xy' }
  ],
  [{ text: 'the moment a limit\nruns out', x: 760, y: 545, arrow: 'wave', ax: 954, ay: 490, flip: 'y' }],
  [{ text: 'cost per day,\nper model', x: 400, y: 570, arrow: 'arc', ax: 286, ay: 526, flip: 'xy' }],
  [{ text: 'every reset,\nmarked', x: 190, y: 425, arrow: 'wave', ax: 244, ay: 358, flip: 'y' }],
  [{ text: 'where the burn\nrate leads', x: 340, y: 432, arrow: 'wave', ax: 554, ay: 390, flip: 'y' }]
]

const TABS = [
  { label: 'Usage', tab: null },
  { label: 'Forecast', tab: 'forecast' },
  { label: 'Spend', tab: 'spend' },
  { label: 'Timeline', tab: 'timeline' },
  { label: 'Monitor', tab: 'monitor' }
] as const

// the Gate unmounts this section off-screen: keep the picked tab so it comes back the same
let lastTab = 0

/** The analytics behind the notch: the opened notch on a desktop, cycling Forecast, Spend, Timeline and Monitor on a timer. */
export function LimitsSection() {
  const [active, setActiveRaw] = useState(lastTab)
  const setActive = (i: number | ((a: number) => number)) => setActiveRaw((a) => (lastTab = typeof i === 'function' ? i(a) : i))
  const [hold, setHold] = useState(false)
  const [seen, setSeen] = useState(false)
  // the doodles wait until the notch has opened, so they never draw beside an empty screen
  const [inked, setInked] = useState(false)
  useEffect(() => {
    if (!seen) return setInked(false)
    const t = window.setTimeout(() => setInked(true), 1100)
    return () => window.clearTimeout(t)
  }, [seen])
  const screen = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(0.7)
  // phones: keep the screen at a readable size and let it be swiped sideways, instead of shrinking the whole desktop to a thumbnail
  const [crop, setCrop] = useState(false)

  useEffect(() => {
    const el = screen.current
    if (!el) return
    const f = () => {
      const c = window.innerWidth < 640
      setCrop(c)
      setFit(c ? PHONE_SCALE : el.clientWidth / 1280)
      if (c) requestAnimationFrame(() => (el.scrollLeft = (1280 * PHONE_SCALE - el.clientWidth) / 2))
    }
    f()
    const ro = new ResizeObserver(f)
    ro.observe(el)
    // the store is shared with the other demos: only drive it while this screen is mostly in view
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.35 })
    io.observe(el)
    return () => {
      ro.disconnect()
      io.disconnect()
    }
  }, [])

  // the real notch, opened on the analytics view
  useEffect(() => {
    const st = useStore.getState()
    if (!st.hydrated) void st.hydrate()
  }, [])
  // the notch and the pill row stay in step: a tab clicked inside the notch moves the row, a row click moves the notch
  const activeRef = useRef(active)
  useEffect(() => {
    activeRef.current = active
    if (!seen) return
    const t = TABS[active].tab
    useStore.setState(t ? { open: true, view: 'analytics', analyticsTab: t } : { open: true, view: 'usage' })
  }, [active, seen])
  useEffect(() => {
    if (!seen) return
    let timer: number | undefined
    const off = useStore.subscribe((s) => {
      window.clearTimeout(timer)
      const idx = s.view === 'usage' ? 0 : s.view === 'analytics' ? TABS.findIndex((t) => t.tab === s.analyticsTab) : -1
      if (s.open && idx >= 0) {
        if (idx !== activeRef.current) setActive(idx)
        return
      }
      // closed, or on a view the row has no tab for (settings): put the current tab back
      timer = window.setTimeout(() => {
        const t = TABS[activeRef.current].tab
        useStore.setState(t ? { open: true, view: 'analytics', analyticsTab: t } : { open: true, view: 'usage' })
      }, 1200)
    })
    return () => {
      off()
      window.clearTimeout(timer)
    }
  }, [seen])

  return (
    <section className="relative mx-auto w-full max-w-[1120px] scroll-mt-24 px-5 py-6 md:py-8">
      <div className="sc rounded-[30px] bg-white/[0.03] px-5 py-6 md:px-8 md:py-7">
        <SectionHeading title="Not just what is left. When it runs out." />

        <div className="mt-5 flex flex-col items-center gap-4">
          <PillRow id="limits" labels={TABS.map((t) => t.label)} active={active} hold={hold} ms={STEP_MS} onPick={setActive} onHold={() => setHold((h) => !h)} onEnd={() => setActive((a) => (a + 1) % TABS.length)} />

          {/* the screen: the notch opens flush with the top edge and swaps views */}
          <div ref={screen} id="limits-panel" role="tabpanel" aria-labelledby={`limits-tab-${active}`} className="relative aspect-[8/5] w-full overflow-hidden rounded-[22px] bg-black max-sm:aspect-auto max-sm:h-[400px] max-sm:touch-pan-x max-sm:overflow-x-auto max-sm:overflow-y-hidden md:w-[min(100%,130vh)]">
            <div className="relative" style={{ width: 1280 * fit, height: 800 * fit }}>
              <div className="hovr-stage absolute left-0 top-0 origin-top-left" style={{ width: 1280, height: 800, transform: `scale(${fit})` }}>
                <DitherWallpaper />
                {seen && <Notch />}
                {!crop && inked && <Notes key={active} notes={NOTES[active]} />}
                <Taskbar />
              </div>
            </div>
          </div>

          {/* the analytics views are the real app: filters, rows and tabs inside the screen respond to clicks */}
          <motion.div aria-hidden className="pointer-events-none relative -mt-2 flex h-6 items-center justify-center text-foreground/70" initial={false} animate={active > 0 ? { opacity: 1, y: 0 } : { opacity: 0, y: -6 }} transition={{ type: 'spring', stiffness: 260, damping: 26 }}>
            <svg width="34" height="30" viewBox="0 0 34 30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2 mt-3">
              <path d="M28 26 C 14 28, 6 20, 8 6" />
              <path d="M2 12 L8 4 L15 11" />
            </svg>
            <span className="text-[21px] leading-none" style={{ fontFamily: 'var(--font-hand)' }}>this is the real app, click the filters and rows</span>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
