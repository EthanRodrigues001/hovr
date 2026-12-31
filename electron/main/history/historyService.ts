/**
 * Scans the local session logs of Claude Code, Codex and Antigravity and builds the History
 * report. Read-only: nothing is written except the small price-table cache.
 *
 * Per-file results are cached by (mtime, size), so after the first scan only
 * files that changed are re-read, and a log that only grew is parsed from where
 * the last scan stopped. Only files touched inside the window are opened.
 */
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, open, readFile, readdir, rename, rm, stat, writeFile, type FileHandle } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'
import type { HistoryProvider, HistoryReport } from '../../../shared/history'
import { PATHS } from '../../store/paths'
import { loadSettings } from '../../store/settings'
import { buildReport } from './aggregate'
import { readAntigravityDb } from './antigravityDb'
import { readCursorHistory } from './cursorEvents'
import { initialCodexState, parseClaudeLine, parseCodexLine, type CodexScanState, type UsageRecord } from './parse'
import { parseRateTable, type RateTable } from './pricing'

const PRICE_URL = 'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json'
const PRICE_TTL_MS = 24 * 3_600_000
const PRICE_RETRY_MS = 10 * 60_000
const DAY_MS = 86_400_000
const STAT_BATCH = 32
/** Smaller logs parse in milliseconds, so they are always read whole. */
const RESUME_MIN_BYTES = 1 << 20
/** Bytes hashed at the start of a log and before the resume point. */
const PROOF_BYTES = 256
export const MAX_HISTORY_DAYS = 90

/* ------------------------------ file discovery ------------------------------ */

function claudeRoots(env: NodeJS.ProcessEnv): string[] {
  return [join(env.CLAUDE_CONFIG_DIR?.trim() || join(homedir(), '.claude'), 'projects')]
}

function codexRoots(env: NodeJS.ProcessEnv): string[] {
  const home = env.CODEX_HOME?.trim() || join(homedir(), '.codex')
  return [join(home, 'sessions'), join(home, 'archived_sessions')]
}

/** Antigravity keeps one SQLite file per conversation, here and in T3 Code's copy of its ACP data. */
function antigravityRoots(): string[] {
  const home = homedir()
  return [join(home, '.gemini', 'antigravity', 'conversations'), join(home, '.gemini', 'antigravity-acp', 'conversations')]
}

async function antigravityDirs(): Promise<string[]> {
  const dirs = antigravityRoots()
  const t3 = join(homedir(), '.t3', 'userdata', 'providers', 'antigravity')
  try {
    for (const e of await readdir(t3)) dirs.push(join(t3, e, 'antigravity-acp', 'conversations'))
  } catch {
    /* T3 Code not installed */
  }
  return dirs
}

/** Every `.db` directly inside `dir` modified at or after `minMtime`. */
async function listDbs(dir: string, minMtime: number): Promise<{ path: string; mtimeMs: number; size: number }[]> {
  const out: { path: string; mtimeMs: number; size: number }[] = []
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return out
  }
  for (const name of names) {
    if (!name.endsWith('.db')) continue
    const path = join(dir, name)
    try {
      const s = await stat(path)
      if (s.isFile() && s.mtimeMs >= minMtime) out.push({ path, mtimeMs: s.mtimeMs, size: s.size })
    } catch {
      /* vanished */
    }
  }
  return out
}

/** Every `.jsonl` path under `dir`. */
async function jsonlPaths(dir: string, out: string[] = []): Promise<string[]> {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const entry of entries) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) await jsonlPaths(path, out)
    else if (entry.isFile() && entry.name.endsWith('.jsonl')) out.push(path)
  }
  return out
}

/** Every `.jsonl` under `dir` modified at or after `minMtime`. */
async function listJsonl(dir: string, minMtime: number): Promise<{ path: string; mtimeMs: number; size: number }[]> {
  const paths = await jsonlPaths(dir)
  const out: { path: string; mtimeMs: number; size: number }[] = []
  // Stat in batches: one at a time dominates a rescan, all at once floods the thread pool.
  for (let i = 0; i < paths.length; i += STAT_BATCH) {
    const batch = paths.slice(i, i + STAT_BATCH).map(async (path) => {
      try {
        const s = await stat(path)
        return s.mtimeMs >= minMtime ? { path, mtimeMs: s.mtimeMs, size: s.size } : null
      } catch {
        return null // vanished between readdir and stat
      }
    })
    for (const file of await Promise.all(batch)) if (file) out.push(file)
  }
  return out
}

