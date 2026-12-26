/** Plain-language versions of dictation errors. Pure, so they can be unit-tested. */

/** Turns a raw download error (URLs, errno codes, HTTP lines) into one short sentence a person can act on. */
export function describeDownloadError(err: string | undefined | null): string {
  const e = (err ?? '').trim()
  if (/hash|checksum|sha-?\d*|mismatch|corrupt/i.test(e)) return 'The downloaded file was damaged. Try again.'
  if (/ENOSPC|no space|disk full|not enough (disk )?space/i.test(e)) return 'Not enough disk space for this model. Free some space and try again.'
  if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENETUNREACH|network|offline|fetch failed|timed? ?out|socket/i.test(e)) return 'Couldn’t reach the download server. Check your internet connection and try again.'
  if (/\b(404|403|401|410)\b|not found|forbidden|blocked/i.test(e)) return 'The download server refused the file, or a firewall is blocking it. Try again later.'
  if (/\b5\d\d\b/.test(e)) return 'The download server had a problem. Try again in a few minutes.'
  return 'The download failed. Try again.'
}

/** Shortens text to at most `max` characters, cutting at a word boundary and adding an ellipsis. */
export function truncateAtWord(text: string, max: number): string {
  const s = text.replace(/\s+/g, ' ').trim()
  if (s.length <= max) return s
  const cut = s.slice(0, Math.max(1, max - 1))
  const space = cut.lastIndexOf(' ')
  const head = space > max * 0.4 ? cut.slice(0, space) : cut
  return `${head.replace(/[\s,.;:!?-]+$/, '')}…`
}
