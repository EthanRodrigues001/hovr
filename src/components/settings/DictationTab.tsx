/**
 * Settings > Dictation: switch it on, pick the shortcut, the speech model (download / use / remove), the microphone,
 * vocabulary and paste behaviour. Everything stays on this PC; the only network use is downloading a model you choose.
 */
import { useEffect, useMemo, useState } from 'react'
import type { DictationMode } from '../../../shared/dictation/controller'
import type { DeviceChoice, DictationModelProgress, DictationModelRow, DictationStatus } from '../../../shared/dictation/ipcTypes'
import { formatBytes, type Quant } from '../../../shared/dictation/models'
import type { DictationSettings, PasteMethod } from '../../../shared/dictation/settings'
import { edge } from '../../lib/edge'
import { useStore } from '../../store/appStore'
import { Row, Segmented, Select, Switch } from '../ui'

const SHORTCUTS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'Control+Space', label: 'Ctrl Space' },
  { value: 'Control+Shift+Space', label: 'Ctrl Shift Space' },
  { value: 'Control+Alt+D', label: 'Ctrl Alt D' },
  { value: 'F9', label: 'F9' }
]

function useStatus(): DictationStatus | null {
  const [s, setS] = useState<DictationStatus | null>(null)
  useEffect(() => {
    void edge.getDictationStatus().then(setS)
    return edge.onDictationStatus(setS)
  }, [])
  return s
}

function useMicrophones(): Array<{ id: string; label: string }> {
  const [mics, setMics] = useState<Array<{ id: string; label: string }>>([])
  useEffect(() => {
    let alive = true
    const load = (): void => {
      void navigator.mediaDevices
        ?.enumerateDevices()
        .then((list) => {
          if (!alive) return
          setMics(list.filter((d) => d.kind === 'audioinput' && d.deviceId !== '' && d.deviceId !== 'default' && d.deviceId !== 'communications').map((d, i) => ({ id: d.deviceId, label: d.label || `Microphone ${i + 1}` })))
        })
        .catch(() => undefined)
    }
    load()
    navigator.mediaDevices?.addEventListener?.('devicechange', load)
    return () => {
      alive = false
      navigator.mediaDevices?.removeEventListener?.('devicechange', load)
    }
  }, [])
  return mics
}

function ModelCard({ row, inUse, progress, onUse, onChanged }: { row: DictationModelRow; inUse: boolean; progress?: DictationModelProgress; onUse: () => void; onChanged: () => void }) {
  const q = row.quants.find((x) => x.quant === row.recommendedQuant) ?? row.quants[0]
  const installed = row.quants.some((x) => x.install === 'installed')
  const busy = progress && (progress.phase === 'downloading' || progress.phase === 'verifying')
  const pct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.received / progress.total) * 100)) : 0
  const download = (quant: Quant): void => void edge.downloadDictationModel(row.id, quant).then(onChanged)
  return (
    <div className={`dl-card ${inUse ? 'on' : ''}`}>
      <div className="dl-top">
        <div>
          <div className="dl-name">
            {row.name}
            {row.streaming && <span className="dl-tag">live text</span>}
            {inUse && installed && <span className="dl-tag dl-use">in use</span>}
          </div>
          <div className="dl-desc">
            {row.devFile ? `Loaded from ${row.devFile} (dev build)` : row.description} · {row.languages.length > 3 ? `${row.languages.length} languages` : row.languages.join(', ')} · {q ? formatBytes(q.size) : ''}
          </div>
        </div>
        <div className="dl-actions">
          {busy ? (
            <button className="btn btn-ghost" onClick={() => void edge.cancelDictationDownload()}>
              Cancel
            </button>
          ) : installed ? (
            <>
              {!inUse && (
                <button className="btn btn-ghost" onClick={onUse}>
                  Use
                </button>
              )}
              {!row.devFile ? (
                <button className="btn btn-ghost" onClick={() => void Promise.all(row.quants.filter((x) => x.install !== 'missing').map((x) => edge.removeDictationModel(row.id, x.quant))).then(onChanged)}>
                  Remove
                </button>
              ) : null}
            </>
          ) : (
            <button className="btn btn-ghost" onClick={() => download(row.recommendedQuant)}>
              {q?.install === 'partial' ? 'Resume' : 'Download'}
            </button>
          )}
        </div>
      </div>
      {busy && progress && (
        <div className="dl-bar" role="progressbar" aria-valuenow={pct}>
          <i style={{ width: `${progress.phase === 'verifying' ? 100 : pct}%` }} />
          <span>{progress.phase === 'verifying' ? 'Checking the download…' : `${pct}% · ${formatBytes(progress.received)} of ${formatBytes(progress.total)}${progress.rate ? ` · ${formatBytes(progress.rate)}/s` : ''}`}</span>
        </div>
      )}
      {progress?.phase === 'failed' && <div className="dl-error">{progress.error ?? 'The download failed. Try again.'}</div>}
    </div>
  )
}

