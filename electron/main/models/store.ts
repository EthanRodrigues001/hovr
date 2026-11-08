/**
 * Model files on disk: what is installed, remove, import, and the download manager.
 *
 * Models live in %LOCALAPPDATA%\hovr\models (local, not Roaming, so they never sync with a profile).
 * Only a file with a matching receipt counts as installed.
 */
import { copyFile, mkdir, open, readFile, readdir, rm, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { homedir } from 'node:os'
import {
  catalog as defaultCatalog,
  downloadUrl,
  resolveTarget,
  type Catalog,
  type ModelTarget,
  type Quant
} from '../../../shared/dictation/models'
import {
  downloadModelFile,
  partialPath,
  receiptPath,
  sha256File,
  type DownloadOptions,
  type Progress,
  type Receipt
} from './downloader'

export function defaultModelsDir(): string {
  const base = process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local')
  return join(base, 'hovr', 'models')
}

export type InstallState =
  | { state: 'missing' }
  | { state: 'partial'; received: number }
  | { state: 'installed'; path: string }

export interface InstalledEntry {
  modelId: string
  quant: Quant
  filename: string
  size: number
  install: InstallState
}

async function sizeOf(p: string): Promise<number> {
  try {
    return (await stat(p)).size
  } catch {
    return 0
  }
}

export async function installState(dir: string, t: ModelTarget): Promise<InstallState> {
  const path = join(dir, t.file.filename)
  if ((await sizeOf(path)) === t.file.size) {
    try {
      const r = JSON.parse(await readFile(receiptPath(dir, t.file.filename), 'utf8')) as Receipt
      if (r.sha256 === t.file.sha256 && r.size === t.file.size) return { state: 'installed', path }
    } catch {
      /* no usable receipt: treat as not installed; a download re-verifies it */
    }
  }
  const received = await sizeOf(partialPath(dir, t.file.filename))
  return received > 0 ? { state: 'partial', received } : { state: 'missing' }
}

export async function listCatalog(dir: string, c: Catalog = defaultCatalog): Promise<InstalledEntry[]> {
  const out: InstalledEntry[] = []
  for (const model of c.models) {
    for (const quant of Object.keys(model.files) as Quant[]) {
      const t = resolveTarget(model.id, quant, c)
      if (t) out.push({ modelId: model.id, quant, filename: t.file.filename, size: t.file.size, install: await installState(dir, t) })
    }
  }
  return out
}

export async function removeModel(dir: string, t: ModelTarget): Promise<void> {
  for (const p of [join(dir, t.file.filename), partialPath(dir, t.file.filename), receiptPath(dir, t.file.filename)]) {
    await rm(p, { force: true })
  }
}

export interface ImportedModel {
  id: string
  path: string
  size: number
  sha256: string
}

/** Copy a user-provided .gguf into the models folder after checking it looks like one. */
export async function importModel(dir: string, srcPath: string): Promise<ImportedModel> {
  const fh = await open(srcPath, 'r')
  try {
    const magic = Buffer.alloc(4)
    await fh.read(magic, 0, 4, 0)
    if (magic.toString('latin1') !== 'GGUF') throw new Error('This is not a GGUF model file.')
  } finally {
    await fh.close()
  }
  const customDir = join(dir, 'custom')
  await mkdir(customDir, { recursive: true })
  const name = basename(srcPath).replace(/[^\w.\- ]/g, '_')
  const dest = join(customDir, name)
  await copyFile(srcPath, dest)
  return { id: `custom:${name}`, path: dest, size: await sizeOf(dest), sha256: await sha256File(dest) }
}

export async function listImported(dir: string): Promise<ImportedModel[]> {
  const customDir = join(dir, 'custom')
  let names: string[] = []
  try {
    names = (await readdir(customDir)).filter((n) => n.toLowerCase().endsWith('.gguf'))
  } catch {
    return []
  }
  return Promise.all(
    names.map(async (n) => {
      const path = join(customDir, n)
      return { id: `custom:${n}`, path, size: await sizeOf(path), sha256: '' }
    })
  )
}

// ---- download manager ------------------------------------------------------------------------

export type DownloadFn = typeof downloadModelFile

export interface ManagerEvents {
  progress: (modelId: string, quant: Quant, p: Progress) => void
  done: (modelId: string, quant: Quant, path: string) => void
  failed: (modelId: string, quant: Quant, error: Error) => void
}

/** One download at a time (models are large; parallel downloads only make each slower). */
export class ModelManager {
  private active: { key: string; ac: AbortController } | null = null
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly dir: string,
    private readonly events: Partial<ManagerEvents> = {},
    private readonly opts: Pick<DownloadOptions, 'fetchFn'> & { download?: DownloadFn; catalog?: Catalog } = {}
  ) {}

  get activeKey(): string | null {
    return this.active?.key ?? null
  }

  list(): Promise<InstalledEntry[]> {
    return listCatalog(this.dir, this.opts.catalog)
  }

  /** Resolves with the file path. Downloads queue up behind each other. */
  download(modelId: string, quant?: Quant): Promise<string> {
    const t = resolveTarget(modelId, quant, this.opts.catalog)
    if (!t) return Promise.reject(new Error(`Unknown model: ${modelId}`))
    const run = async (): Promise<string> => {
      const key = `${t.model.id}:${t.quant}`
      const ac = new AbortController()
      this.active = { key, ac }
      try {
        const path = await (this.opts.download ?? downloadModelFile)(
          { url: downloadUrl(t), filename: t.file.filename, size: t.file.size, sha256: t.file.sha256, revision: t.model.revision },
          {
            dir: this.dir,
            fetchFn: this.opts.fetchFn,
            signal: ac.signal,
            onProgress: (p) => this.events.progress?.(t.model.id, t.quant, p)
          }
        )
        this.events.done?.(t.model.id, t.quant, path)
        return path
      } catch (e) {
        this.events.failed?.(t.model.id, t.quant, e as Error)
        throw e
      } finally {
        this.active = null
      }
    }
    const p = this.queue.then(run, run)
    this.queue = p.catch(() => undefined)
    return p
  }

  /** Cancel the running download (the partial file is kept so it can resume). */
  cancel(): void {
    this.active?.ac.abort()
  }

  async remove(modelId: string, quant?: Quant): Promise<void> {
    const t = resolveTarget(modelId, quant, this.opts.catalog)
    if (t) await removeModel(this.dir, t)
  }
}
