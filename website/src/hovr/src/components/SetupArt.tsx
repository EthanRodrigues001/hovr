/** The setup window's decoration: the website's dithered waves and hand-drawn arrows. */
import { useEffect, useRef } from 'react'

const SIZE = 270
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

export function Waves({ still }: { still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cx = ref.current?.getContext('2d')
    if (!cx) return
    const img = cx.createImageData(SIZE, SIZE)
    const draw = (z: number): void => {
      for (let y = 0; y < SIZE; y++)
        for (let x = 0; x < SIZE; x++) {
          const v = y + 17 * Math.sin(x / 29 + z + y / 53) + 8 * Math.sin(x / 13 - z * 0.7)
          const r = Math.pow(0.5 + 0.5 * Math.sin(v / 8.5), 6)
          const c = r > (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16 ? Math.round(30 + r * 90) : 9
          const i = (y * SIZE + x) * 4
          img.data[i] = img.data[i + 1] = c
          img.data[i + 2] = c + 2
          img.data[i + 3] = 255
        }
      cx.putImageData(img, 0, 0)
    }
    draw(0)
    if (still) return
    let t = 0
    const timer = window.setInterval(() => draw((t += 2) / 55), 160)
    return () => window.clearInterval(timer)
  }, [still])
  return <canvas ref={ref} className="ob-waves" width={SIZE} height={SIZE} aria-hidden />
}

type Pt = [number, number]
/** Window coordinates (880x560): note, its position, then the stroke's start, two control points and tip. */
const ARROWS: Record<string, [string, Pt, Pt, Pt, Pt, Pt]> = {
  open: ['your limits, live', [470, 452], [560, 428], [590, 400], [520, 398], [548, 350]],
  voice: ['or just talk', [640, 452], [700, 428], [744, 404], [712, 380], [668, 358]],
  model: ['already on your PC', [640, 72], [700, 84], [760, 92], [772, 112], [746, 138]],
  tools: ['found on its own', [688, 112], [748, 124], [808, 132], [820, 152], [794, 178]],
  download: ['grab a coffee', [720, 462], [748, 438], [790, 400], [780, 350], [718, 328]],
  failed: ['nothing is lost', [720, 462], [748, 438], [790, 400], [780, 350], [718, 328]],
  mic: ['this one hears you', [590, 462], [670, 438], [712, 400], [660, 370], [706, 340]],
  blocked: ['flip this one', [660, 176], [720, 190], [760, 196], [790, 230], [785, 258]],
  try: ['your words show up here', [520, 110], [640, 122], [690, 132], [700, 170], [660, 214]],
  done: ['it lives up here', [690, 150], [744, 124], [760, 88], [762, 48], [732, 28]]
}

export function Doodle({ at, lift = 0 }: { at: string | null; lift?: number }) {
  const a = at ? ARROWS[at] : undefined
  if (!a) return null
  const [text, [x, y], start, c1, c2, tip] = a
  const angle = Math.atan2(tip[1] - c2[1], tip[0] - c2[0])
  const wing = (d: number): string => `${(tip[0] - 13 * Math.cos(angle + d)).toFixed(1)} ${(tip[1] - 13 * Math.sin(angle + d)).toFixed(1)}`
  return (
    <svg key={at} className="ob-doodle" viewBox="0 0 880 560" style={lift ? { transform: `translateY(${-lift}px)` } : undefined} aria-hidden>
      <text x={x} y={y} transform={`rotate(-4 ${x} ${y})`}>
        {text}
      </text>
      <path pathLength={1} d={`M${start}C${c1} ${c2} ${tip}`} />
      <path pathLength={1} d={`M${wing(0.6)}L${tip}L${wing(-0.6)}`} />
    </svg>
  )
}
