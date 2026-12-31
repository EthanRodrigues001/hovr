import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_MODEL_ID, catalog, downloadUrl, recommendedQuant, resolveTarget, type Catalog } from '../shared/dictation/models'
import { importModel, listCatalog, listImported, ModelManager, removeModel } from '../electron/main/models/store'
import { partialPath, receiptPath, type DownloadFn } from '../electron/main/models/downloader'

const dirs: string[] = []
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), 'hovr-ms-'))
  dirs.push(d)
  return d
}
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

// A tiny catalog so tests can create real "model" files of the right size and hash.
const payload = Buffer.from('GGUF-fake-model-bytes')
const sha = createHash('sha256').update(payload).digest('hex')
const tiny: Catalog = {
  schema: 1,
  source: 'test',
  transcribeCpp: '0',
  models: [
    {
      id: 'tiny',
      name: 'Tiny',
      description: '',
      repository: 'org/tiny',
      revision: 'rev1',
      license: 'mit',
      family: 'x',
      parameters: '1M',
      languages: ['en'],
      capabilities: { streaming: false, translate: false, languageDetection: false, timestamps: false },
      defaultQuant: 'Q8_0',
      files: {
        Q8_0: { filename: 'tiny-Q8_0.gguf', size: payload.length, sha256: sha },
        Q4_K_M: { filename: 'tiny-Q4_K_M.gguf', size: 10, sha256: 'ff' }
      }
    }
  ]
}

