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
 * text box in Settings is focused it must, or nothing can be typed: ask the main process to make it focusable
 * for exactly that long.
 */
export function useTextInputFocus(): void {
  useEffect(() => {
    const on = (e: FocusEvent): void => {
      if (isTextField(e.target)) void edge.setTextInput(true)
    }
    const off = (e: FocusEvent): void => {
      if (isTextField(e.target)) void edge.setTextInput(false)
    }
    document.addEventListener('focusin', on)
    document.addEventListener('focusout', off)
    return () => {
      document.removeEventListener('focusin', on)
      document.removeEventListener('focusout', off)
    }
  }, [])
}
