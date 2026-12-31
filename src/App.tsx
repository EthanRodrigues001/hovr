/**
 * App: root component.
 *
 * Hydrates settings + usage from the main process, subscribes to the pushed
 * updates, drives the hover behaviour, and renders the notch.
 */
import { useEffect } from 'react'
import { MotionConfig } from 'motion/react'
import { Notch } from './components/Notch'
import { useA11y } from './hooks/useA11y'
import { useReduceMotion } from './hooks/useReduceMotion'
import { useDictationCapture } from './hooks/useDictationCapture'
import { useDictationUi } from './hooks/useDictationUi'
import { useNotchHover } from './hooks/useNotchHover'
import { useTextInputFocus } from './hooks/useTextInputFocus'
import { edge } from './lib/edge'
import { applyReduceMotion } from './lib/theme'
import { useStore } from './store/appStore'
import './styles/a11y.css'

export default function App() {
  const reduceMotion = useReduceMotion()

  useNotchHover()
  useDictationCapture()
  useDictationUi()
  useTextInputFocus()
  useA11y()

  useEffect(() => {
    const { hydrate, setSettings, setUsageState, pushToast, setUpdateStatus } =
      useStore.getState()
    void hydrate()
    const offs = [
      edge.onSettings(setSettings),
      edge.onUsage(setUsageState),
      edge.onLimitBack((back) => useStore.setState({ back })),
      edge.onAgentPop((agent) => useStore.setState({ agent })),
      edge.onToast(pushToast),
      edge.onUpdateStatus(setUpdateStatus)
    ]
    return () => offs.forEach((off) => off())
  }, [])

  useEffect(() => applyReduceMotion(reduceMotion), [reduceMotion])

  return (
    <MotionConfig reducedMotion="user">
      <Notch />
    </MotionConfig>
  )
}
