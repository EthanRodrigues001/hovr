/**
 * Keyboard + focus behaviour for the open notch, kept out of the components:
 * - Escape closes the innermost thing (settings page -> settings home -> usage -> collapsed)
 * - arrow keys / Home / End move inside any role=radiogroup
 * - focus moves to the panel on open and goes back to where it was on close
 * Nothing here touches the hover / click-through logic; it only calls existing store actions.
 */
import { useEffect } from 'react'
import { nextRadioIndex } from '../lib/radioNav'
import { useStore } from '../store/appStore'
import { closeNotch } from './useNotchHover'

const panel = (): HTMLElement | null => document.querySelector<HTMLElement>('.notch.is-open')

function onKeyDown(e: KeyboardEvent): void {
  const t = e.target as HTMLElement | null
  const radio = t?.closest?.<HTMLElement>('[role=radio]')
  const group = radio?.closest<HTMLElement>('[role=radiogroup]')
  if (radio && group && !e.altKey && !e.ctrlKey && !e.metaKey) {
    const all = [...group.querySelectorAll<HTMLElement>('[role=radio]')]
    const dis = (i: number): boolean => all[i].hasAttribute('disabled') || all[i].getAttribute('aria-disabled') === 'true'
    const i = nextRadioIndex(all.indexOf(radio), e.key, all.length, dis)
    if (i !== null) {
      e.preventDefault()
      all[i].focus()
      all[i].click()
    }
    return
  }
  if (e.key !== 'Escape' || e.defaultPrevented) return
  // a dropdown / text box handles its own Escape first
  if (document.querySelector('.sel-list') || (t instanceof HTMLInputElement && t.type !== 'checkbox' && t.type !== 'radio') || t instanceof HTMLTextAreaElement) return
  const s = useStore.getState()
  if (!s.open) return
  if (s.view === 'settings' && s.settingsTab !== 'home') s.setSettingsTab('home')
  else if (s.view !== 'usage') s.showUsage()
  else closeNotch()
}

export function useA11y(): void {
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    let opener: HTMLElement | null = null
    const sync = (): void => {
      const { open } = useStore.getState()
      const el = panel()
      if (open && el) {
        if (!el.contains(document.activeElement)) {
          if (!opener && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) opener = document.activeElement
          el.focus({ preventScroll: true })
        }
      } else if (!open && opener) {
        if (opener.isConnected) opener.focus({ preventScroll: true })
        opener = null
      }
    }
    // after React has committed the new view (the old focused element is gone by then)
    const off = useStore.subscribe((s, p) => {
      if (s.open !== p.open || s.view !== p.view || s.settingsTab !== p.settingsTab) requestAnimationFrame(sync)
    })
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      off()
    }
  }, [])
}
