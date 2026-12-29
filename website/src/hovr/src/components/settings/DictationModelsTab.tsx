/** Voice model page: search and filter the speech models, download, use or remove one. */
import { Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { DictationModelProgress, DictationModelRow } from '../../../shared/dictation/ipcTypes'
import { DEFAULT_MODEL_ID, formatBytes } from '../../../shared/dictation/models'
import { edge } from '../../lib/edge'
import { Select } from '../ui'
import { useDictationSettings, useModels, useStatus } from './dictationHooks'
import { describeDownloadError } from '../../dictation/errorText'
import { Skeleton } from './kit'
import '../../styles/settingsVoiceModel.css'

type Filter = 'all' | 'downloaded' | 'english' | 'many' | 'live'
const FILTERS: ReadonlyArray<{ value: Filter; label: string }> = [
  { value: 'all', label: 'All models' },
  { value: 'downloaded', label: 'Downloaded' },
  { value: 'english', label: 'English only' },
  { value: 'many', label: 'Many languages' },
  { value: 'live', label: 'Types as you talk' }
]

const isInstalled = (m: DictationModelRow): boolean => m.quants.some((q) => q.install === 'installed')
const isEnglish = (m: DictationModelRow): boolean => m.languages.length === 1 && m.languages[0].startsWith('en')
const langText = (m: DictationModelRow): string => (isEnglish(m) ? 'English' : m.languages.length > 3 ? `${m.languages.length} languages` : m.languages.map((l) => l.toUpperCase()).join(', '))
const KEEP: Record<Filter, (m: DictationModelRow) => boolean> = {
  all: () => true,
  downloaded: isInstalled,
  english: isEnglish,
  many: (m) => m.languages.length > 3,
  live: (m) => m.streaming
}

function ModelRow({ row, inUse, progress, onUse, onChanged }: { row: DictationModelRow; inUse: boolean; progress?: DictationModelProgress; onUse: () => void; onChanged: () => void }) {
  const q = row.quants.find((x) => x.quant === row.recommendedQuant) ?? row.quants[0]
  const installed = isInstalled(row)
  const busy = progress && (progress.phase === 'downloading' || progress.phase === 'verifying') ? progress : undefined
  const verifying = busy?.phase === 'verifying'
  const pct = busy && busy.total > 0 ? Math.min(100, Math.round((busy.received / busy.total) * 100)) : 0
  const canUse = installed && !inUse && !busy
  const detail = [q ? formatBytes(q.size) : '', langText(row), row.devFile ? `from ${row.devFile} (dev build)` : row.streaming ? 'types as you talk' : ''].filter(Boolean).join(' · ')
  const remove = (): void => void Promise.all(row.quants.filter((x) => x.install !== 'missing').map((x) => edge.removeDictationModel(row.id, x.quant))).then(onChanged)

  return (
    // the whole row picks the model; the Use button is the keyboard way to do the same
    <li className={`vm-m ${inUse && installed ? 'on' : ''} ${canUse ? 'can' : ''}`} onClick={(e) => canUse && !(e.target as HTMLElement).closest('button') && onUse()}>
      <div className="vm-tx">
        <b>
          {row.name}
          {row.id === DEFAULT_MODEL_ID && <span className="vm-tag">Recommended</span>}
        </b>
        {busy ? (
          <>
            <div className="vm-bar" role="progressbar" aria-label={`Downloading ${row.name}`} aria-valuenow={verifying ? 100 : pct}>
              <i style={{ width: `${verifying ? 100 : pct}%` }} />
            </div>
            <small>{verifying ? 'Checking the download…' : `Downloading ${pct}% · ${formatBytes(busy.received)} of ${formatBytes(busy.total)}${busy.rate ? ` · ${formatBytes(busy.rate)}/s` : ''}`}</small>
          </>
        ) : (
          <small>{detail}</small>
        )}
        {progress?.phase === 'failed' && <small className="vm-err" title={progress.error}>{describeDownloadError(progress.error)}</small>}
      </div>
      {busy ? (
        <button className="vm-btn" onClick={() => void edge.cancelDictationDownload()}>
          Cancel
        </button>
      ) : !installed ? (
        <button className="vm-btn" onClick={() => void edge.downloadDictationModel(row.id, row.recommendedQuant).then(onChanged)}>
          {progress?.phase === 'failed' ? 'Retry' : q?.install === 'partial' ? 'Resume' : 'Download'}
        </button>
      ) : inUse ? (
        <span className="vm-tick" role="img" aria-label="In use" />
      ) : (
        <>
          {!row.devFile && (
            <button className="vm-trash" aria-label={`Remove ${row.name}`} title="Remove" onClick={remove}>
              <Trash2 size={14} />
            </button>
          )}
          <button className="vm-btn" onClick={onUse}>
            Use
          </button>
        </>
      )}
    </li>
  )
}

export function DictationModelsTab() {
  const { d, set } = useDictationSettings()
  const { models, progress, refresh, load, retry } = useModels()
  const status = useStatus()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const needle = q.trim().toLowerCase()
  const shown = models.filter((m) => KEEP[filter](m) && (!needle || m.name.toLowerCase().includes(needle) || m.description.toLowerCase().includes(needle)))

  return (
    <div className="vm">
      <h2 className="vm-sr">Voice model</h2>
      <div className="vm-top">
        <label className="vm-search">
          <Search size={13} />
          <input type="search" name="model-search" autoComplete="off" spellCheck={false} placeholder="Search models" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search models" />
        </label>
        <Select<Filter> value={filter} onChange={setFilter} options={FILTERS} />
        <button className="vm-add" onClick={() => void edge.importDictationModel().then(refresh)}>
          Add file
        </button>
      </div>
      {models.length === 0 && load === 'loading' ? (
        <Skeleton rows={3} label="Loading models…" />
      ) : models.length === 0 ? (
        <div className="vm-none" role="alert">
          Couldn’t load the model list.{' '}
          <button className="vm-btn" onClick={retry}>
            Retry
          </button>
        </div>
      ) : (
        <ul className="vm-list">
          {shown.map((m) => (
            <ModelRow key={m.id} row={m} inUse={m.id === d.modelId} progress={progress[m.id]} onUse={() => set({ modelId: m.id })} onChanged={refresh} />
          ))}
          {shown.length === 0 && <li className="vm-none">No models match.</li>}
        </ul>
      )}
      {status?.device && (
        <p className="vm-foot">
          Runs on {status.device}
          {status.forcedCpu ? ' (CPU only after a graphics error)' : ''}. Models stay on this PC.
        </p>
      )}
    </div>
  )
}
