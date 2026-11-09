/**
 * Settings > Dictation > Vocabulary: words to spell your way. Each line is stored as "term" or
 * "term | sounds like, sounds like" (see parseVocabularyEntry), so a long list scrolls instead of growing the page.
 */
import { ClipboardPaste, Plus, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { parseVocabularyEntry } from '../../../shared/dictation/postprocess'
import { MAX_VOCABULARY, MAX_VOCABULARY_ENTRY } from '../../../shared/dictation/settings'
import { useDictationSettings } from './dictationHooks'
import { Card, Page } from './kit'

const lineOf = (term: string, sounds: string): string => {
  const t = term.replace(/\s+/g, ' ').trim()
  const s = sounds.split(',').map((x) => x.replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).join(', ')
  return s ? `${t} | ${s}` : t
}

export function DictationVocabTab() {
  const { d, set } = useDictationSettings()
  const [term, setTerm] = useState('')
  const [sounds, setSounds] = useState('')
  const [q, setQ] = useState('')
  const [pasting, setPasting] = useState(false)
  const [paste, setPaste] = useState('')

  const entries = useMemo(
    () => d.vocabulary.map((line, i) => ({ i, line, ...parseVocabularyEntry(line) })).sort((a, b) => a.term.localeCompare(b.term, undefined, { sensitivity: 'base' })),
    [d.vocabulary]
  )
  const needle = q.trim().toLowerCase()
  const shown = needle ? entries.filter((e) => e.line.toLowerCase().includes(needle)) : entries
  const full = d.vocabulary.length >= MAX_VOCABULARY

  /** Add lines; a line whose term already exists replaces the old one. */
  const addLines = (lines: string[]): void => {
    const next = [...d.vocabulary]
    for (const line of lines) {
      const { term: t } = parseVocabularyEntry(line)
      if (!t || line.length > MAX_VOCABULARY_ENTRY) continue
      const at = next.findIndex((x) => parseVocabularyEntry(x).term.toLowerCase() === t.toLowerCase())
      if (at >= 0) next[at] = line
      else if (next.length < MAX_VOCABULARY) next.push(line)
    }
    set({ vocabulary: next })
  }
  const add = (): void => {
    if (!term.trim()) return
    addLines([lineOf(term, sounds)])
    setTerm('')
    setSounds('')
  }
  const addPasted = (): void => {
    addLines(paste.split(/\r?\n/).map((l) => lineOf(l.split('|')[0], l.split('|').slice(1).join(','))).filter(Boolean))
    setPaste('')
    setPasting(false)
  }
  const onKey = (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter') add()
  }

  return (
    <Page title="Vocabulary" count={d.vocabulary.length} sub="Names and terms to spell your way. Add what it hears as “sounds like” if it keeps getting one wrong." right={<span>saved on this PC</span>}>
      <Card>
        <div className="k-addrow">
          <input className="k-input" name="term" autoComplete="off" spellCheck={false} placeholder="Term, for example hovr…" value={term} maxLength={60} onChange={(e) => setTerm(e.target.value)} onKeyDown={onKey} aria-label="Term" />
          <input className="k-input" name="sounds-like" autoComplete="off" spellCheck={false} placeholder="Sounds like (optional)…" value={sounds} maxLength={90} onChange={(e) => setSounds(e.target.value)} onKeyDown={onKey} aria-label="Sounds like" />
          <button className="btn btn-primary" onClick={add} disabled={!term.trim() || full}>
            <Plus size={13} />
            Add
          </button>
        </div>
        <div className="k-addrow">
          <label className="k-search">
            <Search size={13} />
            <input className="k-input" type="search" name="vocab-search" autoComplete="off" spellCheck={false} placeholder={`Search ${d.vocabulary.length} terms…`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search terms" />
          </label>
          <button className="btn btn-ghost" onClick={() => setPasting((p) => !p)} aria-expanded={pasting}>
            <ClipboardPaste size={13} />
            Paste list…
          </button>
        </div>
        {pasting && (
          <div className="k-addrow" style={{ flexDirection: 'column' }}>
            <textarea className="ds-text" rows={5} name="vocab-paste" autoComplete="off" spellCheck={false} placeholder={'One per line. Add what it hears after a bar:\nKubernetes | cooper nettys\nhovr'} value={paste} onChange={(e) => setPaste(e.target.value)} />
            <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setPasting(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={addPasted} disabled={!paste.trim()}>
                Add all
              </button>
            </div>
          </div>
        )}
        <div className="k-scroll">
          {shown.map((e) => (
            <div key={e.i} className="k-vr">
              <b title={e.term}>{e.term}</b>
              <span title={e.aliases.join(', ')}>{e.aliases.length ? e.aliases.join(', ') : '—'}</span>
              <button className="k-iconbtn" aria-label={`Remove ${e.term}`} onClick={() => set({ vocabulary: d.vocabulary.filter((_, i) => i !== e.i) })}>
                <X size={13} />
              </button>
            </div>
          ))}
          {shown.length === 0 && <div className="k-empty">{d.vocabulary.length === 0 ? 'Nothing here yet. Add a name it gets wrong.' : 'No terms match.'}</div>}
        </div>
      </Card>
    </Page>
  )
}