/* ------------------------------ file scanning ------------------------------ */

interface CachedFile {
  mtimeMs: number
  size: number
  records: UsageRecord[]
  /** JSONL only; absent in older caches, which re-parse in full on the next change. */
  resume?: {
    /** dev:ino, so a replaced file is never resumed. */
    id: string
    /** Just past the last "\n" parsed. */
    offset: number
    /** How many of `records` came from before `offset`. */
    kept: number
    proof: string
    codex: CodexScanState
  }
}
const fileCache = new Map<string, CachedFile>()

/*
 * The per-file results are also kept on disk, so a fresh launch does not re-parse every log:
 * one `[version, path, entry]` line per changed log is appended, the last line for a path wins,
 * and the file is rewritten once most of it is dead.
 * Bump the version when a parser changes: resumed files keep their earlier records.
 */
const CACHE_VERSION = 1
/** Rewrite once the file passes 1.5 times the live text plus this: more dead text slows the load. */
const COMPACT_SLACK = 1 << 20
const cacheFile = () => join(PATHS.root(), 'history-cache.jsonl')
/** The single-document cache of earlier versions: read once, then removed. */
const oldCacheFile = () => join(PATHS.root(), 'history-cache.json')
/** Paths whose entry is not on disk yet. */
const dirty = new Set<string>()
/** Length of each path's latest line, and of the whole file, to tell how much of it is dead. */
const lineLengths = new Map<string, number>()
let fileLength = 0
let diskLoad: Promise<void> | undefined
let saveTimer: NodeJS.Timeout | undefined
/** Saves run one after another: an append must never race a rewrite. */
let saving = Promise.resolve()

/** Logs last modified before this are outside every range that can be asked for. */
const expired = (mtimeMs: number): boolean => mtimeMs < Date.now() - (MAX_HISTORY_DAYS + 1) * DAY_MS

function keep(path: string, entry: CachedFile, length: number): void {
  if (entry && Array.isArray(entry.records) && typeof entry.mtimeMs === 'number' && typeof entry.size === 'number') {
    if (expired(entry.mtimeMs)) return
    fileCache.set(path, entry)
    lineLengths.set(path, length)
  }
}

async function readDiskCache(): Promise<void> {
  try {
    const text = await readFile(cacheFile(), 'utf8')
    fileLength = text.length
    // Only each path's last line is parsed, so superseded ones cost next to nothing.
    const latest = new Map<string, string>()
    for (const line of text.split('\n')) if (line) latest.set(line.slice(0, line.indexOf(',{"mtimeMs":')), line)
    for (const line of latest.values()) {
      try {
        const [v, path, entry] = JSON.parse(line) as [number, string, CachedFile]
        if (v === CACHE_VERSION && typeof path === 'string') keep(path, entry, line.length)
      } catch {
        /* cut off or damaged: that log is parsed again */
      }
    }
    return
  } catch {
    /* no cache yet, or unreadable */
  }
  try {
    const parsed = JSON.parse(await readFile(oldCacheFile(), 'utf8')) as { v?: number; files?: Record<string, CachedFile> }
    if (parsed.v === CACHE_VERSION && typeof parsed.files === 'object' && parsed.files !== null) {
      for (const [path, entry] of Object.entries(parsed.files)) keep(path, entry, 0)
    }
    fileLength = Infinity // forces a rewrite in the new format
    saveDiskCacheSoon()
  } catch {
    /* no old cache either: start fresh */
  }
}

function loadDiskCache(): Promise<void> {
  return (diskLoad ??= readDiskCache())
}

