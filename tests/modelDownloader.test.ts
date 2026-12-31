import { createHash, randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import {
  DownloadError,
  downloadModelFile,
  partialPath,
  receiptPath,
  type DownloadSpec,
  type Progress
} from '../electron/main/models/downloader'

const body = randomBytes(400_000)
const sha = createHash('sha256').update(body).digest('hex')

type Mode = 'normal' | 'no-range' | 'drop-once' | 'stall' | 'wrong-bytes' | 'not-found'
let mode: Mode = 'normal'
let hits = 0
let rangesSeen: Array<string | undefined> = []
let server: Server
let base = ''

function handler(req: IncomingMessage, res: ServerResponse): void {
  hits++
  rangesSeen.push(req.headers.range)
  if (mode === 'not-found') {
    res.statusCode = 404
    return void res.end()
  }
  const data = mode === 'wrong-bytes' ? randomBytes(body.length) : body
  let start = 0
  const m = /bytes=(\d+)-/.exec(req.headers.range ?? '')
  if (m && mode !== 'no-range') start = Number(m[1])
  if (start > 0) {
    res.statusCode = 206
    res.setHeader('Content-Range', `bytes ${start}-${data.length - 1}/${data.length}`)
  }
  res.setHeader('Content-Length', String(data.length - start))
  const chunk = data.subarray(start)
  if (mode === 'drop-once' && hits === 1) {
    res.write(chunk.subarray(0, 150_000))
    setTimeout(() => res.destroy(), 20)
    return
  }
  if (mode === 'stall') {
    res.write(chunk.subarray(0, 100_000)) // then say nothing
    return
  }
  res.end(chunk)
}

beforeAll(async () => {
  server = createServer(handler)
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/model.gguf`
})
afterAll(() => {
  server.closeAllConnections()
  server.close()
})

const dirs: string[] = []
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), 'hovr-dl-'))
  dirs.push(d)
  return d
}
afterEach(() => {
  mode = 'normal'
  hits = 0
  rangesSeen = []
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

const spec = (o: Partial<DownloadSpec> = {}): DownloadSpec => ({
  url: base,
  filename: 'm.gguf',
  size: body.length,
  sha256: sha,
  revision: 'abc123',
  ...o
})
const fast = { stallTimeoutMs: 400, connectTimeoutMs: 2000, retryDelayMs: 5, spareBytes: 0 }

describe('downloadModelFile', () => {
  it('downloads, verifies, renames and writes a receipt', async () => {
    const dir = tmp()
    const seen: Progress[] = []
    const path = await downloadModelFile(spec(), { dir, ...fast, onProgress: (p) => seen.push(p) })
    expect(readFileSync(path).equals(body)).toBe(true)
    expect(existsSync(partialPath(dir, 'm.gguf'))).toBe(false)
    const receipt = JSON.parse(readFileSync(receiptPath(dir, 'm.gguf'), 'utf8'))
    expect(receipt).toMatchObject({ sha256: sha, size: body.length, revision: 'abc123' })
    expect(seen.at(-1)?.received).toBe(body.length)
    expect(seen.at(-1)?.total).toBe(body.length)
  })

  it('does not hit the network when the file is already complete and receipted', async () => {
    const dir = tmp()
    await downloadModelFile(spec(), { dir, ...fast })
    hits = 0
    await downloadModelFile(spec(), { dir, ...fast })
    expect(hits).toBe(0)
  })

  it('re-verifies a complete file that has no receipt, and deletes it if damaged', async () => {
    const dir = tmp()
    writeFileSync(join(dir, 'm.gguf'), randomBytes(body.length)) // right size, wrong content
    await downloadModelFile(spec(), { dir, ...fast })
    expect(readFileSync(join(dir, 'm.gguf')).equals(body)).toBe(true)
  })

  it('resumes a partial file with a Range request', async () => {
    const dir = tmp()
    writeFileSync(partialPath(dir, 'm.gguf'), body.subarray(0, 120_000))
    const seen: Progress[] = []
    await downloadModelFile(spec(), { dir, ...fast, onProgress: (p) => seen.push(p) })
    expect(rangesSeen[0]).toBe('bytes=120000-')
    expect(readFileSync(join(dir, 'm.gguf')).equals(body)).toBe(true)
    expect(seen[0].resumedFrom).toBe(120_000)
  })

  it('restarts from zero when the server ignores the Range header', async () => {
    mode = 'no-range'
    const dir = tmp()
    writeFileSync(partialPath(dir, 'm.gguf'), body.subarray(0, 50_000))
    await downloadModelFile(spec(), { dir, ...fast })
    expect(readFileSync(join(dir, 'm.gguf')).equals(body)).toBe(true)
  })

  it('retries after a dropped connection and resumes from what arrived', async () => {
    mode = 'drop-once'
    const dir = tmp()
    await downloadModelFile(spec(), { dir, ...fast })
    expect(readFileSync(join(dir, 'm.gguf')).equals(body)).toBe(true)
    expect(hits).toBe(2)
    expect(rangesSeen[1]).toMatch(/^bytes=\d+-$/)
  })

  it('fails as stalled when the server stops sending, keeping the partial for later', async () => {
    mode = 'stall'
    const dir = tmp()
    await expect(downloadModelFile(spec(), { dir, ...fast, attempts: 2 })).rejects.toMatchObject({ kind: 'stalled' })
    expect(statSync(partialPath(dir, 'm.gguf')).size).toBeGreaterThan(0)
  })

  it('rejects wrong content and deletes the partial (never resumed, never loaded)', async () => {
    mode = 'wrong-bytes'
    const dir = tmp()
    await expect(downloadModelFile(spec(), { dir, ...fast })).rejects.toMatchObject({ kind: 'checksum' })
    expect(existsSync(partialPath(dir, 'm.gguf'))).toBe(false)
    expect(existsSync(join(dir, 'm.gguf'))).toBe(false)
    expect(existsSync(receiptPath(dir, 'm.gguf'))).toBe(false)
  })

  it('reports the wrong size', async () => {
    const dir = tmp()
    await expect(downloadModelFile(spec({ size: body.length + 10 }), { dir, ...fast, attempts: 1 })).rejects.toBeInstanceOf(DownloadError)
  })

  it('does not retry a 404', async () => {
    mode = 'not-found'
    const dir = tmp()
    await expect(downloadModelFile(spec(), { dir, ...fast })).rejects.toMatchObject({ kind: 'http' })
    expect(hits).toBe(1)
  })

  it('cancel stops the download and keeps the partial', async () => {
    mode = 'stall'
    const dir = tmp()
    const ac = new AbortController()
    const p = downloadModelFile(spec(), { dir, ...fast, stallTimeoutMs: 5000, signal: ac.signal })
    setTimeout(() => ac.abort(), 150)
    await expect(p).rejects.toMatchObject({ kind: 'cancelled' })
    expect(existsSync(partialPath(dir, 'm.gguf'))).toBe(true)
  })

  it('refuses to start without enough disk space', async () => {
    const dir = tmp()
    await expect(downloadModelFile(spec(), { dir, ...fast, spareBytes: Number.MAX_SAFE_INTEGER / 2 })).rejects.toMatchObject({
      kind: 'disk-space'
    })
    expect(hits).toBe(0)
  })

  it('fails with a write error (no hang, no retry) when the partial file cannot be written', async () => {
    const dir = tmp()
    mkdirSync(partialPath(dir, 'm.gguf')) // a directory where the file should be: the write stream errors
    await expect(downloadModelFile(spec(), { dir, ...fast })).rejects.toMatchObject({ kind: 'write' })
    expect(hits).toBe(1)
  })
})
