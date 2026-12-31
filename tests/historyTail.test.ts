import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

const home = await vi.hoisted(async () => {
  const fs = await import('node:fs')
  const os = await import('node:os')
  const path = await import('node:path')
  return fs.mkdtempSync(path.join(os.tmpdir(), 'hovr-tail-'))
})
vi.mock('node:os', async (original) => ({ ...(await original<typeof import('node:os')>()), homedir: () => home }))
vi.mock('electron', () => ({ app: { getPath: () => home, getAppPath: () => home } }))

const env = { CLAUDE_CONFIG_DIR: join(home, 'claude'), CODEX_HOME: join(home, 'codex') }
const claude = join(env.CLAUDE_CONFIG_DIR, 'projects', 'p', 'a.jsonl')
const codex = join(env.CODEX_HOME, 'sessions', 'b.jsonl')
const diskCache = join(home, 'history-cache.jsonl')
const oldCache = join(home, 'history-cache.json')
const start = Date.now() - 86_400_000
const at = (i: number): string => new Date(start + i * 2000).toISOString()
const J = JSON.stringify

// U+2028 is left unescaped by JSON.stringify and readline splits on it; é is split by some cuts.
const claudeLine = (i: number, output = 100 + i): string =>
  J({ type: 'assistant', timestamp: at(i), requestId: `r${i >> 1}`, note: i % 7 ? 'é€' : 'a\u2028b', message: { id: `m${i >> 1}`, model: 'm', usage: { input_tokens: 5, output_tokens: output } } })
const claudeLines = Array.from({ length: 60 }, (_, i) => claudeLine(i) + (i % 11 === 0 ? '\r' : i % 13 === 0 ? '\r{}' : ''))

const tokenCount = (i: number, input: number, output: number): string =>
  J({ type: 'event_msg', timestamp: at(i), payload: { type: 'token_count', info: { total_token_usage: { input_tokens: input, cached_input_tokens: input >> 1, output_tokens: output }, last_token_usage: { input_tokens: 10, cached_input_tokens: 5, output_tokens: 3 } } } })
// A forked session (replayed history first), repeated events, a counter reset and a model change.
const codexLines = [
  J({ type: 'session_meta', timestamp: at(0), payload: { forked_from_id: 'parent' } }),
  J({ type: 'turn_context', payload: { model: 'gpt-5' } }),
  J({ type: 'event_msg', timestamp: new Date(start + 200).toISOString(), payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 900, output_tokens: 50 } } } })
]
for (let i = 1; i < 40; i++) {
  const line = tokenCount(i, i < 25 ? 1000 + i * 37 : (i - 25) * 20, 60 + i * 3)
  codexLines.push(line)
  if (i % 5 === 0) codexLines.push(line)
  if (i === 20) codexLines.push(J({ type: 'turn_context', payload: { model: 'gpt-5-codex é' } }))
}

// Only logs over 1 MiB are resumed, so each starts with a line that carries no usage.
const padding = J({ type: 'user', content: 'x'.repeat(1 << 20) }) + '\n'
const write = (path: string, text: string): void => writeFileSync(path, padding + text)

type Service = typeof import('../electron/main/history/historyService')
async function load(): Promise<Service> {
  vi.resetModules()
  return import('../electron/main/history/historyService')
}
let tick = 0
let service: Service
async function report(from: Service): Promise<unknown> {
  return { ...(await from.getHistory(7, env)), generatedAt: 0 }
}
/** The long-lived service must agree with one that has never seen the files. */
async function check(label: string): Promise<void> {
  const time = new Date(Date.now() + ++tick * 1000)
  for (const path of [claude, codex]) utimesSync(path, time, time)
  const incremental = await report(service)
  rmSync(diskCache, { force: true })
  rmSync(oldCache, { force: true })
  expect(incremental, label).toEqual(await report(await load()))
}

/** Writes the disk cache from a fresh service. Saves still pending from earlier ones would write the same file at once. */
async function saveCache(): Promise<void> {
  vi.clearAllTimers()
  rmSync(diskCache, { force: true })
  service = await load()
  await report(service)
  vi.advanceTimersByTime(3000)
  await vi.waitFor(() => expect(cached().some(([, , entry]) => entry.resume) && cached().length >= 2).toBe(true), { timeout: 15_000 })
}

type Line = [number, string, { mtimeMs: number; records: unknown[]; resume?: unknown }]
/** Every readable line of the disk cache. */
function cached(): Line[] {
  return readFileSync(diskCache, 'utf8').split('\n').flatMap((line) => {
    try {
      return [JSON.parse(line) as Line]
    } catch {
      return []
    }
  })
}
const paths = (): string[] => cached().map(([, path]) => path)
/** Runs the pending save and waits for it to show up on disk. */
async function save(done: () => void): Promise<void> {
  vi.advanceTimersByTime(3000)
  await vi.waitFor(done, { timeout: 15_000 })
}
const touch = (path: string): void => {
  const time = new Date(Date.now() + ++tick * 1000)
  utimesSync(path, time, time)
}

beforeAll(async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  vi.useFakeTimers({ toFake: ['setTimeout'] }) // the cache is written only when a test asks for it
  mkdirSync(join(claude, '..'), { recursive: true })
  mkdirSync(join(codex, '..'), { recursive: true })
  write(claude, '')
  write(codex, '')
  service = await load()
})
afterAll(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  rmSync(home, { recursive: true, force: true })
})

