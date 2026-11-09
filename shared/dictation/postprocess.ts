/**
 * Transcript clean-up after the speech engine. Pure and total: any problem returns the text unchanged,
 * a successful transcript is never thrown away.
 *
 *  - Vocabulary: the model hears "Hover" for "hovr". Each word (and runs of 2-3 words) is compared with the
 *    user's vocabulary by edit distance and sound; close matches are replaced with the user's spelling.
 *  - Fillers: "um", "uh"... removed, English models only (an unknown language is never touched).
 */

// ---- vocabulary --------------------------------------------------------------------------------------

/** Lower-case letters and digits only: "Claude Code!" -> "claudecode". */
export function normalizeKey(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (a.length === 0) return b.length
  if (b.length === 0) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

/** American Soundex of the letters in `s` ('' when there are none). */
export function soundex(s: string): string {
  const letters = s.toUpperCase().replace(/[^A-Z]/g, '')
  if (!letters) return ''
  const code: Record<string, string> = {}
  for (const [digit, group] of [['1', 'BFPV'], ['2', 'CGJKQSXZ'], ['3', 'DT'], ['4', 'L'], ['5', 'MN'], ['6', 'R']]) {
    for (const ch of group) code[ch] = digit
  }
  let out = letters[0]
  let last = code[letters[0]] ?? ''
  for (let i = 1; i < letters.length && out.length < 4; i++) {
    const ch = letters[i]
    const d = code[ch] ?? ''
    if (d && d !== last) out += d
    if (ch !== 'H' && ch !== 'W') last = d
  }
  return out.padEnd(4, '0')
}

interface Entry {
  word: string
  key: string
  sound: string
  /** A "sounds like" phrase the user typed: matched exactly, never fuzzily. */
  exact?: boolean
}

/** A vocabulary line is "term" or "term | sounds like, sounds like". */
export function parseVocabularyEntry(line: string): { term: string; aliases: string[] } {
  const [term, rest = ''] = line.split('|')
  return { term: term.trim(), aliases: rest.split(',').map((a) => a.trim()).filter(Boolean) }
}

/** Edit distance allowed for a key of this length: about one edit per five characters (one per four from 8 up), at most 3. */
function allowedDistance(len: number): number {
  return Math.min(3, Math.floor(len * (len >= 8 ? 0.25 : 0.2) + 0.0001))
}

function matches(candidate: string, e: Entry): boolean {
  if (candidate === e.key) return true
  if (e.exact) return false
  if (candidate.length < 3 || e.key.length < 3) return false
  if (candidate[0] !== e.key[0]) return false
  const limit = allowedDistance(Math.max(candidate.length, e.key.length))
  if (limit === 0) return false
  return levenshtein(candidate, e.key) <= limit && soundex(candidate) === e.sound
}

const WORD_RE = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su

/** Replace near-matches of the vocabulary entries with the user's own spelling. */
export function applyVocabulary(text: string, vocabulary: readonly string[]): string {
  const entries: Entry[] = []
  for (const line of vocabulary) {
    const { term, aliases } = parseVocabularyEntry(line)
    const key = normalizeKey(term)
    if (key.length >= 2) entries.push({ word: term, key, sound: soundex(key) })
    for (const a of aliases) {
      const ak = normalizeKey(a)
      if (ak.length >= 2) entries.push({ word: term, key: ak, sound: '', exact: true })
    }
  }
  if (entries.length === 0 || !text) return text

  const tokens = text.split(/(\s+)/) // words and the whitespace between them, kept
  const wordIdx: number[] = []
  tokens.forEach((t, i) => {
    if (i % 2 === 0 && t) wordIdx.push(i)
  })

  const out = [...tokens]
  for (let w = 0; w < wordIdx.length; w++) {
    // An exact single word wins first ("kubernetes a lot" must not swallow the "a"); otherwise the longest
    // fuzzy run ("cloud code" over "cloud").
    const single = normalizeKey((WORD_RE.exec(tokens[wordIdx[w]]) as RegExpExecArray)[2])
    const exactOne = entries.some((e) => e.key === single)
    for (let n = exactOne ? 1 : Math.min(3, wordIdx.length - w); n >= 1; n--) {
      const idxs = wordIdx.slice(w, w + n)
      const parts = idxs.map((i) => WORD_RE.exec(tokens[i]) as RegExpExecArray)
      const candidate = normalizeKey(parts.map((p) => p[2]).join(''))
      const hit = entries.find((e) => matches(candidate, e))
      if (!hit) continue
      const lead = parts[0][1]
      const trail = parts[parts.length - 1][3]
      out[idxs[0]] = lead + hit.word + trail
      for (const i of idxs.slice(1)) {
        out[i] = ''
        if (out[i - 1] && /^\s+$/.test(out[i - 1])) out[i - 1] = ''
      }
      w += n - 1
      break
    }
  }
  return out.join('')
}

// ---- fillers -----------------------------------------------------------------------------------------

/** Sounds that are not words in English, so removing them cannot damage a sentence. */
const FILLER = /(^|\s)(?:u+h+m*|u+m+|e+r+m+|h+m+m+)[,.]?(?=\s|$)/giu

/** True when the model's output is known to be English (a single English language). */
export function isEnglishOnly(languages: readonly string[]): boolean {
  return languages.length === 1 && /^en($|-)/i.test(languages[0])
}

export function removeFillers(text: string): string {
  const startsUpper = /^\p{Lu}/u.test(text.trimStart())
  let out = text.replace(FILLER, '$1').replace(/\s{2,}/g, ' ')
  out = out.replace(/\s+([,.!?;:])/g, '$1').replace(/^[\s,;:]+/, '').trim()
  if (startsUpper && /^\p{Ll}/u.test(out)) out = out[0].toUpperCase() + out.slice(1)
  return out
}

// ---- entry point -------------------------------------------------------------------------------------

export interface PostProcessOptions {
  vocabulary: readonly string[]
  removeFillers: boolean
  /** Filler removal is only done when the output is known to be English. */
  english: boolean
}

export function processTranscript(text: string, o: PostProcessOptions): string {
  try {
    let out = text
    if (o.removeFillers && o.english) out = removeFillers(out)
    if (o.vocabulary.length > 0) out = applyVocabulary(out, o.vocabulary)
    return out.trim() ? out : text
  } catch {
    return text
  }
}