export function DictationTab() {
  const settings = useStore((s) => s.settings)
  const patch = useStore((s) => s.patchSettings)
  const d = settings.dictation
  const set = (change: Partial<DictationSettings>): void => void patch({ dictation: { ...d, ...change } })
  const status = useStatus()
  const mics = useMicrophones()

  const [models, setModels] = useState<DictationModelRow[]>([])
  const [progress, setProgress] = useState<Record<string, DictationModelProgress>>({})
  const [gpus, setGpus] = useState<DeviceChoice[]>([])
  const refreshModels = (): void => void edge.getDictationModels().then(setModels)
  useEffect(() => {
    refreshModels()
    void edge.getDictationDevices().then(setGpus).catch(() => undefined)
    return edge.onDictationProgress((p) => {
      setProgress((prev) => ({ ...prev, [p.modelId]: p }))
      if (p.phase === 'done' || p.phase === 'failed' || p.phase === 'cancelled') refreshModels()
    })
  }, [])

  const [vocab, setVocab] = useState(d.vocabulary.join('\n'))
  useEffect(() => setVocab(d.vocabulary.join('\n')), [d.vocabulary])
  const hasModel = useMemo(() => models.some((m) => m.id === d.modelId && m.quants.some((q) => q.install === 'installed')), [models, d.modelId])

  return (
    <div className="tab-body">
      <div className="tab-head">
        <div>
          <h2>Dictation</h2>
          <p className="muted">Speak instead of typing, in any app. Everything runs on this PC; your voice is never recorded to disk or sent anywhere.</p>
        </div>
      </div>

      <Row title="Dictation" hint={status?.problem ? status.problem : d.enabled ? (hasModel ? 'On. Hold the shortcut and speak.' : 'On, but pick a speech model below first.') : 'Off. Nothing runs until you turn it on.'}>
        <Switch checked={d.enabled} onChange={(enabled) => set({ enabled })} label="Dictation" />
      </Row>

      <h3 className="sgroup">Keys</h3>
      <Row title="Shortcut" hint="Pick one that no other app uses.">
        <Segmented<string> value={d.shortcut} onChange={(shortcut) => set({ shortcut })} options={SHORTCUTS} />
      </Row>
      <Row title="How it works" hint="Hold to talk and release to finish, tap once to start and again to stop, or both: a quick tap locks recording on.">
        <Segmented<DictationMode>
          value={d.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: 'hold', label: 'Hold' },
            { value: 'toggle', label: 'Tap' },
            { value: 'hold-or-tap', label: 'Both' }
          ]}
        />
      </Row>

      <h3 className="sgroup">Speech model</h3>
      <div className="dl-list">
        {models.map((m) => (
          <ModelCard key={m.id} row={m} inUse={m.id === d.modelId} progress={progress[m.id]} onUse={() => set({ modelId: m.id })} onChanged={refreshModels} />
        ))}
      </div>
      <Row title="Import a model" hint="Use a .gguf speech model you already have.">
        <button className="btn btn-ghost" onClick={() => void edge.importDictationModel().then(refreshModels)}>
          Choose file…
        </button>
      </Row>
      {status?.device && <p className="muted ds-note">Running on {status.device}{status.forcedCpu ? ' (CPU only after a graphics error)' : ''}.</p>}
      {gpus.length === 0 && status?.engineRunning === false && <p className="muted ds-note">The graphics card is checked the first time you dictate.</p>}

      <h3 className="sgroup">Microphone</h3>
      <Row title="Input" hint={mics.length === 0 ? "Uses the system default. Other microphones are listed after your first dictation." : "Which microphone to listen to."}>
        <Select
          value={d.microphoneId}
          onChange={(microphoneId) => set({ microphoneId })}
          options={[{ value: '', label: 'System default' }, ...mics.map((m) => ({ value: m.id, label: m.label }))]}
        />
      </Row>

      <h3 className="sgroup">Text</h3>
      <Row stack title="Vocabulary" hint="Names and terms the model gets wrong, one per line (for example hovr). It fixes close matches to your spelling.">
        <textarea
          className="ds-text"
          rows={4}
          value={vocab}
          placeholder={'hovr\nKubernetes'}
          onChange={(e) => setVocab(e.target.value)}
          onBlur={() => set({ vocabulary: vocab.split('\n').map((v) => v.trim()).filter(Boolean) })}
        />
      </Row>
      <Row title="Remove filler words" hint="Takes out “um” and “uh”. English models only.">
        <Switch checked={d.removeFillers} onChange={(removeFillers) => set({ removeFillers })} label="Remove filler words" />
      </Row>

      <h3 className="sgroup">Pasting</h3>
      <Row title="Paste with" hint="Terminals use Ctrl+Shift+V. Auto picks the right one for the app in front.">
        <Segmented<PasteMethod>
          value={d.pasteMethod}
          onChange={(pasteMethod) => set({ pasteMethod })}
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 'ctrl-v', label: 'Ctrl V' },
            { value: 'ctrl-shift-v', label: 'Ctrl Shift V' }
          ]}
        />
      </Row>
      <Row title="Restore my clipboard" hint="Puts back whatever you had copied once the text is pasted.">
        <Switch checked={d.restoreClipboard} onChange={(restoreClipboard) => set({ restoreClipboard })} label="Restore my clipboard" />
      </Row>
      <Row title="Press Enter after pasting" hint="Sends the message in a chat box, for example.">
        <Switch checked={d.autoSubmit} onChange={(autoSubmit) => set({ autoSubmit })} label="Press Enter after pasting" />
      </Row>
      <Row title="Show the pill" hint="The small bar near the bottom of the screen that shows your words as you speak.">
        <Switch checked={d.showPill} onChange={(showPill) => set({ showPill })} label="Show the pill" />
      </Row>

      <h3 className="sgroup">Memory</h3>
      <Row title="Free the model after" hint="How long it stays loaded after you stop. Shorter frees memory sooner; longer starts faster.">
        <Segmented<number>
          value={d.idleUnloadMinutes}
          onChange={(idleUnloadMinutes) => set({ idleUnloadMinutes })}
          options={[
            { value: 1, label: '1 min' },
            { value: 5, label: '5 min' },
            { value: 15, label: '15 min' },
            { value: 60, label: '1 hour' }
          ]}
        />
      </Row>
    </div>
  )
}