/** Appends the changed entries, or rewrites the file aside without the dead ones. */
async function saveDiskCache(): Promise<void> {
  let live = 0
  for (const length of lineLengths.values()) live += length
  const compact = fileLength > 1.5 * live + COMPACT_SLACK
  const changed = [...dirty]
  dirty.clear()
  const file = cacheFile()
  const target = compact ? `${file}.tmp` : file
  try {
    await mkdir(dirname(file), { recursive: true })
    const fh = await open(target, compact ? 'w' : 'a')
    let written = 0
    try {
      // The leading newline ends a line that a quit may have cut off.
      let chunk = compact ? '' : '\n'
      for (const path of compact ? fileCache.keys() : changed) {
        const gone = compact && (await stat(path).then(() => false, (e: NodeJS.ErrnoException) => e.code === 'ENOENT'))
        const entry = fileCache.get(path)
        if (!entry || gone || (compact && expired(entry.mtimeMs))) {
          fileCache.delete(path)
          lineLengths.delete(path)
          continue
        }
        const line = JSON.stringify([CACHE_VERSION, path, entry])
        lineLengths.set(path, line.length)
        chunk += line + '\n'
        // Written in pieces so serialising a large cache never blocks for long.
        if (chunk.length >= 1 << 20) {
          await fh.writeFile(chunk)
          written += chunk.length
          chunk = ''
        }
      }
      await fh.writeFile(chunk)
      written += chunk.length
    } finally {
      await fh.close()
    }
    if (compact) await rename(target, file)
    fileLength = compact ? written : fileLength + written
    await rm(oldCacheFile(), { force: true })
  } catch {
    for (const path of changed) dirty.add(path) // try again with the next save
  }
}

function saveDiskCacheSoon(): void {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saving = saving.then(saveDiskCache)
  }, 3000)
}

async function readAt(fh: FileHandle, position: number, length: number): Promise<Buffer> {
  const buffer = Buffer.alloc(length)
  const { bytesRead } = await fh.read(buffer, 0, length, position)
  return buffer.subarray(0, bytesRead)
}

/**
 * Evidence that the first `offset` bytes are still the ones parsed: their start and end.
 * shortcut: an in-place edit between the two, on a file that also grew, goes unnoticed.
 * These logs are append-only; hash the whole prefix if a tool ever starts editing them.
 */
async function prefixProof(fh: FileHandle, offset: number): Promise<string> {
  const length = Math.min(PROOF_BYTES, offset)
  const hash = createHash('sha1').update(await readAt(fh, 0, length))
  return hash.update(await readAt(fh, offset - length, length)).digest('base64')
}

/** Position just past the last "\n" in [from, to), or `from` when there is none. */
async function lastLineEnd(fh: FileHandle, from: number, to: number): Promise<number> {
  for (let end = to; end > from; ) {
    const start = Math.max(from, end - 65_536)
    const newline = (await readAt(fh, start, end - start)).lastIndexOf('\n')
    if (newline !== -1) return start + newline + 1
    end = start
  }
  return from
}

async function parseStream(
  input: Readable,
  provider: HistoryProvider,
  codex: CodexScanState,
  records: UsageRecord[]
): Promise<void> {
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    if (provider === 'claude') {
      // Cheap pre-filter: skip the vast majority of lines without JSON.parse.
      if (!line.includes('"usage"')) continue
      const r = parseClaudeLine(line)
      if (r) records.push(r)
    } else {
      if (!line.includes('token_count') && !line.includes('turn_context') && !line.includes('session_meta')) continue
      const r = parseCodexLine(line, codex)
      if (r) records.push(r)
    }
  }
}

/** Parses the bytes in [from, to), which must start at the start of a line. */
async function parseRange(
  fd: number,
  from: number,
  to: number,
  provider: HistoryProvider,
  codex: CodexScanState,
  records: UsageRecord[]
): Promise<void> {
  if (to <= from) return
  const input = createReadStream('', { fd, autoClose: false, start: from, end: to - 1, encoding: 'utf8' })
  await parseStream(input, provider, codex, records)
}

