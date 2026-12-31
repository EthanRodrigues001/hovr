/** Model catalog types and pure helpers (no Node / Electron imports: also used by the renderer). */
import catalogJson from './catalog.json'

export type Quant = 'Q8_0' | 'Q5_K_M' | 'Q4_K_M'

export interface ModelFile {
  filename: string
  size: number
  sha256: string
}

export interface CatalogModel {
  id: string
  name: string
  description: string
  repository: string
  /** Pinned Hugging Face commit. Never "main": a moved model would fail the checksum. */
  revision: string
  license: string
  family: string
  parameters: string
  languages: string[]
  capabilities: { streaming: boolean; translate: boolean; languageDetection: boolean; timestamps: boolean }
  defaultQuant: Quant
  files: Partial<Record<Quant, ModelFile>>
}

export interface Catalog {
  schema: number
  source: string
  transcribeCpp: string
  models: CatalogModel[]
}

export const catalog = catalogJson as unknown as Catalog

export const DEFAULT_MODEL_ID = 'parakeet-unified-en-0.6b'

export function findModel(id: string, c: Catalog = catalog): CatalogModel | undefined {
  return c.models.find((m) => m.id === id)
}

/** A concrete downloadable file: one model at one quantization. */
export interface ModelTarget {
  model: CatalogModel
  quant: Quant
  file: ModelFile
}

export function resolveTarget(modelId: string, quant?: Quant, c: Catalog = catalog): ModelTarget | null {
  const model = findModel(modelId, c)
  if (!model) return null
  const q = quant && model.files[quant] ? quant : model.defaultQuant
  const file = model.files[q]
  return file ? { model, quant: q, file } : null
}

/** Direct download URL for a pinned file. */
export function downloadUrl(t: ModelTarget): string {
  return `https://huggingface.co/${t.model.repository}/resolve/${t.model.revision}/${t.file.filename}`
}

/**
 * Which quant to offer by default. With a GPU the weights live in VRAM so the larger Q8_0 costs little RAM;
 * on CPU-only machines Q4_K_M keeps RAM down (spike round 2: 888 MB vs 1130 MB engine process).
 */
export function recommendedQuant(model: CatalogModel, hasGpu: boolean): Quant {
  const want: Quant = hasGpu ? 'Q8_0' : 'Q4_K_M'
  return model.files[want] ? want : model.defaultQuant
}

export function formatBytes(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} GB`
  if (n >= 1e6) return `${Math.round(n / 1e6)} MB`
  return `${Math.round(n / 1e3)} KB`
}
