import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ProviderId } from '../../shared/usage'
import { ProviderLogo } from './ProviderLogo'

/** A checkbox dropdown: pick which providers the timeline shows. Closes on outside click or Escape. */
export function ProviderPicker({
  items,
  hidden,
  onToggle,
  allLabel = 'All providers'
}: {
  items: Array<{ id: ProviderId; name: string }>
  hidden: ReadonlySet<ProviderId>
  onToggle: (id: ProviderId) => void
  allLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => {
      const t = e.target as Node
      if (!ref.current?.contains(t) && !menu.current?.contains(t)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const close = () => setOpen(false)
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
      window.removeEventListener('resize', close)
    }
  }, [open])
  // Rendered in <body> so no scroller, fade mask or panel edge can clip it; placed under the button, flipped above when short of room.
  useLayoutEffect(() => {
    if (!open || !menu.current || !ref.current) return
    const b = ref.current.getBoundingClientRect()
    const w = menu.current.offsetWidth
    const h = menu.current.offsetHeight
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, b.right - w))
    const below = b.bottom + 6
    const top = below + h <= window.innerHeight - 8 ? below : Math.max(8, b.top - 6 - h)
    setPos({ left, top })
  }, [open])
  const shown = items.length - hidden.size
  return (
    <div className="dd" ref={ref}>
      <button type="button" className="dd-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="dd-stack">
          {items
            .filter((it) => !hidden.has(it.id))
            .slice(0, 4)
            .map((it) => (
              <span key={it.id}>
                <ProviderLogo id={it.id} size={14} />
              </span>
            ))}
        </span>
        {shown === items.length ? allLabel : `${shown} of ${items.length}`}
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open &&
        createPortal(
        <div
          className="dd-menu"
          role="menu"
          ref={menu}
          style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
        >
          <div className="dd-label">Show providers</div>
          {items.map((it) => {
            const on = !hidden.has(it.id)
            return (
              <button key={it.id} type="button" role="menuitemcheckbox" aria-checked={on} className="dd-item" onClick={() => onToggle(it.id)}>
                <span className={`dd-check${on ? ' on' : ''}`}>
                  {on && (
                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                      <path d="M2 5.2 4.1 7.2 8 2.8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <ProviderLogo id={it.id} size={16} />
                {it.name}
              </button>
            )
          })}
        </div>,
        document.body
      )}
    </div>
  )
}
