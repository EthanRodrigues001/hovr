/** Settings > Dictation > Models: search and filter the speech models, download, use or remove one. */
import { Download, FileUp, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { DictationModelProgress, DictationModelRow } from '../../../shared/dictation/ipcTypes'
import { DEFAULT_MODEL_ID, formatBytes, type Quant } from '../../../shared/dictation/models'
import { edge } from '../../lib/edge'
import { useDictationSettings, useModels, useStatus } from './dictationHooks'
import { Page } from './kit'

type Filter = 'all' | 'downloaded' | 'english' | 'many'
const FILTERS: ReadonlyArray<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'downloaded', label: 'Downloaded' },
  { id: 'english', label: 'English' },
  { id: 'many', label: 'Many languages' }
]

const isInstalled = (m: DictationModelRow): boolean => m.quants.some((q) => q.install === 'installed')
const langText = (m: DictationModelRow): string => (m.languages.length > 3 ? `${m.languages.length} languages` : m.languages.map((l) => l.toUpperCase()).join(', '))

function ModelCard({ row, inUse, progress, onUse, onChanged }: { row: DictationModelRow; inUse: boolean; progress?: DictationModelProgress; onUse: () => void; onChanged: () => void }) {
  const q = row.quants.find((x) => x.quant === row.recommendedQuant) ?? row.quants[0]
  const installed = isInstalled(row)
  const busy = progress && (progress.phase === 'downloading' || progress.phase === 'verifying')
  const pct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.received / progress.total) * 100)) : 0
  const download = (quant: Quant): void => void edge.downloadDictationModel(row.id, quant).then(onChanged)
  const detail = [row.devFile ? `Loaded from ${row.devFile} (dev build)` : row.streaming ? 'Types as you talk' : 'Text appears when you let go', langText(row), q ? formatBytes(q.size) : ''].filter(Boolean).join(' · ')
  return (
    <div className={`k-model ${inUse && installed ? 'on' : ''}`} style={{ flexWrap: 'wrap' }}>
      <div className="k-model-i">
        <b>
          {row.name}
          {row.id === DEFAULT_MODEL_ID && <span className="k-tag">Recommended</span>}
        </b>
        <small>{detail}</small>
      </div>
      <div className="k-model-a">
        {busy ? (
          <button className="btn" onClick={() => void edge.cancelDictationDownload()}>
            Cancel
          </button>
        ) : installed ? (
          <>
            {inUse ? (
              <span className="k-use">In use</span>
            ) : (
              <button className="btn" onClick={onUse}>
                Use
              </button>
            )}
            {!row.devFile && !inUse && (
              <button className="btn btn-ghost" onClick={() => void Promise.all(row.quants.filter((x) => x.install !== 'missing').map((x) => edge.removeDictationModel(row.id, x.quant))).then(onChanged)}>
                Remove
              </button>
            )}
          </>
        ) : (
          <button className="btn" onClick={() => download(row.recommendedQuant)}>
            <Download size={13} />
            {q?.install === 'partial' ? 'Resume' : 'Get'}
          </button>
        )}
      </div>
      {busy && progress && (
        <div className="dl-bar" role="progressbar" aria-valuenow={pct} style={{ flexBasis: '100%', margin: 0 }}>
          <i style={{ width: `${progress.phase === 'verifying' ? 100 : pct}%` }} />
          <span>{progress.phase === 'verifying' ? 'Checking the download…' : `${pct}% · ${formatBytes(progress.received)} of ${formatBytes(progress.total)}${progress.rate ? ` · ${formatBytes(progress.rate)}/s` : ''}`}</span>
        </div>
      )}
      {progress?.phase === 'failed' && <div className="dl-error" style={{ flexBasis: '100%' }}>{progress.error ?? 'The download failed. Try again.'}</div>}
    </div>
  )
}

export function DictationModelsTab() {
  const { d, set } = useDictationSettings()
  const { models, progress, refresh } = useModels()
  const status = useStatus()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return models.filter((m) => {
      if (needle && !m.name.toLowerCase().includes(needle) && !m.description.toLowerCase().includes(needle)) return false
      if (filter === 'downloaded') return isInstalled(m)
      if (filter === 'english') return m.languages.length === 1 && m.languages[0].startsWith('en')
      if (filter === 'many') return m.languages.length > 3
      return true
    })
  }, [models, q, filter])

  return (
    <Page
      title="Speech models"
      count={models.length}
      sub={status?.device ? `Runs on ${status.device}${status.forcedCpu ? ' (CPU only after a graphics error)' : ''}. Models download once and stay on this PC.` : 'Models download once and stay on this PC.'}
      right={
        <button className="btn" onClick={() => void edge.importDictationModel().then(refresh)}>
          <FileUp size={13} />
          Add file…
        </button>
      }
    >
      <label className="k-search">
        <Search size={13} />
        <input className="k-input" type="search" name="model-search" autoComplete="off" spellCheck={false} placeholder="Search models…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search models" />
      </label>
      <div className="k-chips" role="group" aria-label="Filter models">
        {FILTERS.map((f) => (
          <button key={f.id} className={`k-chip ${filter === f.id ? 'on' : ''}`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      <div className="k-list">
        {shown.map((m) => (
          <ModelCard key={m.id} row={m} inUse={m.id === d.modelId} progress={progress[m.id]} onUse={() => set({ modelId: m.id })} onChanged={refresh} />
        ))}
        {shown.length === 0 && <div className="k-empty">{models.length === 0 ? 'Loading models…' : 'No models match.'}</div>}
      </div>
    </Page>
  )
}
