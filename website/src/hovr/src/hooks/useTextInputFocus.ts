import { useEffect } from 'react'
import { edge } from '../lib/edge'

const isTextField = (el: EventTarget | null): boolean => {
  if (!(el instanceof HTMLElement)) return false
  if (el instanceof HTMLTextAreaElement) return true
  if (el instanceof HTMLInputElement) return !['checkbox', 'radio', 'button', 'range', 'color', 'submit'].includes(el.type)
  return el.isContentEditable
}

/**
 * The notch window never takes the keyboard (so it cannot steal focus from the app you are working in). While a
 * text box in Settings is in use it must, or nothing can be typed: ask the main process to make it focusable for
 * exactly that long.
 *
 * A click is used rather than "focusin": in a window that cannot take focus the page never reports focus events,
 * so waiting for them would wait forever.
 */
export function useTextInputFocus(): void {
  useEffect(() => {
    let active = false
    const set = (next: boolean): void => {
      if (next === active) return
      active = next
      void edge.setTextInput(next)
    }
    const down = (e: PointerEvent): void => set(isTextField(e.target))
    const focusIn = (e: FocusEvent): void => {
      if (isTextField(e.target)) set(true)
    }
    const blur = (): void => set(false)
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('focusin', focusIn)
    window.addEventListener('blur', blur)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('focusin', focusIn)
      window.removeEventListener('blur', blur)
    }
  }, [])
}
