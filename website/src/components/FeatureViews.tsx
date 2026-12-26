'use client'

import { useEffect, useRef, useState } from 'react'
import { AnalyticsView } from '@/hovr/src/components/analytics/AnalyticsView'
import { UsageLayer } from '@/hovr/src/components/Notch'
import { SettingsSheet } from '@/hovr/src/components/SettingsSheet'
import { useStore } from '@/hovr/src/store/appStore'
import { AlertShot, PillShot } from './ShotCards'

/** Every view is laid out at this size, then scaled to fit the panel. */
export const DESIGN = { w: 900, h: 600 }

type Tab = 'forecast' | 'spend' | 'timeline' | 'monitor'

/** The app's own analytics view, on the chosen tab. */
function Analytics({ tab }: { tab: Tab }) {
  useEffect(() => {
    useStore.setState({ analyticsTab: tab })
  }, [tab])
  return (
    <div className="layer-wrap">
      <AnalyticsView />
    </div>
  )
}

/** The app's own usage layer. */
function Usage() {
  return (
    <div className="layer-wrap">
      <UsageLayer onContentHeight={() => undefined} />
    </div>
  )
}

export const VIEWS: Array<() => React.ReactNode> = [
  () => <Usage />,
  () => <SettingsSheet />,
  () => <PillShot />,
  () => <Analytics tab="forecast" />,
  () => <Analytics tab="spend" />,
  () => <Analytics tab="timeline" />,
  () => <AlertShot />,
  () => <Analytics tab="monitor" />
]

/** Renders a view at DESIGN size, scaled to the width of its container. The app's own components, live. */
export function Scaled({ index }: { index: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  const hydrated = useStore((s) => s.hydrated)

  useEffect(() => {
    if (!useStore.getState().hydrated) void useStore.getState().hydrate()
  }, [])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setScale(el.clientWidth / DESIGN.w)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const fixed = index === 2 || index === 6 // these two are drawn at 960x640
  const w = fixed ? 960 : DESIGN.w
  const h = fixed ? 640 : DESIGN.h

  return (
    <div ref={box} className="absolute inset-0">
      {hydrated && scale > 0 && (
        <div
          className="hovr-stage relative origin-top-left overflow-hidden bg-black"
          style={{ width: w, height: h, transform: `scale(${(box.current?.clientWidth ?? 0) / w})` }}
        >
          {VIEWS[index]()}
        </div>
      )}
    </div>
  )
}
