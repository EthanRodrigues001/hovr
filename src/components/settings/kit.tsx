/** Building blocks for the dense settings pages (Providers, General, Dictation). Styles live in settingsKit.css under .k-page. */
import type { ReactNode } from 'react'

export function Page({ title, count, sub, right, children }: { title: string; count?: number | string; sub?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="k-page">
      <div className="k-head">
        <h2>{title}</h2>
        {count !== undefined && <span className="k-pill">{count}</span>}
        {right && <div className="k-head-r">{right}</div>}
      </div>
      {sub && <p className="k-sub">{sub}</p>}
      {children}
    </div>
  )
}

export function Sec({ children }: { children: ReactNode }) {
  return <div className="k-sec">{children}</div>
}

export function Card({ children, pad, className = '' }: { children: ReactNode; pad?: boolean; className?: string }) {
  return <div className={`k-card ${pad ? 'k-pad' : ''} ${className}`}>{children}</div>
}

export function KRow({ title, hint, stack, children }: { title: string; hint?: ReactNode; stack?: boolean; children?: ReactNode }) {
  return (
    <div className={`k-row ${stack ? 'stack' : ''}`}>
      <div className="k-t">
        <b>{title}</b>
        {hint && <small>{hint}</small>}
      </div>
      {children && <div className="k-ctl">{children}</div>}
    </div>
  )
}

/** A shortcut such as "Control+Shift+Space" drawn as key caps. */
export function Keys({ combo }: { combo: string }) {
  return (
    <span className="k-keys">
      {combo.split('+').map((k) => (
        <kbd key={k}>{k === 'Control' ? 'Ctrl' : k}</kbd>
      ))}
    </span>
  )
}
