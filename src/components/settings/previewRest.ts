/** Settings previews hold still once Settings has been left alone, because every frame of them costs a full redraw. */
import { createContext, useContext } from 'react'

export const REST_AFTER_MS = 8000

/** Reports rest after a quiet spell; poke() ends it at once. */
export function restTimer(onRest: (rest: boolean) => void): { poke: () => void; stop: () => void } {
  let id: ReturnType<typeof setTimeout> | undefined
  const stop = (): void => clearTimeout(id)
  const poke = (): void => {
    stop()
    onRest(false)
    id = setTimeout(() => onRest(true), REST_AFTER_MS)
  }
  poke()
  return { poke, stop }
}

/** Only the settings sheet provides this, so the live notch and pill never rest. */
export const PreviewRest = createContext(false)
export const useAtRest = (): boolean => useContext(PreviewRest)
