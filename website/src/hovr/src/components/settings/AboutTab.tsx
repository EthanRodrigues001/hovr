/** About page: what hovr is, the two promises that matter, credits, and quit. */
import { ChevronRight, FileText, Lock, Mic } from 'lucide-react'
import { edge } from '../../lib/edge'
import { useStore } from '../../store/appStore'
import { Logo } from '../Logo'
import '../../styles/settingsInfo.css'

const CREDITS: ReadonlyArray<readonly [string, string]> = [
  ['Edge-Drop', 'Apache-2.0'],
  ['T3 Code', 'MIT'],
  ['LobeHub icons', 'MIT'],
  ['transcribe.cpp', 'MIT'],
  ['ggml', 'MIT'],
  ['Silero VAD', 'MIT'],
  ['Handy model catalog', 'MIT'],
  ['Hex and Handy ideas', 'MIT'],
  ['NVIDIA Parakeet', 'CC BY 4.0'],
  ['OpenAI Whisper', 'Apache-2.0'],
  ['Moonshine', 'MIT']
]

export function AboutTab() {
  const version = useStore((s) => s.version)

  return (
    <div className="si">
      <section className="si-card">
        <div className="si-hero">
          <span className="si-mark" aria-hidden>
            <Logo size={28} />
          </span>
          <span className="si-t">
            <h2>
              HOVR <span>{version}</span>
            </h2>
            <small>Usage limits and voice typing for your AI tools</small>
          </span>
          <span className="si-open">
            Open with <kbd>Alt</kbd> <kbd>C</kbd>
          </span>
        </div>
      </section>

      <section className="si-card si-rows">
        <p>
          <Mic size={15} aria-hidden />
          Your voice is turned into text on this PC
        </p>
        <p>
          <Lock size={15} aria-hidden />
          Your sign-in files are only read, never changed
        </p>
      </section>

      <section className="si-card si-rows si-credits">
        <details>
          <summary>
            <FileText size={15} aria-hidden />
            <span>Credits and licences</span>
            <ChevronRight size={14} aria-hidden />
          </summary>
          <ul>
            {CREDITS.map(([name, licence]) => (
              <li key={name}>
                {name}
                <i>{licence}</i>
              </li>
            ))}
          </ul>
          <small>Usage comes from each tool’s private endpoints, which can change without notice. Brand marks belong to their owners.</small>
        </details>
      </section>

      <button className="si-btn si-quit" onClick={() => void edge.quitApp()}>
        Quit HOVR
      </button>
    </div>
  )
}
