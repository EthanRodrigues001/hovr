import { access, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { exists, findOnPath } from '../electron/main/providers/util'

vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>()
  return { ...real, readdir: vi.fn(real.readdir), access: vi.fn(real.access) }
})

const win = process.platform === 'win32'
const PATHEXT = '.EXE;.CMD;.BAT;.COM'
let root: string
let n = 0

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'hovr-path-'))
})
afterAll(() => rm(root, { recursive: true, force: true }))
afterEach(() => {
  vi.useRealTimers()
  vi.mocked(readdir).mockClear()
  vi.mocked(access).mockClear()
})

/** A fresh folder (so no listing is cached for it) holding the given empty files. */
async function folder(...files: string[]): Promise<string> {
  const dir = join(root, `d${n++}`)
  await mkdir(dir)
  for (const file of files) await writeFile(join(dir, file), '')
  return dir
}
const env = (...dirs: string[]): NodeJS.ProcessEnv => ({ PATH: dirs.join(delimiter), PATHEXT })

/** The lookup as it was before folders were listed. */
async function probeAll(names: string[], e: NodeJS.ProcessEnv): Promise<string | undefined> {
  const exts = win ? ['', ...PATHEXT.split(';')] : ['']
  for (const dir of (e.PATH ?? '').split(delimiter).filter(Boolean))
    for (const name of names)
      for (const ext of exts) {
        const candidate = join(dir, name + ext.toLowerCase())
        if (await exists(candidate)) return candidate
      }
  return undefined
}

describe('findOnPath', () => {
  it('takes the first PATH folder, then the first name', async () => {
    const [a, b] = [await folder('two'), await folder('one', 'two')]
    expect(await findOnPath(['one', 'two'], env(a, b))).toBe(join(a, 'two'))
    expect(await findOnPath(['one', 'two'], env(b, a))).toBe(join(b, 'one'))
  })

  it.runIf(win)('keeps suffix order and ignores case', async () => {
    const dir = await folder('Tool.CMD', 'TOOL.Exe')
    expect(await findOnPath(['tool'], env(dir))).toBe(join(dir, 'tool.exe'))
    expect(await findOnPath(['tOoL.cmd'], env(dir))).toBe(join(dir, 'tOoL.cmd'))
  })

  it('skips a missing folder and a PATH entry that is a file', async () => {
    const dir = await folder('tool', 'plain')
    const e = env(join(root, 'nope'), join(dir, 'plain'), dir)
    expect(await findOnPath(['tool'], e)).toBe(join(dir, 'tool'))
    expect(access).toHaveBeenCalledTimes(1)
  })

  it.each(['EACCES', 'EPERM', 'UNKNOWN'])('probes a folder that cannot be listed (%s)', async (code) => {
    const dir = await folder('tool')
    vi.mocked(readdir).mockRejectedValueOnce(Object.assign(new Error(code), { code }))
    expect(await findOnPath(['tool'], env(dir))).toBe(join(dir, 'tool'))
  })

  it('still finds a folder named like the tool', async () => {
    const dir = await folder()
    await mkdir(join(dir, 'tool'))
    expect(await findOnPath(['tool'], env(dir))).toBe(join(dir, 'tool'))
  })

  it('lists each folder once for parallel lookups', async () => {
    const [a, b] = [await folder(), await folder('tool')]
    const found = await Promise.all(Array.from({ length: 20 }, () => findOnPath(['tool'], env(a, b))))
    expect(new Set(found)).toEqual(new Set([join(b, 'tool')]))
    expect(readdir).toHaveBeenCalledTimes(2)
  })

  it('sees a program added later, once the listing expires', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const dir = await folder()
    expect(await findOnPath(['tool'], env(dir))).toBeUndefined()
    await writeFile(join(dir, 'tool'), '')
    expect(await findOnPath(['tool'], env(dir))).toBeUndefined()
    vi.advanceTimersByTime(2_000)
    expect(await findOnPath(['tool'], env(dir))).toBe(join(dir, 'tool'))
  })

  it('agrees with plain probing on random folders', async () => {
    let seed = 7
    const pick = <T>(list: T[]): T => list[(seed = (seed * 48271) % 2147483647) % list.length]!
    const names = ['aa', 'Bb', 'cc.exe', 'dd']
    const files = names.flatMap((x) => [x, `${x}.cmd`, `${x.toUpperCase()}.Exe`, `${x}x`])
    for (let run = 0; run < 100; run++) {
      const dirs = [await folder(...new Set([pick(files), pick(files)])), await folder(pick(files))]
      const wanted = [pick(names), pick(names)]
      expect(await findOnPath(wanted, env(...dirs))).toBe(await probeAll(wanted, env(...dirs)))
    }
  })
})
