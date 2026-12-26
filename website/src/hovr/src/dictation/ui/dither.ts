import type { DitherMethod } from '../../../shared/dictation/settings'

const BAYER2 = [0, 2, 3, 1]
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

function bayer8(): number[] {
  const out = new Array<number>(64)
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const q = BAYER4[(y % 4) * 4 + (x % 4)]
      const sub = BAYER2[(y >> 2) * 2 + (x >> 2)]
      out[y * 8 + x] = q * 4 + sub
    }
  }
  return out
}

/** Deterministic 32x32 blue-ish noise tile: void-and-cluster style relaxation of white noise, built once. */
function blueNoise(): number[] {
  const N = 32
  let seed = 1337
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
  const v = Array.from({ length: N * N }, rnd)
  // Two passes of pushing each cell away from its neighbours' average flattens low frequencies.
  for (let pass = 0; pass < 2; pass++) {
    const next = v.slice()
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let s = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx || dy) s += v[((y + dy + N) % N) * N + ((x + dx + N) % N)]
          }
        }
        next[y * N + x] = Math.min(1, Math.max(0, v[y * N + x] * 1.6 - (s / 8) * 0.6))
      }
    }
    for (let i = 0; i < v.length; i++) v[i] = next[i]
  }
  // Rank-normalise so thresholds are evenly distributed.
  const order = v.map((val, i) => [val, i] as const).sort((a, b) => a[0] - b[0])
  const out = new Array<number>(N * N)
  order.forEach(([, i], rank) => (out[i] = rank / (N * N)))
  return out
}

interface Tile {
  w: number
  h: number
  /** Thresholds in 0..1 (never 0 or 1 exactly, so level 0 draws nothing). */
  t: number[]
}

const cache = new Map<DitherMethod, Tile>()

export function tileFor(method: DitherMethod): Tile {
  const hit = cache.get(method)
  if (hit) return hit
  let tile: Tile
  switch (method) {
    case 'bayer2':
      tile = { w: 2, h: 2, t: BAYER2.map((v) => (v + 0.5) / 4) }
      break
    case 'bayer8':
      tile = { w: 8, h: 8, t: bayer8().map((v) => (v + 0.5) / 64) }
      break
    case 'blueNoise':
      tile = { w: 32, h: 32, t: blueNoise().map((v) => v * 0.98 + 0.01) }
      break
    case 'atkinson': {
      // Atkinson is error diffusion (not a fixed matrix). A stable, sparse irregular tile gives its airy, clumpy look
      // without running a per-frame diffusion pass.
      const N = 16
      let s = 99
      const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296)
      const vals = Array.from({ length: N * N }, (_, i) => i / (N * N))
      for (let i = vals.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1))
        ;[vals[i], vals[j]] = [vals[j], vals[i]]
      }
      tile = { w: N, h: N, t: vals.map((v) => v * 0.98 + 0.01) }
      break
    }
    default:
      tile = { w: 4, h: 4, t: BAYER4.map((v) => (v + 0.5) / 16) }
  }
  cache.set(method, tile)
  return tile
}

/** 1-bit ordered threshold: is the cell at (x, y) lit for field value `v` (0..1)? */
export function lit(tile: Tile, x: number, y: number, v: number): boolean {
  return v > tile.t[(y % tile.h) * tile.w + (x % tile.w)]
}
