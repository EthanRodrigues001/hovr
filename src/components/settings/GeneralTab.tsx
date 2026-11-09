/**
 * General tab: how the notch behaves. Everything applies immediately.
 */
import { useEffect, useState } from 'react'
import type { DisplayInfo } from '../../../shared/types'
import { edge } from '../../lib/edge'
import { useStore } from '../../store/appStore'
import { Segmented, Switch } from '../ui'
import { Card, KRow, Page, Sec } from './kit'

const INTERVALS = [1, 5, 10, 15, 30] as const

export function GeneralTab() {
  const settings = useStore((s) => s.settings)
  const patch = useStore((s) => s.patchSettings)
  const [displays, setDisplays] = useState<DisplayInfo[]>([])

  useEffect(() => {
    void edge.getDisplays().then(setDisplays)
  }, [])

  const current = displays.find((d) => d.isCurrent)

  return (
    <Page title="General" sub="How the notch behaves. Its look is in Appearance.">
      <Sec>Notch</Sec>
      <Card>
        <KRow title="Ignore hover in fullscreen" hint="Never pop up over games or fullscreen video.">
          <Switch checked={settings.suppressInFullscreen} onChange={(suppressInFullscreen) => void patch({ suppressInFullscreen })} label="Ignore hover in fullscreen" />
        </KRow>
        <KRow title="Reduce motion" hint="Skip the open and close animations.">
          <Switch checked={settings.reduceMotion} onChange={(reduceMotion) => void patch({ reduceMotion })} label="Reduce motion" />
        </KRow>
        <KRow title="Smoother animation" hint="Draws with the graphics card. Helps on large screens and while screen recording. Uses a little more memory. Takes effect after you restart HOVR.">
          <Switch checked={settings.smoothAnimation} onChange={(smoothAnimation) => void patch({ smoothAnimation })} label="Smoother animation" />
        </KRow>
      </Card>

      <Sec>Usage data</Sec>
      <Card>
        <KRow title="Alerts" hint="A notification when a limit is nearly used up or will run out before it resets.">
          <button className="btn btn-ghost" onClick={() => void edge.testAlert()}>
            Send test
          </button>
          <Switch checked={settings.notifications} onChange={(notifications) => void patch({ notifications })} label="Alerts" />
        </KRow>
        <KRow title="Refresh every" hint="How often usage is re-read in the background.">
          <Segmented<number> value={settings.usageRefreshMinutes} onChange={(usageRefreshMinutes) => void patch({ usageRefreshMinutes })} options={INTERVALS.map((m) => ({ value: m, label: `${m}m` }))} />
        </KRow>
        {displays.length > 1 && (
          <KRow title="Show on display" hint={current ? `Now: ${current.name}` : undefined}>
            <Segmented<number>
              value={current?.id ?? displays[0].id}
              onChange={(stickDisplayId) => void patch({ stickDisplayId })}
              options={displays.map((d, i) => ({ value: d.id, label: d.isPrimary ? 'Primary' : `Display ${i + 1}` }))}
            />
          </KRow>
        )}
        <KRow title="Dollar estimates in Analytics" hint="Downloads a public price list once a day. Off shows token counts only.">
          <Switch checked={settings.showCostEstimates} onChange={(showCostEstimates) => void patch({ showCostEstimates })} label="Dollar estimates in Analytics" />
        </KRow>
      </Card>

      <Sec>System</Sec>
      <Card>
        <KRow title="Start with Windows" hint="Launch hovr when you sign in.">
          <Switch checked={settings.launchAtLogin} onChange={(launchAtLogin) => void patch({ launchAtLogin })} label="Start with Windows" />
        </KRow>
      </Card>
    </Page>
  )
}
