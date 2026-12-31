/**
 * My words page: words to spell your way. Each line is stored as "term" or
 * "term | sounds like, sounds like" (see parseVocabularyEntry). The pill on top shows what an entry does.
 */
import { Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { parseVocabularyEntry } from '../../../shared/dictation/postprocess'
import { MAX_VOCABULARY, MAX_VOCABULARY_ENTRY } from '../../../shared/dictation/settings'
import { useStore } from '../../store/appStore'
import { DictationPill, type PillWord } from '../DictationPill'
import { useFakeVoice } from './AppearanceTab'
import { useDictationSettings } from './dictationHooks'
import { useAtRest } from './previewRest'
import '../../styles/settingsWords.css'

const lineOf = (term: string, sounds: string): string => {
  const t = term.replace(/\s+/g, ' ').trim()
  const s = sounds.split(',').map((x) => x.replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).join(', ')
  return s ? `${t} | ${s}` : t
}

const SENTENCES: ReadonlyArray<readonly [string, string]> = [
  ['push it to', 'tonight'],
  ['open', 'for me'],
  ['ask about', 'tomorrow'],
  ['we moved to', 'today']
]
const STEP_MS = 130
const LOOP_MS = 4200

/** You talk, the misheard word turns orange, then it is written your way. Cycles through the user's own words. */
function Demo({ pairs }: { pairs: ReadonlyArray<readonly [string, string]> }) {
  const { d } = useDictationSettings()
  const reduceMotion = useStore((s) => s.settings.reduceMotion)
  const [ms, setMs] = useState(0)
  useFakeVoice()
  const rest = useAtRest()
  useEffect(() => {
    if (reduceMotion || rest) return
    const id = window.setInterval(() => setMs((t) => t + STEP_MS), STEP_MS)
    return () => window.clearInterval(id)
  }, [reduceMotion, rest])

  const now = reduceMotion ? 3000 : ms
  const n = Math.floor(now / LOOP_MS)
  const t = now % LOOP_MS
  const [heard, term] = pairs[n % pairs.length]
  const [before, after] = SENTENCES[n % SENTENCES.length]
  const phase = t < 1500 ? 0 : t < 2300 ? 1 : 2
  const all: PillWord[] = [
    ...before.split(' ').map((text) => ({ text, final: true })),
    { text: phase === 2 ? term : heard, final: true, tone: phase === 1 ? ('bad' as const) : phase === 2 ? ('good' as const) : undefined },
    ...after.split(' ').map((text) => ({ text, final: true }))
  ]
  const count = Math.min(all.length, Math.floor(t / 260) + 1)
  const words = all.slice(0, count).map((w, i) => ({ ...w, final: phase > 0 || i < count - 2 }))

  return (
    <section className="mw-demo" aria-hidden>
      <div className="mw-stage">
        <DictationPill words={words} layout={d.pillLayout} background={d.pillBackground} look={d} reduceMotion={reduceMotion} />
        <span className="mw-cap">
          {phase === 0 ? 'You talk' : phase === 1 ? (
            <>
              It heard <b>{heard}</b>, one of your words
            </>
          ) : (
            'Written your way'
          )}
        </span>
      </div>
    </section>
  )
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
  const heardPairs = entries.filter((e) => e.aliases.length).map((e) => [e.aliases[0], e.term] as const)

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
  const add = (e: FormEvent): void => {
    e.preventDefault()
    if (!term.trim() || full) return
    addLines([lineOf(term, sounds)])
    setTerm('')
    setSounds('')
  }
  const addPasted = (): void => {
    addLines(paste.split(/\r?\n/).map((l) => lineOf(l.split('|')[0], l.split('|').slice(1).join(','))).filter(Boolean))
    setPaste('')
    setPasting(false)
  }
  const typed = term.trim()
  const typedHeard = sounds.split(',')[0].trim()

  return (
    <div className="mw">
      <h2 className="mw-sr">My words</h2>
      <Demo pairs={heardPairs.length ? heardPairs : [['hover', 'hovr']]} />
      <div className="mw-top">
        <label className="mw-search">
          <Search size={13} />
          <input type="search" name="vocab-search" autoComplete="off" spellCheck={false} placeholder="Search words" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search words" />
        </label>
        <button className="mw-btn" onClick={() => setPasting((p) => !p)} aria-expanded={pasting}>
          Paste a list
        </button>
      </div>

      {pasting ? (
        <section className="mw-box mw-paste">
          <p>
            One per line. To add what it hears, put it after a bar: <b>hovr | hover</b>
          </p>
          <textarea name="vocab-paste" autoComplete="off" spellCheck={false} placeholder="Kubernetes | cooper nettys" value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="Words to add" autoFocus />
          <div>
            <button className="mw-btn" onClick={() => setPasting(false)}>
              Cancel
            </button>
            <button className="mw-btn" onClick={addPasted} disabled={!paste.trim()}>
              Add all
            </button>
          </div>
        </section>
      ) : (
        <section className="mw-box">
          <div className="mw-grid mw-head" aria-hidden>
            <span>
              When it hears <i>optional</i>
            </span>
            <span />
            <span>It writes</span>
          </div>
          <form className="mw-grid mw-add" onSubmit={add}>
            <input name="sounds-like" autoComplete="off" spellCheck={false} placeholder="hover" value={sounds} maxLength={90} onChange={(e) => setSounds(e.target.value)} aria-label="When it hears (optional)" />
            <span className="mw-arrow">→</span>
            <input className="mw-word" name="term" autoComplete="off" spellCheck={false} placeholder="hovr" value={term} maxLength={60} onChange={(e) => setTerm(e.target.value)} aria-label="It writes" />
            <button className="mw-go" disabled={!typed || full}>
              Add
            </button>
          </form>
          <ul className="mw-rows">
            {shown.map((e) => (
              <li key={e.i} className="mw-grid">
                <span className="mw-heard">{e.aliases.length ? e.aliases.map((a) => <span key={a}>{a}</span>) : <em>anything close</em>}</span>
                <span className="mw-arrow">→</span>
                <b title={e.term}>{e.term}</b>
                <button className="mw-del" aria-label={`Remove ${e.term}`} onClick={() => set({ vocabulary: d.vocabulary.filter((_, i) => i !== e.i) })}>
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="mw-none">{d.vocabulary.length === 0 ? 'No words yet. Start with your name, or one it keeps getting wrong.' : 'No words match.'}</li>}
          </ul>
        </section>
      )}

      {!pasting && (
        <p className="mw-foot">
          {full ? (
            `The list is full (${MAX_VOCABULARY} words). Remove one to add another.`
          ) : !typed ? (
            'Type the right spelling on the right. What it hears is optional.'
          ) : typedHeard ? (
            <>
              When it hears <b>{typedHeard}</b>, it writes <b>{typed}</b>. Press Enter to add.
            </>
          ) : (
            <>
              Words that sound close are written as <b>{typed}</b>. Press Enter to add.
            </>
          )}
        </p>
      )}
    </div>
  )
}
