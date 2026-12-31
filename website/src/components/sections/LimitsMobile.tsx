'use client'

import { useEffect, useState } from 'react'
import { ForecastTab } from '@/hovr/src/components/analytics/ForecastTab'
import { SpendTab } from '@/hovr/src/components/analytics/SpendTab'
import { TimelineTab } from '@/hovr/src/components/analytics/TimelineTab'
import { useHistory } from '@/hovr/src/components/analytics/useHistory'
import { UsageView } from '@/hovr/src/components/UsageView'
import { useStore } from '@/hovr/src/store/appStore'
import { Reveal } from '../Reveal'
import { SectionHeading } from '../SectionHeading'
import './limitsMobile.css'

function Spend() {
  return <SpendTab report={useHistory(30)} days={30} unit="cost" />
}

const VIEWS = [
  { title: 'Every limit, at a glance.', View: UsageView },
  { title: 'When each one runs out.', View: ForecastTab },
  { title: 'What it would cost.', View: Spend },
  { title: 'When each one comes back.', View: () => <TimelineTab mode="calendar" /> }
]

/** The phone version of LimitsSection: the same real app views, one under another, rearranged to a single column. */
export function LimitsMobile() {
  // the app views are only built on a phone: hidden on desktop they would still run
  const [phone, setPhone] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)')
    const update = () => setPhone(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    const st = useStore.getState()
    if (phone && !st.hydrated) void st.hydrate()
  }, [phone])

  return (
    <section className="mx-auto w-full max-w-[560px] px-3 py-6 md:hidden">
      <SectionHeading title="Not just what is left. When it runs out." />
      {VIEWS.map(({ title, View }) => (
        <Reveal key={title} className="mt-8">
          <h3 className="mb-3 px-2 text-[22px] font-bold leading-[1.15] tracking-[-0.035em]">{title}</h3>
          <div className="hovr-stage limits-phone">{phone && <View />}</div>
        </Reveal>
      ))}
    </section>
  )
}
