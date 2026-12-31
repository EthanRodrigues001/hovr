/**
 * Renders hovr's mark and every icon size the app and installer need.
 *   node scripts/make-icons.cjs
 *
 * The mark: a screen seen at an angle. A black body (thick on the left and bottom,
 * thin on the top and right, chamfered at two corners) holds a light, slightly
 * sheared face. A rectangular notch hangs from the top edge of the face.
 * Coordinates come from tracing the reference mark.
 */
const { Resvg } = require('@resvg/resvg-js')
const { mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const root = join(__dirname, '..')

/* ---- the mark, in the reference's own coordinate space ---- */
// The silhouette and the light face, traced from the reference with potrace (scripts/markTrace.json).
const { BODY_PATH, FACE_PATH } = require('./markTrace.json')

/** The notch hangs from the top edge of the face and is sheared by the face's own lean, so it tilts with it. */
const LEAN = 0.11
const TOP = 348 // y of the face's top edge
const NOTCH = {
  // flares into the face's top edge so there is no sharp tip where it meets the rim
  d: 'M298 346V348C308 348 316 350.5 316 361V378Q316 390 328 390H428Q440 390 440 378V361C440 350.5 448 348 458 348V346Z',
  lean: LEAN,
  top: TOP
}
const shear = `matrix(1 0 ${LEAN} 1 ${-LEAN * TOP} 0)`

const VIEW = { x: 224, y: 316, size: 286 } // square window around the mark
const CANVAS = { w: 735, h: 919 }

/** Mark in `ink` on a flat background `face` (for tiles). */
function markFlat(ink, face) {
  return `<path d="${BODY_PATH}" fill="${ink}"/><path d="${FACE_PATH}" fill="${face}"/><g transform="${shear}"><path d="${NOTCH.d}" fill="${ink}"/></g>`
}

/** Mark with a transparent face, via a mask (tray, in-app, single colour). */
function markMasked(ink, id = 'cut') {
  return `<defs>
    <mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${CANVAS.w}" height="${CANVAS.h}">
      <path d="${BODY_PATH}" fill="#fff"/><path d="${FACE_PATH}" fill="#000"/>
      <g transform="${shear}"><path d="${NOTCH.d}" fill="#fff"/></g>
    </mask>
  </defs>
  <rect width="${CANVAS.w}" height="${CANVAS.h}" fill="${ink}" mask="url(#${id})"/>`
}

const cx0 = VIEW.x + VIEW.size / 2
const cy0 = VIEW.y + VIEW.size / 2
const fit = (inner, scale) => `<g transform="translate(256 256) scale(${scale}) translate(${-cx0} ${-cy0})">${inner}</g>`

const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect x="8" y="8" width="496" height="496" rx="120" fill="#e7e7e7"/>
  ${fit(markFlat('#0b0b0b', '#e7e7e7'), 1.3)}
</svg>`

const mono = (ink) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW.x} ${VIEW.y} ${VIEW.size} ${VIEW.size}" width="512" height="512">
  ${markMasked(ink)}
</svg>`

const trayMono = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  ${fit(markMasked('#ffffff'), 1.75)}
</svg>`

function png(svg, size) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng()
}

function ico(sizes, svgFor) {
  const images = sizes.map((s) => ({ s, data: png(svgFor(s), s) }))
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = 6 + images.length * 16
  const entries = images.map(({ s, data }) => {
    const e = Buffer.alloc(16)
    e.writeUInt8(s >= 256 ? 0 : s, 0)
    e.writeUInt8(s >= 256 ? 0 : s, 1)
    e.writeUInt16LE(1, 4)
    e.writeUInt16LE(32, 6)
    e.writeUInt32LE(data.length, 8)
    e.writeUInt32LE(offset, 12)
    offset += data.length
    return e
  })
  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)])
}

const out = (p) => join(root, p)
mkdirSync(out('resources/appx'), { recursive: true })

writeFileSync(out('resources/icon.png'), png(tile, 512))
writeFileSync(out('resources/icon.ico'), ico([16, 24, 32, 48, 64, 128, 256], () => tile))
writeFileSync(out('resources/toast.png'), png(tile, 256))
writeFileSync(out('resources/tray.png'), png(trayMono, 64))
for (const [name, size] of [
  ['Square150x150Logo.png', 150],
  ['Square44x44Logo.png', 44],
  ['StoreLogo.png', 50]
]) {
  writeFileSync(out(`resources/appx/${name}`), png(tile, size))
}
for (const [name, w, h] of [
  ['Wide310x150Logo.png', 310, 150],
  ['SplashScreen.png', 620, 300]
]) {
  const s = Math.round(h * 0.78)
  const wide = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="#0b0b0d"/>
    <image href="data:image/png;base64,${png(tile, s * 2).toString('base64')}" x="${(w - s) / 2}" y="${(h - s) / 2}" width="${s}" height="${s}"/>
  </svg>`
  writeFileSync(out(`resources/appx/${name}`), png(wide, w))
}

