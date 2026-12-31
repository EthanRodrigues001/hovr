import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, expect, it, vi } from 'vitest'

const home = await vi.hoisted(async () => {
  const fs = await import('node:fs')
  const os = await import('node:os')
  const path = await import('node:path')
  return fs.mkdtempSync(path.join(os.tmpdir(), 'hovr-history-'))
})
vi.mock('node:os', async (original) => ({ ...(await original<typeof import('node:os')>()), homedir: () => home }))
vi.mock('electron', () => ({ app: { getPath: () => home, getAppPath: () => home } }))

afterAll(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  rmSync(home, { recursive: true, force: true })
})

// More than one push(...records) can take as arguments (about 125k).
it('reports an account with more records than a spread call can take', { timeout: 30_000 }, async () => {
  const count = 200_000
  const projects = join(home, 'claude', 'projects', 'p')
  mkdirSync(projects, { recursive: true })
  const timestamp = new Date().toISOString()
  const lines = Array.from({ length: count }, (_, i) =>
    JSON.stringify({ type: 'assistant', timestamp, requestId: `r${i}`, message: { model: 'm', usage: { input_tokens: 1 } } })
  )
  writeFileSync(join(projects, 'a.jsonl'), lines.join('\n'))
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
  vi.useFakeTimers({ toFake: ['setTimeout'] }) // the delayed cache write must not outlive the temp dir

  const { getHistory } = await import('../electron/main/history/historyService')
  const report = await getHistory(7, { CLAUDE_CONFIG_DIR: join(home, 'claude'), CODEX_HOME: join(home, 'codex') })

  expect(report.totals.requests).toBe(count)
})
