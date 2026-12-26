/**
 * Resumable, verified model download.
 *
 *   <dir>/<name>.gguf.partial  ->  (size + sha256 verified)  ->  atomic rename to <name>.gguf
 *   <dir>/<name>.gguf.receipt.json written last: it is what marks a file as complete and trusted.
 *
 * - Resumes with an HTTP Range request when a partial exists and the server honours it.
 * - 15 s to connect, 60 s with no bytes = stalled (keeps the partial, retries, then fails).
 * - A wrong size or checksum deletes the partial: it must never be resumed or loaded.
 * - `fetchFn` is injected: the app passes Electron's net.fetch (proxy and cert aware).
 */
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat, statfs, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export type FetchFn = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<Response>

export interface DownloadSpec {
  url: string
  /** Final file name inside `dir`, e.g. "model-Q8_0.gguf". */
  filename: string
  size: number
  sha256: string
  /** Pinned revision, stored in the receipt. */
  revision?: string
}

export interface Progress {
  received: number
  total: number
  /** Bytes per second over a trailing 5 s window, null until measurable. */
  rate: number | null
  /** Bytes that were already on disk when this attempt started. */
  resumedFrom: number
}

export interface DownloadOptions {
  dir: string
  fetchFn?: FetchFn
  signal?: AbortSignal
  onProgress?: (p: Progress) => void
  connectTimeoutMs?: number
  stallTimeoutMs?: number
  attempts?: number
  retryDelayMs?: number
  /** Extra free space to require on top of the file (bytes). */
  spareBytes?: number
}

export class DownloadError extends Error {
  constructor(
    public readonly kind: 'cancelled' | 'disk-space' | 'http' | 'network' | 'stalled' | 'size' | 'checksum' | 'write',
    message: string
  ) {
    super(message)
    this.name = 'DownloadError'
  }
}

export interface Receipt {
  filename: string
  size: number
  sha256: string
  revision?: string
  verifiedAt: string
}

export const partialPath = (dir: string, filename: string): string => join(dir, `${filename}.partial`)
export const receiptPath = (dir: string, filename: string): string => join(dir, `${filename}.receipt.json`)

export async function sha256File(path: string): Promise<string> {
  const h = createHash('sha256')
  for await (const chunk of createReadStream(path)) h.update(chunk as Buffer)
  return h.digest('hex')
}

async function sizeOf(path: string): Promise<number> {
  try {
    return (await stat(path)).size
  } catch {
    return 0
  }
}

/** Free bytes on the volume holding `dir` (null when it cannot be read). */
export async function freeBytes(dir: string): Promise<number | null> {
  try {
    const s = await statfs(dir)
    return Number(s.bavail) * Number(s.bsize)
  } catch {
    return null
  }
}

class RateMeter {
  private samples: Array<[number, number]> = []
  constructor(private readonly startBytes: number) {}
  sample(bytes: number, now: number): number | null {
    if (this.samples.length === 0 && bytes <= this.startBytes) return null
    this.samples.push([now, bytes])
    while (this.samples.length > 2 && now - this.samples[1][0] >= 5000) this.samples.shift()
    const [t0, b0] = this.samples[0]
    const span = now - t0
    if (span < 1000) return null
    return ((bytes - b0) / span) * 1000
  }
}

/** One attempt: connect, stream to the partial file. Throws DownloadError. */
async function attempt(spec: DownloadSpec, o: Required<Pick<DownloadOptions, 'dir' | 'connectTimeoutMs' | 'stallTimeoutMs'>> & DownloadOptions): Promise<void> {
  const fetchFn = o.fetchFn ?? (globalThis.fetch as unknown as FetchFn)
  const part = partialPath(o.dir, spec.filename)
  let have = await sizeOf(part)
  if (have > spec.size) {
    await rm(part, { force: true })
    have = 0
  }
  if (have === spec.size) return // fully downloaded earlier; verification follows

  const ac = new AbortController()
  let stalled = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const arm = (ms: number): void => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      stalled = true
      ac.abort()
    }, ms)
  }
  const onAbort = (): void => ac.abort()
  o.signal?.addEventListener('abort', onAbort, { once: true })

  try {
    arm(o.connectTimeoutMs)
    let res: Response
    try {
      res = await fetchFn(spec.url, { headers: have > 0 ? { Range: `bytes=${have}-` } : {}, signal: ac.signal })
    } catch (e) {
      if (o.signal?.aborted) throw new DownloadError('cancelled', 'Download cancelled')
      if (stalled) throw new DownloadError('stalled', 'Could not connect (timed out)')
      throw new DownloadError('network', `Network error: ${(e as Error).message}`)
    }
    if (res.status === 416) {
      await rm(part, { force: true })
      throw new DownloadError('network', 'Server rejected the resume range; restarting')
    }
    if (!res.ok || !res.body) throw new DownloadError('http', `Server answered ${res.status}`)
    // 200 to a Range request means the server ignored it: start over from zero.
    if (have > 0 && res.status !== 206) {
      await rm(part, { force: true })
      have = 0
    }

    const out = createWriteStream(part, { flags: have > 0 ? 'a' : 'w' })
    // Disk full / antivirus lock: without a listener this is an uncaught exception, and a parked 'drain' wait never ends.
    let writeErr: Error | null = null
    out.on('error', (e) => {
      writeErr = e
      ac.abort()
    })
    const meter = new RateMeter(have)
    let received = have
    let lastEmit = 0
    const reader = res.body.getReader()
    try {
      for (;;) {
        arm(o.stallTimeoutMs)
        const { done, value } = await reader.read()
        if (done) break
        if (writeErr) throw writeErr
        if (!out.write(value)) await new Promise<void>((r) => { out.once('drain', () => r()); out.once('error', () => r()) })
        if (writeErr) throw writeErr
        received += value.byteLength
        const now = Date.now()
        if (now - lastEmit >= 100) {
          lastEmit = now
          o.onProgress?.({ received, total: spec.size, rate: meter.sample(received, now), resumedFrom: have })
        }
      }
    } catch (e) {
      if (writeErr) throw new DownloadError('write', `Could not write the model: ${(writeErr as Error).message}`)
      if (o.signal?.aborted) throw new DownloadError('cancelled', 'Download cancelled')
      if (stalled) throw new DownloadError('stalled', 'Download stalled (no data for a while)')
      throw new DownloadError('network', `Network error: ${(e as Error).message}`)
    } finally {
      if (out.destroyed) await rm(part, { force: true }).catch(() => undefined) // broken partial: do not resume from it
      else await new Promise<void>((r) => out.end(() => r()))
    }
    o.onProgress?.({ received, total: spec.size, rate: meter.sample(received, Date.now()), resumedFrom: have })
  } finally {
    if (timer) clearTimeout(timer)
    o.signal?.removeEventListener('abort', onAbort)
  }
}

