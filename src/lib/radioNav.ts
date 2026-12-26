/** Index a radio group should move to for an arrow/Home/End key, or null when the key is not ours. Skips disabled radios. */
export function nextRadioIndex(current: number, key: string, count: number, isDisabled: (i: number) => boolean = () => false): number | null {
  if (count <= 0) return null
  let step = 0
  let from = current
  if (key === 'ArrowRight' || key === 'ArrowDown') step = 1
  else if (key === 'ArrowLeft' || key === 'ArrowUp') step = -1
  else if (key === 'Home') (from = -1), (step = 1)
  else if (key === 'End') (from = count), (step = -1)
  else return null
  for (let n = 1; n <= count; n++) {
    const i = (((from + step * n) % count) + count) % count
    if (!isDisabled(i)) return i
  }
  return null
}