describe('catalog', () => {
  it('ships pinned, exact entries and a default model', () => {
    const t = resolveTarget(DEFAULT_MODEL_ID)
    expect(t).not.toBeNull()
    expect(t?.model.revision).toMatch(/^[0-9a-f]{40}$/)
    expect(t?.file.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(downloadUrl(t!)).toBe(
      `https://huggingface.co/${t!.model.repository}/resolve/${t!.model.revision}/${t!.file.filename}`
    )
    for (const m of catalog.models) {
      expect(m.license).toBeTruthy()
      for (const f of Object.values(m.files)) {
        expect(f.size).toBeGreaterThan(0)
        expect(f.sha256).toMatch(/^[0-9a-f]{64}$/)
      }
    }
  })

  it('recommends Q8 with a GPU and Q4 without, falling back to what exists', () => {
    const parakeet = resolveTarget(DEFAULT_MODEL_ID)!.model
    expect(recommendedQuant(parakeet, true)).toBe('Q8_0')
    expect(recommendedQuant(parakeet, false)).toBe('Q4_K_M')
    const moonshine = resolveTarget('moonshine-streaming-small')!.model
    expect(recommendedQuant(moonshine, false)).toBe('Q8_0') // only Q8 exists
  })

  it('an unknown quant falls back to the default quant', () => {
    expect(resolveTarget('tiny', 'Q5_K_M', tiny)?.quant).toBe('Q8_0')
    expect(resolveTarget('nope', undefined, tiny)).toBeNull()
  })
})

describe('store', () => {
  it('lists missing, partial and installed correctly', async () => {
    const dir = tmp()
    const t = resolveTarget('tiny', 'Q8_0', tiny)!
    let q8 = (await listCatalog(dir, tiny)).find((e) => e.quant === 'Q8_0')!
    expect(q8.install.state).toBe('missing')

    writeFileSync(partialPath(dir, t.file.filename), payload.subarray(0, 5))
    q8 = (await listCatalog(dir, tiny)).find((e) => e.quant === 'Q8_0')!
    expect(q8.install).toEqual({ state: 'partial', received: 5 })

    writeFileSync(join(dir, t.file.filename), payload)
    q8 = (await listCatalog(dir, tiny)).find((e) => e.quant === 'Q8_0')!
    expect(q8.install.state).not.toBe('installed') // right size but no receipt: not trusted

    writeFileSync(receiptPath(dir, t.file.filename), JSON.stringify({ sha256: sha, size: payload.length }))
    q8 = (await listCatalog(dir, tiny)).find((e) => e.quant === 'Q8_0')!
    expect(q8.install.state).toBe('installed')
  })

  it('remove deletes the file, partial and receipt', async () => {
    const dir = tmp()
    const t = resolveTarget('tiny', 'Q8_0', tiny)!
    writeFileSync(join(dir, t.file.filename), payload)
    writeFileSync(partialPath(dir, t.file.filename), 'x')
    writeFileSync(receiptPath(dir, t.file.filename), '{}')
    await removeModel(dir, t)
    expect(existsSync(join(dir, t.file.filename))).toBe(false)
    expect(existsSync(partialPath(dir, t.file.filename))).toBe(false)
    expect(existsSync(receiptPath(dir, t.file.filename))).toBe(false)
  })

  it('imports a GGUF, rejects other files, sanitizes the name', async () => {
    const dir = tmp()
    const src = join(tmp(), 'my model (v2)+x.gguf')
    writeFileSync(src, payload)
    const m = await importModel(dir, src)
    expect(m.id).toBe('custom:my model _v2__x.gguf')
    expect(existsSync(m.path)).toBe(true)
    expect(m.sha256).toBe(sha)
    expect((await listImported(dir)).map((x) => x.id)).toEqual(['custom:my model _v2__x.gguf'])

    const bad = join(tmp(), 'notes.gguf')
    writeFileSync(bad, 'hello world')
    await expect(importModel(dir, bad)).rejects.toThrow(/not a GGUF/)
    expect(await listImported(tmp())).toEqual([])
  })
})

describe('ModelManager', () => {
  it('runs downloads one at a time, reports progress and completion', async () => {
    const order: string[] = []
    const events: string[] = []
    const download: DownloadFn = async (spec, o) => {
      order.push(`start ${spec.filename}`)
      o.onProgress?.({ received: 1, total: spec.size, rate: null, resumedFrom: 0 })
      await new Promise((r) => setTimeout(r, 20))
      order.push(`end ${spec.filename}`)
      return join(o.dir, spec.filename)
    }
    const mgr = new ModelManager(tmp(), {
      progress: (id, q) => events.push(`progress ${id}:${q}`),
      done: (id, q) => events.push(`done ${id}:${q}`)
    }, { download, catalog: tiny })
    const a = mgr.download('tiny', 'Q8_0')
    const b = mgr.download('tiny', 'Q4_K_M')
    await Promise.all([a, b])
    expect(order).toEqual(['start tiny-Q8_0.gguf', 'end tiny-Q8_0.gguf', 'start tiny-Q4_K_M.gguf', 'end tiny-Q4_K_M.gguf'])
    expect(events).toContain('done tiny:Q8_0')
    expect(mgr.activeKey).toBeNull()
  })

  it('a failed download is reported and does not block the queue', async () => {
    let n = 0
    const failures: string[] = []
    const download: DownloadFn = async (spec, o) => {
      if (++n === 1) throw new Error('boom')
      return join(o.dir, spec.filename)
    }
    const mgr = new ModelManager(tmp(), { failed: (id, q, e) => failures.push(`${id}:${q}:${e.message}`) }, { download, catalog: tiny })
    await expect(mgr.download('tiny', 'Q8_0')).rejects.toThrow('boom')
    await expect(mgr.download('tiny', 'Q4_K_M')).resolves.toContain('tiny-Q4_K_M.gguf')
    expect(failures).toEqual(['tiny:Q8_0:boom'])
  })

  it('cancel aborts the running download', async () => {
    const download: DownloadFn = (_spec, o) =>
      new Promise((_res, rej) => o.signal?.addEventListener('abort', () => rej(new Error('cancelled'))))
    const mgr = new ModelManager(tmp(), {}, { download, catalog: tiny })
    const p = mgr.download('tiny', 'Q8_0')
    await new Promise((r) => setTimeout(r, 5))
    expect(mgr.activeKey).toBe('tiny:Q8_0')
    mgr.cancel()
    await expect(p).rejects.toThrow('cancelled')
  })

  it('rejects an unknown model', async () => {
    const mgr = new ModelManager(tmp(), {}, { catalog: tiny })
    await expect(mgr.download('nope')).rejects.toThrow(/Unknown model/)
  })
})
