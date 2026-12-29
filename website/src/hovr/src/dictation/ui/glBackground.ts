/**
 * GPU version of the dither backgrounds (Contours, Contours fine, Ripples). The same maths as the CPU drawer in
 * background.ts, but run per pixel in a fragment shader: one draw call per frame, nothing allocated per frame, and the
 * dither matrix is a tiny texture. The result is copied into the caller's 2D canvas, so the components stay unchanged.
 *
 * Error diffusion (Atkinson) is sequential and cannot run in a shader, so it keeps using the CPU drawer.
 */
import type { Background, DitherMethod } from '../../../shared/dictation/settings'
import { tileFor } from './dither'
import type { RGB } from './palette'
import { RING_DRIP, RING_GAP, RING_LIFE, RING_SPEED } from './rippleTiming'

export interface GlDrawOptions {
  w: number
  h: number
  t: number
  level: number
  color: RGB
  intensity: number
  dither: DitherMethod
  kind: Background
  pattern: number
  tone: number
}

export interface GlBackground {
  /** Draws into `ctx` (replacing its contents). Returns false if the GPU path is unusable; the caller then falls back. */
  draw(ctx: CanvasRenderingContext2D, o: GlDrawOptions): boolean
  reset(): void
}

const MAX_RINGS = 8

const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
precision highp int;
out vec4 o;
uniform vec2 res;        // w, h in pixels
uniform float t;
uniform float level;
uniform float pattern;
uniform int kind;        // 0 contours, 1 contours fine, 2 ripples
uniform vec3 col;        // 0..1, tone already applied
uniform float alpha;     // 0..1
uniform sampler2D tile;
uniform ivec2 tileSize;
uniform int ringCount;
uniform vec2 rings[${MAX_RINGS}]; // x = born, y = strength

float contour(float lines, float thick, float reach, float u, float v, float as) {
  float hg = 0.5 + 0.22 * sin(u * as * 0.75 + t * 0.3) + 0.2 * sin(v * 4.2 - t * 0.25 + u * 2.4) + 0.1 * sin(u * as * 2.0 - v * 3.0 + t * 0.2);
  float q = fract(hg * lines + level * 0.8);
  float band = max(0.0, 1.0 - abs(q - 0.5) / thick);
  float cd = length(vec2(u * as * 0.5, v));
  return pow(band, 0.8) * max(0.0, reach - cd * 1.05) * (0.85 + 0.35 * level) * 0.85;
}