/**
 * Download and verify one file into `opts.dir`. Resolves with the final path.
 * An existing complete, receipted file is returned without touching the network.
 */
export async function downloadModelFile(spec: DownloadSpec, opts: DownloadOptions): Promise<string> {
  const o = {
    connectTimeoutMs: 15_000,
    stallTimeoutMs: 60_000,
    attempts: 3,
    retryDelayMs: 1_000,
    spareBytes: 256 * 1024 * 1024,
    ...opts
  }
  await mkdir(o.dir, { recursive: true })
  const finalPath = join(o.dir, spec.filename)
  const part = partialPath(o.dir, spec.filename)

  if ((await sizeOf(finalPath)) === spec.size) {
    // Trust only with a matching receipt; otherwise fall through and re-verify below.
    const done = await verifyAndFinish(spec, o.dir, finalPath, true)
    if (done) return finalPath
  }

  const needed = Math.max(0, spec.size - (await sizeOf(part))) + o.spareBytes
  const free = await freeBytes(o.dir)
  if (free !== null && free < needed) {
    throw new DownloadError('disk-space', `Not enough disk space: need ${Math.ceil(needed / 1e6)} MB, ${Math.floor(free / 1e6)} MB free`)
  }

  let lastErr: DownloadError | null = null
  for (let i = 1; i <= o.attempts; i++) {
    if (o.signal?.aborted) throw new DownloadError('cancelled', 'Download cancelled')
    try {
      await attempt(spec, o)
      lastErr = null
      break
    } catch (e) {
      if (!(e instanceof DownloadError)) throw e
      if (e.kind === 'cancelled' || e.kind === 'http' || e.kind === 'write') throw e
      lastErr = e
      if (i < o.attempts) await new Promise((r) => setTimeout(r, o.retryDelayMs * i))
    }
  }
  if (lastErr) throw lastErr

  const size = await sizeOf(part)
  if (size !== spec.size) {
    await rm(part, { force: true })
    throw new DownloadError('size', `Downloaded ${size} bytes, expected ${spec.size}`)
  }
  const hash = await sha256File(part)
  if (hash !== spec.sha256) {
    await rm(part, { force: true })
    throw new DownloadError('checksum', 'The downloaded file is damaged (checksum mismatch). Please try again.')
  }
  try {
    await rename(part, finalPath)
    await writeReceipt(o.dir, spec)
  } catch (e) {
    throw new DownloadError('write', `Could not save the model: ${(e as Error).message}`)
  }
  return finalPath
}

async function writeReceipt(dir: string, spec: DownloadSpec): Promise<void> {
  const r: Receipt = {
    filename: spec.filename,
    size: spec.size,
    sha256: spec.sha256,
    revision: spec.revision,
    verifiedAt: new Date().toISOString()
  }
  await writeFile(receiptPath(dir, spec.filename), JSON.stringify(r, null, 2))
}

/** A file with the right size but no matching receipt gets hashed once, then receipted. */
async function verifyAndFinish(spec: DownloadSpec, dir: string, finalPath: string, allowReceipt: boolean): Promise<boolean> {
  if (allowReceipt) {
    try {
      const { readFile } = await import('node:fs/promises')
      const r = JSON.parse(await readFile(receiptPath(dir, spec.filename), 'utf8')) as Receipt
      if (r.sha256 === spec.sha256 && r.size === spec.size) return true
    } catch {
      /* no receipt: verify below */
    }
  }
  if ((await sha256File(finalPath)) === spec.sha256) {
    await writeReceipt(dir, spec)
    return true
  }
  await rm(finalPath, { force: true })
  return false
}
