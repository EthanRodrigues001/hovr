/** Settings > Dictation > General: on/off, the shortcut, how it works, the microphone, and shortcuts to Models and Vocabulary. */
import { useMemo } from 'react'
import type { DictationMode } from '../../../shared/dictation/controller'
import { useStore } from '../../store/appStore'
import { Segmented, Select, Switch } from '../ui'
import { useDictationSettings, useMicrophones, useModels, useStatus } from './dictationHooks'
import { SHORTCUTS } from './DictationSetup'
import { Card, Keys, KRow, Page, Sec } from './kit'

const VERB: Record<DictationMode, string> = { hold: 'Hold', toggle: 'Tap', 'hold-or-tap': 'Hold or tap' }

export function DictationTab() {
  const { d, set } = useDictationSettings()
  const setTab = useStore((s) => s.setSettingsTab)
  const startSetup = useStore((s) => s.startSetup)
  const status = useStatus()
  const mics = useMicrophones()
  const { models } = useModels()
  const model = useMemo(() => models.find((m) => m.id === d.modelId), [models, d.modelId])
  const hasModel = !!model && model.quants.some((q) => q.install === 'installed')
  const ready = d.enabled && hasModel && !status?.problem

  return (
    <Page title="Dictation" sub="Speak instead of typing, in any app. Everything runs on this PC; your voice is never saved or sent anywhere.">
      <Card className="k-stat">
        <span className={`k-dot ${ready ? 'ok' : d.enabled ? 'warn' : ''}`} />
        <div className="k-t">
          <b>{d.enabled ? 'Enabled' : 'Disabled'}</b>
          <small>
            {status?.problem ? (
              status.problem
            ) : !d.enabled ? (
              'Off. Nothing runs until you turn it on.'
            ) : !hasModel ? (
              'Pick a speech model first.'
            ) : (
              <>
                Ready anywhere · {VERB[d.mode]} <Keys combo={d.shortcut} />
              </>
            )}
          </small>
        </div>
        <Switch checked={d.enabled} onChange={(enabled) => (enabled && !hasModel ? startSetup() : set({ enabled }))} label="Dictation" />
      </Card>

      {!d.setupDone && !d.enabled && (
        <Card className="k-stat">
          <div className="k-t">
            <b>New here?</b>
            <small>A two minute setup gets the model, microphone and shortcut ready and lets you try it. Or leave it off.</small>
          </div>
          <button className="btn btn-primary" onClick={startSetup}>
            Set up
          </button>
        </Card>
      )}

      <Sec>Keys</Sec>
      <Card>
        <KRow title="Shortcut" hint="Pick one that no other app uses.">
          <Keys combo={d.shortcut} />
          <Select<string> value={d.shortcut} onChange={(shortcut) => set({ shortcut })} options={SHORTCUTS} />
        </KRow>
        <KRow title="How it works" hint="Hold to talk and release to finish, tap once to start and again to stop, or both: a quick tap locks recording on.">
          <Segmented<DictationMode>
            value={d.mode}
            onChange={(mode) => set({ mode })}
            options={[
              { value: 'hold', label: 'Hold' },
              { value: 'toggle', label: 'Tap' },
              { value: 'hold-or-tap', label: 'Both' }
            ]}
          />
        </KRow>
      </Card>

      <Sec>Input</Sec>
      <Card>
        <KRow title="Microphone" hint={mics.length === 0 ? 'Uses the system default. Other microphones are listed after your first dictation.' : undefined}>
          <Select value={d.microphoneId} onChange={(microphoneId) => set({ microphoneId })} options={[{ value: '', label: 'System default' }, ...mics.map((m) => ({ value: m.id, label: m.label }))]} />
        </KRow>
        <KRow title="Speech model" hint={model ? `${model.name}${status?.device ? ` · ${status.device}` : ''}` : 'None chosen yet'}>
          <button className="btn" onClick={() => setTab('dictation-models')}>
            Change
          </button>
        </KRow>
        <KRow title="Vocabulary" hint={d.vocabulary.length === 0 ? 'Names and terms it gets wrong' : `${d.vocabulary.length} ${d.vocabulary.length === 1 ? 'term' : 'terms'}`}>
          <button className="btn" onClick={() => setTab('dictation-vocab')}>
            Edit
          </button>
        </KRow>
      </Card>

      {d.setupDone && (
        <Card>
          <KRow title="Setup tour" hint="Walk through the model, microphone and shortcut again.">
            <button className="btn" onClick={startSetup}>
              Run setup again
            </button>
          </KRow>
        </Card>
      )}
    </Page>
  )
}
