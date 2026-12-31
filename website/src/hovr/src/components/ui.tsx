/**
 * Small form primitives used by the settings sheet: an on/off switch and a
 * segmented control. Arrow keys in a radiogroup are handled once, in hooks/useA11y.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function Switch({
  checked,
  onChange,
  label
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-knob" />
    </button>
  )
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange
}: {
  value: T
  options: ReadonlyArray<{ value: T; label: ReactNode }>
  onChange: (next: T) => void
}) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value || !options.some((x) => x.value === value) && o === options[0] ? 0 : -1}
          className={`seg ${o.value === value ? 'on' : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Row({
  title,
  hint,
  stack,
  children
}: {
  title: string
  hint?: string
  /** Control goes under the text (wide controls such as option cards). */
  stack?: boolean
  children: ReactNode
}) {
  return (
    <div className={`srow ${stack ? "stack" : ""}`}>
      <div className="srow-text">
        <div className="srow-title">{title}</div>
        {hint && <div className="srow-hint">{hint}</div>}
      </div>
      <div className="srow-ctl">{children}</div>
    </div>
  )
}

/** A dropdown that matches the rest of the sheet (the native one opens a white system list). Closes on outside click or Escape. */
export function Select<T extends string>({
  value,
  options,
  onChange,
  placeholder = 'Choose',
  className = ''
}: {
  value: T
  options: ReadonlyArray<{ value: T; label: string }>
  onChange: (next: T) => void
  placeholder?: string
  /** Added to the button's wrapper and the portalled list, to restyle one dropdown. */
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number; minWidth: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent): void => {
      const t = e.target as Node
      if (!ref.current?.contains(t) && !list.current?.contains(t)) setOpen(false)
    }
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    const close = (): void => setOpen(false)
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
      window.removeEventListener('resize', close)
    }
  }, [open])
  // Portalled to <body> so scrollers and fade masks never clip it; under the button, flipped above when short of room.
  useLayoutEffect(() => {
    if (!open || !list.current || !ref.current) return
    const b = ref.current.getBoundingClientRect()
    const w = Math.max(list.current.offsetWidth, b.width)
    const h = list.current.offsetHeight
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, b.right - w))
    const below = b.bottom + 6
    // flip at the settings panel's edge, not the window's: outside the panel the menu cannot be clicked
    const floor = ref.current.closest('.sheet')?.getBoundingClientRect().bottom ?? window.innerHeight
    const top = below + h <= floor - 8 ? below : Math.max(8, b.top - 6 - h)
    setPos({ left, top, minWidth: b.width })
  }, [open])
  const current = options.find((o) => o.value === value)
  return (
    <div className={`sel ${className}`} ref={ref}>
      <button type="button" className="sel-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}>
        <span>{current?.label ?? placeholder}</span>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 4.5l3 3 3-3" />
        </svg>
      </button>
      {open &&
        createPortal(
        <div
          className={`sel-list ${className}`}
          role="listbox"
          ref={list}
          style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, minWidth: pos?.minWidth, visibility: pos ? 'visible' : 'hidden' }}
        >
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === value}
              className={`sel-opt ${o.value === value ? 'on' : ''}`}
              onClick={() => {
                onChange(o.value)
                setOpen(false)
              }}
            >
              {o.label}
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  )
}
