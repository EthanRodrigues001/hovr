import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { canInstall, installCli, INSTALLERS } from '../electron/main/providers/install'

describe.runIf(process.platform === 'win32')('CLI install', () => {
  it('offers install only while the program is missing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'hovr-inst-'))
    const env = { PATH: '', USERPROFILE: root, LOCALAPPDATA: root }
    for (const [id, tool] of Object.entries(INSTALLERS)) {
      expect(await canInstall(id as never, env)).toBe(true)
      await mkdir(tool.dir(env), { recursive: true })
      await writeFile(join(tool.dir(env), `${tool.bin}.exe`), '')
      expect(await canInstall(id as never, env)).toBe(false)
    }
    await rm(root, { recursive: true, force: true })
  })
  it('refuses tools it has no installer for', async () => {
    expect(await canInstall('grok', {})).toBe(false)
    expect((await installCli('grok')).ok).toBe(false)
    expect((await installCli('constructor' as never)).ok).toBe(false)
  })
})