it('matches a full parse as logs grow by random cuts', async () => {
  const texts = [claudeLines, codexLines].map((lines) => Buffer.from(lines.join('\n') + '\n'))
  let seed = 7
  const random = (n: number): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n
  const done = [0, 0]
  while (done[0] < texts[0].length || done[1] < texts[1].length) {
    ;[claude, codex].forEach((path, i) => {
      const next = done[i] + 1 + random(i ? 600 : 900)
      appendFileSync(path, texts[i].subarray(done[i], next))
      done[i] = next
    })
    await check(`at ${done.join()}`)
  }
}, 20_000)

it('counts an unterminated last line once', async () => {
  appendFileSync(claude, claudeLine(200))
  await check('no newline')
  appendFileSync(claude, '\n' + claudeLine(202) + '\n')
  await check('newline added')
})

it('parses again after a truncation, a rewrite or a replacement', async () => {
  write(claude, claudeLines.slice(0, 10).join('\n') + '\n')
  await check('truncated')
  write(claude, [...claudeLines.slice(20), ...claudeLines].join('\n') + '\n')
  await check('rewritten larger')
  const lines = readFileSync(claude, 'utf8').split('\n')
  lines[31] = claudeLine(300, 123_456_789)
  writeFileSync(claude, lines.join('\n') + claudeLine(302) + '\n')
  await check('same start, changed middle')
  writeFileSync(claude + '.tmp', readFileSync(claude, 'utf8').replace('"output_tokens":1', '"output_tokens":9') + claudeLine(304) + '\n')
  renameSync(claude + '.tmp', claude)
  await check('replaced by another file')
})

it('resumes from the disk cache, reading only what was appended', async () => {
  const lines = Array.from({ length: 20 }, (_, i) => claudeLine(400 + i * 2))
  write(claude, lines.join('\n') + '\n')
  await check('before saving')
  await saveCache()
  service = await load()
  // The documented blind spot doubles as proof that the old bytes are not read again.
  const before = (await report(service)) as { totals: unknown }
  lines[10] = lines[10].replace('"input_tokens":5', '"input_tokens":6')
  write(claude, lines.join('\n') + '\n{}\n')
  const time = new Date(Date.now() + ++tick * 1000)
  utimesSync(claude, time, time)
  expect(((await report(service)) as { totals: unknown }).totals).toEqual(before.totals)
  lines[10] = lines[10].replace('"input_tokens":6', '"input_tokens":5')
  write(claude, lines.join('\n') + '\n{}\n' + claudeLine(500) + '\n')
  await check('appended after restart')
  write(claude, '')
  writeFileSync(claude, claudeLine(700) + '\n')
  await check('shrunk below the resume size')
})

it('takes over the old cache format once, and survives overlapping ranges', async () => {
  await saveCache()
  const files = Object.fromEntries(cached().map(([, path, { resume: _, ...entry }]) => [path, entry]))
  rmSync(diskCache)
  writeFileSync(oldCache, J({ v: 1, files }))
  service = await load()
  await report(service)
  await save(() => {
    expect(paths().sort()).toEqual([claude, codex].sort())
    expect(existsSync(oldCache)).toBe(false)
  })
  appendFileSync(claude, claudeLine(600) + '\n')
  await check('old cache')
  appendFileSync(claude, claudeLine(602) + '\n')
  await Promise.all([service.getHistory(7, env), service.getHistory(30, env)])
  await check('overlapping scans')
})

it('appends only the changed log, and the last line for a path wins', async () => {
  await saveCache()
  const before = readFileSync(diskCache, 'utf8')
  appendFileSync(claude, claudeLine(800) + '\n')
  touch(claude)
  const expected = await report(service)
  await save(() => expect(paths()).toHaveLength(3))
  expect(readFileSync(diskCache, 'utf8').startsWith(before)).toBe(true)
  expect(paths()[2]).toBe(claude)

  const text = readFileSync(diskCache, 'utf8')
  service = await load()
  expect(await report(service)).toEqual(expected)
  vi.advanceTimersByTime(3000)
  expect(readFileSync(diskCache, 'utf8')).toBe(text) // nothing to parse again
})

it('parses a torn log again without losing the next append', async () => {
  await saveCache()
  const lines = readFileSync(diskCache, 'utf8').split('\n').filter(Boolean)
  writeFileSync(diskCache, '\n' + lines[0] + '\n' + lines[1].slice(0, 100))
  service = await load()
  const incremental = await report(service)
  await save(() => expect(paths().sort()).toEqual([claude, codex].sort()))
  rmSync(diskCache)
  expect(incremental).toEqual(await report(await load()))
})

it('keeps a save requested while another is running', async () => {
  await saveCache()
  appendFileSync(claude, claudeLine(802) + '\n')
  touch(claude)
  await report(service)
  vi.advanceTimersByTime(3000) // still writing when the next one is requested
  appendFileSync(codex, tokenCount(100, 5000, 900) + '\n')
  touch(codex)
  await report(service)
  await save(() => expect(paths()).toEqual([expect.any(String), expect.any(String), claude, codex]))
})

it('rewrites a mostly dead file, keeping logs that exist inside the window', async () => {
  const gone = join(claude, '..', 'gone.jsonl')
  writeFileSync(gone, claudeLine(900) + '\n')
  await saveCache()
  await vi.waitFor(() => expect(paths()).toHaveLength(3), { timeout: 15_000 })
  rmSync(gone)
  appendFileSync(diskCache, J([1, join(home, 'ancient.jsonl'), { mtimeMs: 0, size: 1, records: [] }]) + '\n' + 'x'.repeat(2 << 20) + '\n')
  service = await load()
  appendFileSync(claude, claudeLine(902) + '\n')
  touch(claude)
  // A short range must not drop what a longer one still needs.
  await service.getHistory(1, env)
  await save(() => expect(paths().sort()).toEqual([claude, codex].sort()))
  expect(existsSync(diskCache + '.tmp')).toBe(false)
  await check('after the rewrite')
}, 30_000)
