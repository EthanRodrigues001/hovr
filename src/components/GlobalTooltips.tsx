import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const DELAY = 380

/**
 * One tooltip for the whole app. Any element with a `title` (or `data-tip`) gets a styled bubble that is
 * portalled to <body> and clamped to the window, so scrollers, fades and panel edges can never cut it off.
 * The native `title` is moved to `data-tip` (and mirrored to aria-label) so the browser's own plain tooltip
 * does not show twice.
 */
export function GlobalTooltips() {
  const box = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<{ text: string; cx: number; top: number; bottom: number } | null>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  useEffect(() => {
    let timer = 0
    let current: Element | null = null
    const hide = () => {
      window.clearTimeout(timer)
      current = null
      setTip(null)
      setPos(null)
    }
    const over = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('[title], [data-tip]') ?? null
      if (el === current) return
      hide()
      if (!el) return
      const title = el.getAttribute('title')
      if (title !== null) {
        // a fresh title means React re-rendered new text: it replaces the old tip (and our mirrored aria-label)
        const mirrored = !el.hasAttribute('aria-label') || el.getAttribute('aria-label') === el.getAttribute('data-tip')
        if (title) el.setAttribute('data-tip', title)
        if (title && mirrored && !el.textContent?.trim()) el.setAttribute('aria-label', title)
        el.removeAttribute('title')
      }
      const text = el.getAttribute('data-tip')
      if (!text) return
      current = el
      timer = window.setTimeout(() => {
        if (!el.isConnected) return
        const r = el.getBoundingClientRect()
        setTip({ text, cx: r.left + r.width / 2, top: r.top, bottom: r.bottom })
      }, DELAY)
    }
    const out = (e: MouseEvent) => {
      if (current && !current.contains(e.relatedTarget as Node | null)) hide()
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && hide()
    document.addEventListener('mouseover', over)
    document.addEventListener('mouseout', out)
    document.addEventListener('mousedown', hide, true)
    document.addEventListener('keydown', key)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('blur', hide)
    return () => {
      hide()
      document.removeEventListener('mouseover', over)
      document.removeEventListener('mouseout', out)
      document.removeEventListener('mousedown', hide, true)
      document.removeEventListener('keydown', key)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('blur', hide)
    }
  }, [])

  useLayoutEffect(() => {
    if (!tip || !box.current) return
    const w = box.current.offsetWidth
    const h = box.current.offsetHeight
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, tip.cx - w / 2))
    const above = tip.top - h - 8
    setPos({ left, top: above >= 8 ? above : Math.min(tip.bottom + 8, window.innerHeight - h - 8) })
  }, [tip])

  if (!tip) return null
  return createPortal(
    <div
      ref={box}
      className="g-tip"
      role="tooltip"
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
    >
      {tip.text}
    </div>,
    document.body
  )
}
