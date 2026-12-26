/** A hand-drawn arrow with a note: one wobbly stroke that draws itself, then the words. Points where `d` ends. */
export function Doodle({ d, head, note, className = '', noteClass = '', delay = 0 }: { d: string; head: string; note: string; className?: string; noteClass?: string; delay?: number }) {
  return (
    <div className={`pointer-events-none absolute ${className}`} aria-hidden>
      <svg viewBox="0 0 140 90" fill="none" stroke="#9bd8ff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="h-full w-full overflow-visible">
        <path d={d} pathLength={1} className="doodle-line" style={{ animationDelay: `${delay}s` }} />
        <path d={head} pathLength={1} className="doodle-line" style={{ animationDelay: `${delay + 0.7}s` }} />
      </svg>
      <span className={`doodle-note absolute whitespace-nowrap ${noteClass}`} style={{ animationDelay: `${delay + 0.2}s`, fontFamily: 'var(--font-hand), cursive' }}>
        {note.split('\n').map((l, i) => (
          <span key={i} className="block">{l}</span>
        ))}
      </span>
    </div>
  )
}
