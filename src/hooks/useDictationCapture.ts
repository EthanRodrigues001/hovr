import { useEffect } from 'react'
import { Capture } from '../dictation/capture'
import { edge } from '../lib/edge'

/**
 * Connects the main process (which decides when to record) to the microphone in this window.
 * Mounted once. Does nothing until the main process asks for a capture.
 */
export function useDictationCapture(): void {
  useEffect(() => {
    const capture = new Capture({
      chunk: (session, pcm) => edge.sendDictationChunk(session, pcm),
      stopped: (session) => edge.dictationCaptureStopped(session),
      failed: (session, message) => edge.dictationCaptureFailed(session, message)
    })
    const offs = [
      edge.onCaptureStart(({ session, deviceId }) => void capture.start(session, deviceId)),
      edge.onCaptureStop(({ session }) => capture.stop(session))
    ]
    return () => {
      offs.forEach((off) => off())
      capture.dispose()
    }
  }, [])
}