/** Never mutates `old`: overlapping scans of different ranges share it. */
async function scanFile(
  file: { path: string; mtimeMs: number; size: number },
  provider: HistoryProvider,
  old: CachedFile | undefined
): Promise<CachedFile> {
  const { path, mtimeMs, size } = file
  if (provider === 'antigravity') {
    return { mtimeMs, size, records: await readAntigravityDb(path, basename(path, '.db'), mtimeMs) }
  }
  if (size < RESUME_MIN_BYTES) {
    const records: UsageRecord[] = []
    await parseStream(createReadStream(path, { encoding: 'utf8' }), provider, initialCodexState(), records)
    return { mtimeMs, size, records }
  }
  const fh = await open(path, 'r')
  try {
    // The size comes from the open handle and nothing past it is read, so it matches
    // what was parsed even while the log is being written.
    const now = await fh.stat({ bigint: true }) // NTFS file ids do not fit in a number
    const { dev, ino } = now
    const length = Number(now.size)
    const id = ino ? `${dev}:${ino}` : ''
    const last = old?.resume
    const resumed =
      old && last && id === last.id && length > old.size && last.offset <= old.size &&
      (await prefixProof(fh, last.offset)) === last.proof
    const from = resumed ? last.offset : 0
    const records = resumed ? old.records.slice(0, last.kept) : []
    const codex = resumed ? { ...last.codex } : initialCodexState()
    const end = await lastLineEnd(fh, from, length)
    const proof = await prefixProof(fh, end) // before parsing, so a rewrite meanwhile fails the next check
    await parseRange(fh.fd, from, end, provider, codex, records)
    const kept = records.length
    // An unterminated last line is reported now and read again next time.
    await parseRange(fh.fd, end, length, provider, { ...codex }, records)
    return {
      mtimeMs,
      size: length,
      records,
      resume: id ? { id, offset: end, kept, proof, codex } : undefined
    }
  } finally {
    await fh.close()
  }
}

async function recordsFor(
  files: { path: string; mtimeMs: number; size: number }[],
  provider: HistoryProvider
): Promise<UsageRecord[]> {
  const all: UsageRecord[] = []
  let changed = false
  for (const f of files) {
    let cached = fileCache.get(f.path)
    if (!cached || cached.mtimeMs !== f.mtimeMs || cached.size !== f.size) {
      try {
        cached = await scanFile(f, provider, cached)
      } catch {
        continue // unreadable / locked: skip, never fail the whole report
      }
      fileCache.set(f.path, cached)
      dirty.add(f.path)
      changed = true
    }
    for (const r of cached.records) all.push(r) // spreading into push throws on large arrays
  }
  if (changed) saveDiskCacheSoon()
  return all
}

/** Claude repeats a message's usage on every content block: keep the first per key. */
function dedupe(records: UsageRecord[]): UsageRecord[] {
  const seen = new Set<string>()
  const out: UsageRecord[] = []
  for (const r of records.sort((a, b) => a.timestampMs - b.timestampMs)) {
    if (r.dedupeKey !== null) {
      const key = `${r.provider}\0${r.dedupeKey}`
      if (seen.has(key)) continue
      seen.add(key)
    }
    out.push(r)
  }
  return out
}

/* --------------------------------- prices --------------------------------- */

interface PriceCache {
  fetchedAt: string
  /** Trimmed LiteLLM document: just the four rate fields per model. */
  doc: Record<string, Record<string, number>>
}

const priceFile = () => join(PATHS.root(), 'prices.json')
let priceMemo: { table: RateTable; fetchedAt: string } | null = null

function trim(doc: unknown): PriceCache['doc'] {
  const out: PriceCache['doc'] = {}
  if (typeof doc !== 'object' || doc === null) return out
  for (const [name, raw] of Object.entries(doc as Record<string, unknown>)) {
    if (typeof raw !== 'object' || raw === null) continue
    const e = raw as Record<string, unknown>
    if (typeof e.input_cost_per_token !== 'number' || typeof e.output_cost_per_token !== 'number') continue
    const row: Record<string, number> = {
      input_cost_per_token: e.input_cost_per_token,
      output_cost_per_token: e.output_cost_per_token
    }
    for (const k of ['cache_read_input_token_cost', 'cache_creation_input_token_cost']) {
      if (typeof e[k] === 'number') row[k] = e[k] as number
    }
    out[name] = row
  }
  return out
}

let downloaded: PriceCache | null = null
let download: Promise<void> | null = null
let downloadFailedAt = -Infinity

