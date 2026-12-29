import { useEffect, useState } from 'react'
import { useStore } from '../store/appStore'

const QUERY = '(prefers-reduced-motion: reduce)'

/** True when either the in-app "Reduce motion" setting or the OS setting asks for less motion. */
export function useReduceMotion(): boolean {
  const app = useStore((s) => s.settings.reduceMotion)
  const [os, setOs] = useState(() => typeof window !== 'undefined' && window.matchMedia(QUERY).matches) // the website renders this on its server
  useEffect(() => {
    const mq = window.matchMedia(QUERY)
    const on = (): void => setOs(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return app || os
}
