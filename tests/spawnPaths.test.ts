import { execFile, spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { killCli, runCli } from '../electron/main/providers/cli'
import { installCli } from '../electron/main/providers/install'

const userData = vi.hoisted(() => ({ path: '' }))
vi.mock('electron', () => ({ app: { getPath: () => userData.path } }))
vi.mock('node:child_process', () => ({
  execFile: vi.fn(),
  spawn: vi.fn(() => {
    const child = new EventEmitter()
    queueMicrotask(() => child.emit('close', 0))
    return child
  })
}))
userData.path = mkdtempSync(join(tmpdir(), 'hovr-cwd-'))
afterAll(() => rmSync(userData.path, { recursive: true, force: true }))

const inSystem32 = /^[a-z]:\\.*\\System32\\/i

describe('spawned programs', () => {
  it('runs a CLI in HOVR’s own folder, not %TEMP%', async () => {
    await runCli('tool.exe', [], {})
    const cwd = vi.mocked(spawn).mock.lastCall![2].cwd as string
    expect(cwd).toBe(join(userData.path, 'cli-cwd'))
    expect(existsSync(cwd)).toBe(true)
  })

  it.runIf(process.platform === 'win32')('starts Windows tools by full path', async () => {
    killCli({ exitCode: null, pid: 1 } as never)
    expect(vi.mocked(execFile).mock.lastCall![0]).toMatch(inSystem32)
    vi.stubEnv('PATH', '') // a real PATH search can outlast the test timeout
    await installCli('claude')
    expect(vi.mocked(spawn).mock.lastCall![0]).toMatch(inSystem32)
  })

  it('escapes a JSON argument for a .cmd shim', async () => {
    await runCli('C:\\a b\\claude.cmd', ['--settings', '{"disableAllHooks":true}'], {})
    expect(vi.mocked(spawn).mock.lastCall![0]).toBe('"C:\\a b\\claude.cmd" --settings "{\\"disableAllHooks\\":true}"')
  })
})
