'use client'

import { useEffect, useRef, useState } from 'react'
import { DitherShader } from '@/lib/dither'
import type { DitherPalette } from '@/lib/dither'

// Black to white, like the site's own themes. The dither turns the tone into these four greys.
const PALETTE = ['#050506', '#2a2a2e', '#76767d', '#ececee'] as const satisfies DitherPalette

// Fine silk ribbons that drift slowly, lit from the top centre and fading to black below: mostly dark, with thin bright lines, so the UI on top stays readable.
const FIELD = `
float field(vec2 uv, vec2 res, float t) {
  vec2 p = (uv - 0.5) * vec2(res.x / res.y, 1.0);
  float s = t * 0.02;
  float w = p.y * 2.2 + 0.5 * snoise(vec2(p.x * 0.9 + s, p.y * 0.7 - s)) + 0.12 * snoise(vec2(p.x * 2.4 - s * 1.3, p.y * 2.0 + s));
  float lines = pow(0.5 + 0.5 * sin(w * 16.0), 5.0);
  float glow = smoothstep(1.2, 0.0, length((p - vec2(0.0, 0.55)) * vec2(0.7, 1.0)));
  float tone = 0.07 + glow * 0.3 + lines * (0.12 + glow * 0.62);
  return clamp(tone, 0.0, 1.0);
}
`

/** A dithered abstract wallpaper made with the site's dither engine. Fills its positioned parent. */
export function DitherWallpaper({ className = '' }: { className?: string }) {
  // The stage is drawn at 1280px and shrunk to fit. Keep the dots about 1.5 screen pixels wide, or a small screen shows a moire of dropped pixels.
  const box = useRef<HTMLDivElement>(null)
  const [cell, setCell] = useState(2)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      if (!el.offsetWidth) return
      setCell(Math.max(2, Math.round(1.5 / (el.getBoundingClientRect().width / el.offsetWidth))))
    }
    measure()
    window.addEventListener('resize', measure)
    const io = new IntersectionObserver(measure)
    io.observe(el)
    return () => {
      window.removeEventListener('resize', measure)
      io.disconnect()
    }
  }, [])
  return (
    <div ref={box} className={`absolute inset-0 ${className}`}>
    <DitherShader
      className="absolute inset-0 size-full"
      field={FIELD}
      palette={PALETTE}
      cell={cell}
      speed={1}
      fps={24}
      stillTime={14}
      fallback={<div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 0%, #76767d 0%, #1c1c1f 40%, #05060b 80%)' }} />}
    />
    </div>
  )
}