/** Installer artwork: NSIS only takes 24-bit BMPs. */
function bmp(svg, w, h) {
  const px = new Resvg(svg, { fitTo: { mode: 'width', value: w } }).render().pixels
  const rowSize = Math.ceil((w * 3) / 4) * 4
  const buf = Buffer.alloc(54 + rowSize * h)
  buf.write('BM', 0)
  buf.writeUInt32LE(buf.length, 2)
  buf.writeUInt32LE(54, 10)
  buf.writeUInt32LE(40, 14)
  buf.writeInt32LE(w, 18)
  buf.writeInt32LE(h, 22)
  buf.writeUInt16LE(1, 26)
  buf.writeUInt16LE(24, 28)
  buf.writeUInt32LE(rowSize * h, 34)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = ((h - 1 - y) * w + x) * 4
      const o = 54 + y * rowSize + x * 3
      buf[o] = px[i + 2]
      buf[o + 1] = px[i + 1]
      buf[o + 2] = px[i]
    }
  }
  return buf
}
const tileUri = `data:image/png;base64,${png(tile, 512).toString('base64')}`
const sidebar = `<svg xmlns="http://www.w3.org/2000/svg" width="164" height="314" viewBox="0 0 164 314">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#17171b"/><stop offset="1" stop-color="#0b0b0d"/></linearGradient></defs>
  <rect width="164" height="314" fill="url(#g)"/>
  <image href="${tileUri}" x="32" y="46" width="100" height="100"/>
</svg>`
const header = `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="57" viewBox="0 0 150 57">
  <rect width="150" height="57" fill="#ffffff"/>
  <image href="${tileUri}" x="92" y="5" width="47" height="47"/>
</svg>`
mkdirSync(out('resources/installer'), { recursive: true })
writeFileSync(out('resources/installer/sidebar.bmp'), bmp(sidebar, 164, 314))
writeFileSync(out('resources/installer/header.bmp'), bmp(header, 150, 57))

// README banner: the mark and the name on white.
{
  const W = 1280
  const H = 320
  const size = 190
  const s = size / VIEW.size
  const textW = 470
  const gap = 44
  const x0 = (W - (size + gap + textW)) / 2
  const y0 = (H - size) / 2
  const banner = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="28" fill="#ffffff" stroke="#e4e4e7" stroke-width="2"/>
  <g transform="translate(${x0} ${y0}) scale(${s}) translate(${-VIEW.x} ${-VIEW.y})">${markFlat('#0b0b0d', '#ffffff')}</g>
  <text x="${x0 + size + gap}" y="${H / 2 + 46}" font-family="Segoe UI, Arial, sans-serif" font-size="136" font-weight="700" letter-spacing="14" fill="#0b0b0d">HOVR</text>
</svg>`
  mkdirSync(out('.github/assets'), { recursive: true })
  writeFileSync(out('.github/assets/banner.png'), png(banner, W * 2))
}

writeFileSync(out('src/assets/logo.svg'), `${mono('#FFFFFF').replace(/\n\s*/g, '')}\n`)

// Shapes the React Logo component draws, so the app and the icon never drift apart.
writeFileSync(
  out('src/lib/markShapes.ts'),
  `/** Generated by scripts/make-icons.cjs. The hovr mark, in the reference's coordinate space. */\nexport const MARK = ${JSON.stringify(
    { BODY_PATH, FACE_PATH, NOTCH, VIEW, CANVAS },
    null,
    2
  )} as const\n`
)
console.log('icons written')
