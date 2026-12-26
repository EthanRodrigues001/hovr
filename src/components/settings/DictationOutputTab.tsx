/** Voice output page: what happens to the words once you stop. Every on/off setting shows itself in a small loop. */
import type { ReactNode } from 'react'
import type { PasteMethod } from '../../../shared/dictation/settings'
import { useStore } from '../../store/appStore'
import { DictationPill } from '../DictationPill'
import { Select, Switch } from '../ui'
import { useFakeVoice, useReplayWords } from './AppearanceTab'
import { useDictationSettings } from './dictationHooks'
import '../../styles/settingsVoiceOutput.css'

const PASTE: ReadonlyArray<{ value: PasteMethod; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'ctrl-v', label: 'Ctrl + V' },
  { value: 'ctrl-shift-v', label: 'Ctrl + Shift + V' }
]
const IDLE = [1, 2, 5, 15, 60].map((n) => ({ value: String(n), label: n === 60 ? '1 hour' : n === 1 ? '1 minute' : `${n} minutes` }))

function Strip({ kind, title, hint, on, onChange, children }: { kind: string; title: string; hint: string; on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <div className={`vo-strip ${kind}`}>
      <span className="vo-art" aria-hidden>
        {children}
      </span>
      <span className="vo-tx">
        <b>{title}</b>
        <small>{hint}</small>
      </span>
      <Switch checked={on} onChange={onChange} label={title} />
    </div>
  )
}

function LivePill() {
  const { d } = useDictationSettings()
  const reduceMotion = useStore((s) => s.settings.reduceMotion)
  useFakeVoice()
  const words = useReplayWords(0)
  return <DictationPill words={words} layout={d.pillLayout} background={d.pillBackground} look={d} reduceMotion={reduceMotion} />
}

const WinLogo = () => (
  <svg className="vo-win" viewBox="0 0 16 16">
    <path d="M0 0h7.5v7.5H0zM8.5 0H16v7.5H8.5zM0 8.5h7.5V16H0zM8.5 8.5H16V16H8.5z" />
  </svg>
)

function Clip({ text, when, fresh }: { text: string; when: string; fresh?: boolean }) {
  return (
    <span className={`vo-clip ${fresh ? 'fresh' : ''}`}>
      <span>{text}</span>
      <small>{when}</small>
      <svg className="dots" viewBox="0 0 16 4">
        <circle cx="2" cy="2" r="1.4" />
        <circle cx="8" cy="2" r="1.4" />
        <circle cx="14" cy="2" r="1.4" />
      </svg>
      <svg className="pin" viewBox="0 0 24 24">
        <path d="M12 17v5M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.1-1.7l-1.8-.9a2 2 0 0 1-1.1-1.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
      </svg>
    </span>
  )
}

export function DictationOutputTab() {
  const { d, set } = useDictationSettings()
  return (
    <div className="vo">
      <h2 className="vo-sr">Voice output</h2>
      <h3>Your words</h3>
      <div className="vo-panel words">
        <Strip kind="um" title="Skip um & uh" hint="Cleans them out. English only." on={d.removeFillers} onChange={(removeFillers) => set({ removeFillers })}>
          <span className="vo-field">
            <span>
              <s>um,</s>can we move the call to <s>uh,</s>Friday morning?
            </span>
          </span>
        </Strip>
        <Strip kind="ent" title="Press Enter" hint="Sends it straight away." on={d.autoSubmit} onChange={(autoSubmit) => set({ autoSubmit })}>
          <span className="vo-chat">
            <span className="in">are you close?</span>
            <span className="out">on my way, ten minutes</span>
            <span className="vo-field">
              <span className="typed">on my way, ten minutes</span>
              <kbd>↵</kbd>
            </span>
          </span>
        </Strip>
        <Strip kind="live" title="Live words" hint="A small bar while you talk." on={d.showPill} onChange={(showPill) => set({ showPill })}>
          <LivePill />
        </Strip>
      </div>

      <h3>Your clipboard</h3>
      <div className="vo-panel clips">
        <Strip kind="keep" title="Keep my clipboard" hint="What you copied is put back." on={d.restoreClipboard} onChange={(restoreClipboard) => set({ restoreClipboard })}>
          <span className="vo-field">
            <span>figma.com/design/hovr-settings-page</span>
            <span className="over">see you at the station at noon</span>
            <em>Ctrl V</em>
          </span>
        </Strip>
        <Strip kind="winv" title="Show in Win+V" hint="Never synced to the cloud." on={d.keepInHistory} onChange={(keepInHistory) => set({ keepInHistory })}>
          <span className="vo-keys">
            <kbd>
              <WinLogo />
            </kbd>
            <kbd>V</kbd>
          </span>
          <span className="vo-board">
            <span className="head">
              <b>Clipboard</b>
              <span>Clear all</span>
            </span>
            <Clip fresh text="Send the invoice to accounts" when="Just now" />
            <Clip text="The flight is at 6:40 tomorrow" when="2 minutes ago" />
            <Clip text="Book a table for four" when="10 minutes ago" />
          </span>
        </Strip>
      </div>

      <h3>Behind the scenes</h3>
      <div className="vo-list">
        <div className="vo-row">
          <span className="vo-tx">
            <b>Paste keys</b>
            <small>Leave on Auto unless an app ignores it</small>
          </span>
          <Select<PasteMethod> value={d.pasteMethod} onChange={(pasteMethod) => set({ pasteMethod })} options={PASTE} />
        </div>
        <div className="vo-row">
          <span className="vo-tx">
            <b>Free memory after</b>
            <small>Shorter saves RAM, longer starts faster</small>
          </span>
          <Select value={String(d.idleUnloadMinutes)} onChange={(v) => set({ idleUnloadMinutes: Number(v) })} options={IDLE} />
        </div>
      </div>
    </div>
  )
}
