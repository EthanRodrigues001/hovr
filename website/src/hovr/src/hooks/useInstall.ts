import { useState } from 'react'
import type { ProviderId } from '../../shared/usage'
import { edge } from '../lib/edge'

/** Runs the vendor installer for a tool: which ones are running, and why the last try failed. */
export function useInstall() {
  const [busy, setBusy] = useState<ReadonlySet<ProviderId>>(new Set())
  const [failed, setFailed] = useState<Partial<Record<ProviderId, string>>>({})

  const install = async (id: ProviderId): Promise<void> => {
    setBusy((s) => new Set(s).add(id))
    setFailed((f) => ({ ...f, [id]: undefined }))
    const res = await edge.installProvider(id).catch(() => ({ ok: false, message: 'The installer did not start.' }))
    if (!res.ok) setFailed((f) => ({ ...f, [id]: res.message }))
    setBusy((s) => new Set([...s].filter((x) => x !== id)))
  }
  return { busy, failed, install }
}
