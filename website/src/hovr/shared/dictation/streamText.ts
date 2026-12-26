/**
 * Grey/white split for live dictation text.
 *
 * The engine's own committed/tentative split is not usable (spike round 4: it commits at once,
 * or never). We keep the last few raw hypotheses (`stream.text.full`) and build our own:
 *  - a word is FINAL (white) once it is the same word at the same position in the last
 *    `agree` hypotheses, and is not one of the newest `holdBack` words;
 *  - everything after that is TENTATIVE (grey).
 * Finalized text only ever grows (append-only), so the pill never flickers backwards.
 */

export interface LiveText {
  /** White: stable, append-only. */
  final: string
  /** Grey: may still change. */
  tentative: string
}

export interface StreamTextOptions {
  /** How many consecutive hypotheses must agree on a word. */
  agree?: number
  /** The newest N words always stay grey while the stream is live. */
  holdBack?: number
}

const words = (t: string): string[] => t.trim().split(/\s+/).filter(Boolean)

export class StreamTextTracker {
  private history: string[][] = []
  private finalWords: string[] = []
  private readonly agree: number
  private readonly holdBack: number

  constructor(opts: StreamTextOptions = {}) {
    this.agree = Math.max(1, opts.agree ?? 2)
    this.holdBack = Math.max(0, opts.holdBack ?? 1)
  }

  /** Feed the latest full hypothesis; returns the current white/grey split. */
  update(full: string): LiveText {
    const w = words(full)
    this.history.push(w)
    if (this.history.length > this.agree) this.history.shift()
    this.promote(w)
    return this.split(w)
  }

  /** The stream ended: everything becomes final. */
  finish(full: string): LiveText {
    const w = words(full)
    this.finalWords = w
    this.history = []
    return { final: w.join(' '), tentative: '' }
  }

  reset(): void {
    this.history = []
    this.finalWords = []
  }

  private promote(current: string[]): void {
    if (this.history.length < this.agree) return
    const limit = Math.max(0, current.length - this.holdBack)
    let i = this.finalWords.length
    while (i < limit && this.history.every((h) => h[i] !== undefined && h[i] === current[i])) {
      this.finalWords.push(current[i])
      i++
    }
  }

  private split(current: string[]): LiveText {
    // Words already promoted stay white even if the hypothesis later disagrees with them.
    const n = this.finalWords.length
    const rest = current.slice(n)
    return { final: this.finalWords.join(' '), tentative: rest.join(' ') }
  }
}
