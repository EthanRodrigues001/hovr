/** One history scan per range at a time: callers asking for a range already being scanned share that scan. */
export function createHistoryLoader<T>(fetch: (days: number) => Promise<T>): (key: string, days: number) => Promise<T> {
  const inflight = new Map<string, Promise<T>>()
  return (key, days) => {
    let p = inflight.get(key)
    if (!p) {
      p = fetch(days).finally(() => inflight.delete(key))
      inflight.set(key, p)
    }
    return p
  }
}
