/** Where a point sits between the tools' centres `xs`: blend tool i into tool i+1 by k (eased, flat past both ends). */
export function blendAt(x: number, xs: number[]): { i: number; j: number; k: number } {
  const last = xs.length - 1
  if (last < 1 || x <= xs[0]) return { i: 0, j: 0, k: 0 }
  if (x >= xs[last]) return { i: last, j: last, k: 0 }
  let i = 0
  while (x > xs[i + 1]) i++
  const t = (x - xs[i]) / (xs[i + 1] - xs[i])
  return { i, j: i + 1, k: t * t * (3 - 2 * t) }
}