void main() {
  // Pixel (i, j) with j = 0 at the top, like the CPU drawer.
  ivec2 ij = ivec2(int(gl_FragCoord.x), int(res.y - 0.5 - gl_FragCoord.y + 0.0));
  float i = float(ij.x);
  float j = float(ij.y);
  float as = res.x / res.y;
  float f = 0.0;
  if (kind == 2) {
    float d = length(vec2(i, j));
    float wide = sqrt(pattern);
    float gain = 0.8 + pattern * 0.5;
    float s = 0.0;
    for (int r = 0; r < ${MAX_RINGS}; r++) {
      if (r >= ringCount) break;
      float a = t - rings[r].x;
      float rad = a * ${RING_SPEED.toFixed(1)};
      float life = pow(max(0.0, 1.0 - a / ${RING_LIFE.toFixed(1)}), 1.3);
      s += max(0.0, 1.0 - abs(d - rad) / (1.5 * wide)) * life * rings[r].y;
      s += max(0.0, 1.0 - abs(d - (rad - 8.0)) / (1.1 * wide)) * life * rings[r].y * 0.4;
    }
    f = min(1.0, s * gain);
  } else {
    float reach = 1.25 + (pattern - 1.0) * 0.9;
    float u = i / (res.x - 1.0);
    float v = j / (res.y - 1.0);
    f = kind == 1 ? contour(9.0, 0.07 * pattern, reach, u, v, as) : contour(5.0, 0.09 * pattern, reach, u, v, as);
  }
  float on = clamp(f, 0.0, 1.0); // tileSize 0 = dither off: the field is the opacity
  if (tileSize.x > 0) on = (f > 0.0 && f > texelFetch(tile, ivec2(ij.x % tileSize.x, ij.y % tileSize.y), 0).r) ? 1.0 : 0.0;
  o = vec4(col * alpha * on, alpha * on); // premultiplied
}`

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type)
  if (!s) return null
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn('[dither] shader failed:', gl.getShaderInfoLog(s))
    gl.deleteShader(s)
    return null
  }
  return s
}

interface Renderer {
  render(ctx: CanvasRenderingContext2D, o: GlDrawOptions, rings: Float32Array, ringCount: number): boolean
}

/**
 * ONE WebGL context for the whole window, shared by every background (the notch, the pill, the idle notch, the preview
 * cards). A context per drawer leaked contexts as settings changed and ran into the browser's limit.
 */
let shared: Renderer | null | undefined

function createRenderer(): Renderer | null {
  if (typeof document === 'undefined') return null
  const cv = document.createElement('canvas')
  const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'low-power' })
  if (!gl) return null
  const vs = compile(gl, gl.VERTEX_SHADER, VERT)
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
  const prog = gl.createProgram()
  if (!vs || !fs || !prog) return null
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn('[dither] link failed:', gl.getProgramInfoLog(prog))
    return null
  }
  gl.useProgram(prog)

  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW) // one oversized triangle
  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

  const U = (n: string): WebGLUniformLocation | null => gl.getUniformLocation(prog, n)
  const u = { res: U('res'), t: U('t'), level: U('level'), pattern: U('pattern'), kind: U('kind'), col: U('col'), alpha: U('alpha'), tile: U('tile'), tileSize: U('tileSize'), ringCount: U('ringCount'), rings: U('rings') }

  const tex = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.uniform1i(u.tile, 0)
  let uploaded: DitherMethod | null = null
  let tileW = 1
  let tileH = 1

  let lost = false
  cv.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    lost = true
  })
  // Programs and textures died with the context: drop this renderer so the next draw builds a fresh one.
  cv.addEventListener('webglcontextrestored', () => {
    shared = undefined
  })

  return {
    render(ctx, o, rings, ringCount) {
      if (lost || gl.isContextLost()) return false
      const { w, h, t, level, kind } = o
      // Grow-only, so drawers of different sizes sharing the canvas never make it reallocate; each draws in the bottom-left w x h.
      if (cv.width < w || cv.height < h) {
        cv.width = Math.max(cv.width, w)
        cv.height = Math.max(cv.height, h)
      }
      gl.viewport(0, 0, w, h)

      if (o.dither === 'none') {
        uploaded = null
        tileW = tileH = 0
      } else if (uploaded !== o.dither) {
        const tile = tileFor(o.dither)
        const bytes = new Uint8Array(tile.t.length)
        for (let k = 0; k < bytes.length; k++) bytes[k] = Math.round(Math.min(1, Math.max(0, tile.t[k])) * 255)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, tile.w, tile.h, 0, gl.RED, gl.UNSIGNED_BYTE, bytes)
        uploaded = o.dither
        tileW = tile.w
        tileH = tile.h
      }

      gl.uniform2f(u.res, w, h)
      gl.uniform1f(u.t, t)
      gl.uniform1f(u.level, level)
      gl.uniform1f(u.pattern, o.pattern)
      gl.uniform1i(u.kind, kind === 'ripples' ? 2 : kind === 'contoursFine' ? 1 : 0)
      gl.uniform3f(u.col, (o.color[0] * o.tone) / 255, (o.color[1] * o.tone) / 255, (o.color[2] * o.tone) / 255)
      gl.uniform1f(u.alpha, Math.round((kind === 'ripples' ? 200 : 160) * Math.min(1, o.intensity)) / 255)
      gl.uniform2i(u.tileSize, tileW, tileH)
      gl.uniform1i(u.ringCount, ringCount)
      gl.uniform2fv(u.rings, rings)

      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(0, 0, w, h)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(cv, 0, cv.height - h, w, h, 0, 0, w, h)
      return true
    }
  }
}

/** A background drawer: its own ring bookkeeping, the shared GPU context for the drawing. */
export function createGlBackground(): GlBackground | null {
  if (shared === undefined) shared = createRenderer()
  if (!shared) return null

  let rings: Array<{ born: number; strength: number }> = []
  let lastPeak = -9
  let lastDrip = -9
  const ringBuf = new Float32Array(MAX_RINGS * 2)

  return {
    reset() {
      rings = []
      lastPeak = -9
      lastDrip = -9
    },
    draw(ctx, o) {
      if (o.kind === 'ripples') {
        // One ring on each voice peak plus a slow drip, same bookkeeping as the CPU drawer.
        if (o.level > 0.42 && o.t - lastPeak > RING_GAP) {
          lastPeak = o.t
          rings.push({ born: o.t, strength: 0.55 + 0.45 * o.level })
        }
        if (o.t - lastDrip > RING_DRIP) {
          lastDrip = o.t
          rings.push({ born: o.t, strength: 0.4 })
        }
        rings = rings.filter((r) => o.t - r.born < RING_LIFE)
        if (rings.length > MAX_RINGS) rings = rings.slice(-MAX_RINGS)
      }
      for (let k = 0; k < rings.length; k++) {
        ringBuf[k * 2] = rings[k].born
        ringBuf[k * 2 + 1] = rings[k].strength
      }
      // Re-read per draw: a restored context replaces `shared`; null (WebGL gone) falls back to the CPU drawer.
      if (shared === undefined) shared = createRenderer()
      return shared ? shared.render(ctx, o, ringBuf, rings.length) : false
    }
  }
}