/** Never rejects: a failure is remembered and the saved table stays in use. */
async function downloadPrices(): Promise<void> {
  try {
    const res = await fetch(PRICE_URL, { signal: AbortSignal.timeout(15_000), redirect: 'follow' })
    const doc = res.ok ? trim(await res.json()) : {}
    if (Object.keys(doc).length === 0) throw new Error('no prices')
    downloaded = { fetchedAt: new Date().toISOString(), doc }
  } catch {
    downloadFailedAt = Date.now()
    return
  }
  try {
    await mkdir(dirname(priceFile()), { recursive: true })
    // Written aside then renamed, so a cut-off write cannot corrupt the saved table.
    await writeFile(`${priceFile()}.tmp`, JSON.stringify(downloaded), 'utf8')
    await rename(`${priceFile()}.tmp`, priceFile())
  } catch {
    /* not saved: still used from memory until quit */
  }
}

/** A saved table is returned at once, however old; only a first run waits for the download. */
async function loadPrices(): Promise<{ table: RateTable; fetchedAt: string } | null> {
  let cached: PriceCache | null = null
  try {
    const parsed: unknown = JSON.parse(await readFile(priceFile(), 'utf8'))
    if (typeof parsed === 'object' && parsed !== null && typeof (parsed as PriceCache).fetchedAt === 'string') {
      cached = parsed as PriceCache
    }
  } catch {
    /* no cache yet */
  }
  // The last download wins over the file if it is newer (the save may have failed).
  if (downloaded && !(cached && Date.parse(cached.fetchedAt) >= Date.parse(downloaded.fetchedAt))) cached = downloaded
  const fresh = cached && Date.now() - Date.parse(cached.fetchedAt) < PRICE_TTL_MS
  if (!fresh && (download || Date.now() - downloadFailedAt >= PRICE_RETRY_MS)) {
    download ??= downloadPrices().finally(() => (download = null))
    if (!cached) {
      await download
      cached = downloaded
    }
  }
  if (!cached) return null
  if (priceMemo?.fetchedAt === cached.fetchedAt) return priceMemo
  priceMemo = { table: parseRateTable(cached.doc), fetchedAt: cached.fetchedAt }
  return priceMemo
}

/* --------------------------------- public --------------------------------- */

const inFlight = new Map<number, Promise<HistoryReport>>()

export function getHistory(daysRequested: number, env: NodeJS.ProcessEnv = process.env): Promise<HistoryReport> {
  const days = Math.min(MAX_HISTORY_DAYS, Math.max(1, Math.round(daysRequested) || 30))
  const existing = inFlight.get(days)
  if (existing) return existing
  const run = (async () => {
    await loadDiskCache()
    const now = Date.now()
    // A file last modified before the window started cannot hold records inside it.
    const minMtime = now - (days + 1) * DAY_MS
    const scanned: HistoryProvider[] = []
    let records: UsageRecord[] = []

    for (const [provider, roots] of [
      ['claude', claudeRoots(env)],
      ['codex', codexRoots(env)]
    ] as const) {
      const files = (await Promise.all(roots.map((r) => listJsonl(r, minMtime)))).flat()
      if (files.length === 0) continue
      scanned.push(provider)
      records = records.concat(await recordsFor(files, provider))
    }

    const agyFiles = (await Promise.all((await antigravityDirs()).map((d) => listDbs(d, minMtime)))).flat()
    if (agyFiles.length > 0) {
      const agy = await recordsFor(agyFiles, 'antigravity')
      if (agy.length > 0) {
        scanned.push('antigravity')
        records = records.concat(agy)
      }
    }

    const cursor = await readCursorHistory(days, env)
    if (cursor.length > 0) {
      scanned.push('cursor')
      records.push(...cursor)
    }

    const prices = loadSettings().showCostEstimates ? await loadPrices() : null
    return buildReport({
      records: dedupe(records),
      days,
      now,
      rates: prices?.table ?? null,
      pricesAsOf: prices?.fetchedAt ?? null,
      providersScanned: scanned
    })
  })().finally(() => inFlight.delete(days))
  inFlight.set(days, run)
  return run
}

/** Scan in the background shortly after launch so the first Analytics open is instant. */
export function prewarmHistory(): void {
  setTimeout(() => void getHistory(MAX_HISTORY_DAYS).catch(() => undefined), 4000)
}
