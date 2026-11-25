// Builds THIRD_PARTY_NOTICES.md (repo root + resources/, which ships in the installer)
// from the licence files that come with the dictation engine. Run: node scripts/gen-notices.cjs
const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '..')
const nm = path.join(root, 'node_modules')
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n').trim()
const native = path.join(nm, '@transcribe-cpp', 'win32-x64-cpu-vulkan', 'licenses')

const sections = [
  ['transcribe.cpp and the transcribe-cpp npm package (MIT)', 'Speech-to-text engine used by Dictation. https://github.com/handy-computer/transcribe.cpp', path.join(nm, 'transcribe-cpp', 'LICENSE')],
  ['ggml (MIT)', 'Tensor library inside the engine (ggml*.dll).', path.join(native, 'LICENSE.ggml')],
  ['Silero VAD (MIT)', 'Voice activity detection used by the engine.', path.join(native, 'LICENSE.silero_vad')],
  ['miniz', 'Compression library inside the engine.', path.join(native, 'LICENSE.miniz')]
]

let out = `# Third-party notices

HOVR itself is Apache-2.0 (see LICENSE). Dictation is built on the open-source software and models below.
Everything runs on your PC: audio is never sent anywhere and is not kept.

## Speech models (downloaded on demand, not bundled)

Models are fetched from Hugging Face when you choose them in Settings > Dictation > Models. Each keeps its own licence.

| Model | Licence | Credit |
|---|---|---|
| Parakeet Unified English 0.6B, Parakeet TDT 0.6B v3 | CC BY 4.0 | (c) NVIDIA. GGUF conversions by handy-computer. https://creativecommons.org/licenses/by/4.0/ |
| Whisper Large v3 Turbo, Whisper Small | Apache-2.0 | (c) OpenAI. GGUF conversions by handy-computer. |
| Moonshine Streaming Small | MIT | (c) Moonshine AI. GGUF conversion by handy-computer. |

Changes to the CC BY 4.0 models: converted to GGUF and quantised (Q8_0 / Q5_K_M / Q4_K_M).

## Ideas and data

The model catalog (pinned revisions, sizes, checksums) is adapted from the MIT-licensed @handy-computer/models.
Dictation behaviour was informed by Hex (MIT, (c) 2026 Christopher Langton) and Handy (MIT). No code was copied. The names and logos of those projects are not used.

## Bundled libraries

`
for (const [title, blurb, file] of sections) {
  out += `### ${title}\n\n${blurb}\n\n\`\`\`text\n${read(file)}\n\`\`\`\n\n`
}
out += `### Other npm packages

React, Electron, electron-updater, koffi, sql.js, recharts, motion, gsap, lucide-react (ISC), Radix UI and the rest of the production
dependencies in package.json are under MIT, ISC, BSD or Apache-2.0 licences. Their full texts ship in node_modules and in the Electron
distribution (LICENSES.chromium.html, LICENSE.electron.txt).
`

fs.writeFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), out)
fs.mkdirSync(path.join(root, 'resources'), { recursive: true })
fs.writeFileSync(path.join(root, 'resources', 'THIRD_PARTY_NOTICES.md'), out)
console.log('wrote THIRD_PARTY_NOTICES.md', out.length, 'bytes')
