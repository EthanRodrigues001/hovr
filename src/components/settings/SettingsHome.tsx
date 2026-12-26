/**
 * Settings home: six cards for the things people change often, two quick switches and the way into
 * every other setting. Each card does its main job in place; its corner or bottom bar opens the full page.
 */
import { useState } from 'react'
import { ArrowRight, ArrowUpRight, Ban, ChevronRight, Download, SlidersHorizontal, X } from 'lucide-react'
import type { DictationMode } from '../../../shared/dictation/controller'
import { formatBytes } from '../../../shared/dictation/models'
import { parseVocabularyEntry } from '../../../shared/dictation/postprocess'
import type { Accent, Background, NotchAnimation } from '../../../shared/dictation/settings'
import { ACCENT_HEX } from '../../dictation/ui/palette'
import { closeNotch } from '../../hooks/useNotchHover'
import { useStore } from '../../store/appStore'
import { DICT_NOTCH, DictationNotch } from '../DictationNotch'
import { DictationPill } from '../DictationPill'
import { Logo } from '../Logo'
import { CollapsedPill, useChips } from '../Notch'
import { ProviderLogo } from '../ProviderLogo'
import { useFakeVoice, useReplayWords } from './AppearanceTab'
import { useDictationSettings, useMicrophones, useModels, useStatus } from './dictationHooks'
import '../../styles/settingsHome.css'

const ANIMS: readonly NotchAnimation[] = ['bolt', 'arc', 'silk', 'strands', 'dotscope']
const PATTERNS: ReadonlyArray<{ id: Background; label: string; path: string }> = [
  { id: 'contours', label: 'Contours', path: 'M3 9c4-6 8 4 12 0s5-2 6-1M3 15c4-6 8 4 12 0s5-2 6-1' },
  { id: 'contoursFine', label: 'Fine contours', path: 'M3 7c4-4 8 3 12 0s5-1 6-1M3 12c4-4 8 3 12 0s5-1 6-1M3 17c4-4 8 3 12 0s5-1 6-1' },
  { id: 'ripples', label: 'Ripples', path: 'M12 10a2 2 0 100 4 2 2 0 000-4zM12 6.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM12 3a9 9 0 100 18 9 9 0 000-18z' }
]
const PRESS: Record<DictationMode, { label: string; next: DictationMode }> = {
  'hold-or-tap': { label: 'Hold or tap', next: 'hold' },
  hold: { label: 'Hold only', next: 'toggle' },
  toggle: { label: 'Tap only', next: 'hold-or-tap' }
}
const WAVE = [4, 6, 10, 7, 16, 11, 24, 15, 32, 19, 38, 22, 38, 19, 32, 15, 24, 11, 16, 7, 10, 6, 4]

function ProvidersCard() {
  const providers = useStore((s) => s.providers)
  const disabled = useStore((s) => s.settings.disabledProviders)
  const style = useStore((s) => s.settings.collapsedStyle)
  const patch = useStore((s) => s.patchSettings)
  const setTab = useStore((s) => s.setSettingsTab)
  const chips = useChips()
  // Installed first, so the ones that can be switched are never scrolled out of sight.
  const list = providers.filter((p) => p.supportsLimits).sort((a, b) => Number(b.installed) - Number(a.installed))
  const [notchW, setNotchW] = useState(96)
  return (
    <section className="hm-card hm-providers" aria-label="Providers">
      <div className="hm-notch hm-chips" style={{ width: notchW + 20 }}>
        <CollapsedPill chips={chips} style={style} onWidth={setNotchW} />
      </div>
      <div className="hm-dock">
        {providers.length === 0 && <span className="hm-dim">Looking for your tools…</span>}
        {list.map((p) => {
          const on = p.installed && !disabled.includes(p.id)
          return (
            <button
              key={p.id}
              type="button"
              className={`hm-logo ${on ? 'on' : ''}`}
              disabled={!p.installed}
              aria-pressed={on}
              aria-label={p.label}
              title={p.installed ? p.label : `${p.label}: not installed`}
              onClick={() => void patch({ disabledProviders: on ? [...disabled, p.id] : disabled.filter((id) => id !== p.id) })}
            >
              <ProviderLogo id={p.id} size={22} />
            </button>
          )
        })}
      </div>
      <button type="button" className="hm-tab" onClick={() => setTab('providers')}>
        <SlidersHorizontal size={14} />
        Providers
      </button>
    </section>
  )
}

function AppearanceCard() {
  const { d, set } = useDictationSettings()
  const reduceMotion = useStore((s) => s.settings.reduceMotion)
  const setTab = useStore((s) => s.setSettingsTab)
  useFakeVoice()
  const words = useReplayWords(0)
  return (
    <section className="hm-card hm-look" aria-label="Appearance">
      <button
        type="button"
        className="hm-notch"
        style={{ width: DICT_NOTCH.width, height: DICT_NOTCH.height }}
        title="Tap to change the animation"
        aria-label="Change the animation"
        onClick={() => set({ notchAnimation: ANIMS[(ANIMS.indexOf(d.notchAnimation) + 1) % ANIMS.length] })}
      >
        <DictationNotch mode="recording" look={d} reduceMotion={reduceMotion} />
      </button>
      <button type="button" className="hm-round hm-corner" title="Appearance" aria-label="Appearance settings" onClick={() => setTab('appearance')}>
        <ArrowUpRight size={15} />
      </button>
      <div className="hm-pill">
        <DictationPill words={words} layout={d.pillLayout} background={d.pillBackground} look={d} reduceMotion={reduceMotion} />
      </div>
      <div className="hm-bar hm-swatches">
        <div>
          {(Object.keys(ACCENT_HEX) as Accent[]).map((a) => (
            <button key={a} type="button" className={`hm-dot ${d.accent === a ? 'on' : ''}`} style={{ background: ACCENT_HEX[a], color: ACCENT_HEX[a] }} aria-label={a} aria-pressed={d.accent === a} onClick={() => set({ accent: a })} />
          ))}
        </div>
        <div>
          <button type="button" className={`hm-pat ${d.notchBackground === 'none' ? 'on' : ''}`} title="No pattern" aria-label="No pattern" onClick={() => set({ notchBackground: 'none', pillBackground: 'none' })}>
            <Ban size={15} />
          </button>
          {PATTERNS.map((p) => (
            <button key={p.id} type="button" className={`hm-pat ${d.notchBackground === p.id ? 'on' : ''}`} title={p.label} aria-label={p.label} onClick={() => set({ notchBackground: p.id, pillBackground: p.id })}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                <path d={p.path} />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

function VoiceCard() {
  const { d, set } = useDictationSettings()
  const setTab = useStore((s) => s.setSettingsTab)
  const startSetup = useStore((s) => s.startSetup)
  const status = useStatus()
  const mics = useMicrophones()
  const { models } = useModels()
  const hasModel = models.some((m) => m.id === d.modelId && m.quants.some((q) => q.install === 'installed'))
  const turnOn = (): void => (hasModel ? set({ enabled: true }) : startSetup())
  const keys = d.shortcut.split('+').map((k) => (k === 'Control' ? 'Ctrl' : k))
  const micList = [{ id: '', label: 'System default' }, ...mics]
  const mic = Math.max(0, micList.findIndex((m) => m.id === d.microphoneId))
  return (
    <section className="hm-card hm-voice" aria-label="Voice typing">
      <div className="hm-onoff" role="group" aria-label="Voice typing">
        <button type="button" className={d.enabled ? '' : 'on'} aria-pressed={!d.enabled} onClick={() => set({ enabled: false })}>
          Off
        </button>
        <button type="button" className={d.enabled ? 'on' : ''} aria-pressed={d.enabled} onClick={turnOn}>
          On
        </button>
      </div>
      {d.enabled ? (
        <>
          <button type="button" className="hm-keys" title="Change the shortcut" onClick={() => setTab('dictation')}>
            {keys.map((k, i) => (
              <span key={k} className="hm-keywrap">
                {i > 0 && <i>+</i>}
                <kbd>{k}</kbd>
              </span>
            ))}
          </button>
          {status?.problem && <p className="hm-problem">{status.problem}</p>}
          <div className="hm-tiles">
            <button type="button" onClick={() => set({ mode: PRESS[d.mode].next })}>
              <small>Press</small>
              <b>{PRESS[d.mode].label}</b>
            </button>
            <button type="button" onClick={() => set({ microphoneId: micList[(mic + 1) % micList.length].id })}>
              <small>Microphone</small>
              <b title={micList[mic].label}>{micList[mic].label}</b>
            </button>
            <button type="button" className="hm-more" title="More voice settings" aria-label="More voice settings" onClick={() => setTab('dictation-output')}>
              ⋯
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="hm-offv">
            <span className="hm-wave" aria-hidden>
              {WAVE.map((h, i) => (
                <u key={i} style={{ height: h }} />
              ))}
            </span>
            <b>Talk instead of typing</b>
            <small>
              Hold {keys.join(' + ')} in any app.
              <br />
              Your voice stays on this PC.
            </small>
          </div>
          <button type="button" className="hm-turn" onClick={turnOn}>
            {d.setupDone ? 'Turn on voice typing' : 'Set up, 2 minutes'}
          </button>
        </>
      )}
    </section>
  )
}

function ModelCard() {
  const { d } = useDictationSettings()
  const setTab = useStore((s) => s.setSettingsTab)
  const { models } = useModels()
  const model = models.find((m) => m.id === d.modelId)
  const installed = !!model?.quants.some((q) => q.install === 'installed')
  const q = model?.quants.find((x) => x.quant === model.recommendedQuant) ?? model?.quants[0]
  const others = models.filter((m) => m.id !== d.modelId)
  const short = model?.name.split(' ')[0] ?? ''
  const languages = model ? (model.languages.length === 1 ? (model.languages[0] === 'en' ? 'English' : model.languages[0].toUpperCase()) : `${model.languages.length} languages`) : ''
  return (
    <section className="hm-card hm-model" aria-label="Voice model">
      <span className="hm-lab">Voice Model</span>
      <div className="hm-hero">
        <b className={installed ? '' : 'none'}>{!models.length ? '…' : installed ? short : 'No model yet'}</b>
        <div className="hm-tags">
          {q && <span>{formatBytes(q.size)}</span>}
          {languages && <span>{languages}</span>}
        </div>
      </div>
      <button type="button" className="hm-bar hm-open" onClick={() => setTab('dictation-models')}>
        {installed ? (
          <>
            <Stack names={others.map((m) => m.name)} />
            {others.length} more {others.length === 1 ? 'model' : 'models'}
          </>
        ) : (
          <>
            <Download size={16} />
            {short ? `Download ${short}` : 'Choose a model'}
          </>
        )}
        <ChevronRight size={16} className="hm-end" />
      </button>
    </section>
  )
}

function Stack({ names }: { names: string[] }) {
  return (
    <span className="hm-stack" aria-hidden>
      {names.slice(0, 3).map((n, i) => (
        <u key={i}>{n.charAt(0)}</u>
      ))}
    </span>
  )
}

function WordsCard() {
  const { d } = useDictationSettings()
  const setTab = useStore((s) => s.setSettingsTab)
  const terms = d.vocabulary.map((line) => parseVocabularyEntry(line).term)
  const empty = terms.length === 0
  const source = empty ? ['Names', 'Brands', 'People', 'Places', 'Slang'] : terms
  // Three rows of four, repeating the list when it is short; the lit word is the newest.
  const row = (from: number): string[] => Array.from({ length: 4 }, (_, i) => source[(from + i) % source.length])
  const mid = [source[(2 * source.length - 2) % source.length], source[source.length - 1], source[0], source[1 % source.length]]
  return (
    <section className={`hm-card hm-words ${empty ? 'none' : ''}`} aria-label="My words">
      <span className="hm-lab">My Words</span>
      <div className="hm-wall" aria-hidden>
        <div className="s">{row(1).map((w, i) => <span key={i}>{w}</span>)}</div>
        <div className="m">{mid.map((w, i) => <span key={i}>{w}</span>)}</div>
        <div className="s">{row(3).map((w, i) => <span key={i}>{w}</span>)}</div>
      </div>
      {empty && <p>Teach it the names it gets wrong.</p>}
      <button type="button" className="hm-bar hm-open" onClick={() => setTab('dictation-vocab')}>
        {empty ? (
          'Add your first word'
        ) : (
          <>
            <Stack names={terms.slice(-3).reverse()} />
            {terms.length} {terms.length === 1 ? 'word' : 'words'}
          </>
        )}
        <ChevronRight size={16} className="hm-end" />
      </button>
    </section>
  )
}

function AppCard() {
  const version = useStore((s) => s.version)
  const update = useStore((s) => s.updateStatus)
  const installUpdate = useStore((s) => s.installUpdate)
  const setTab = useStore((s) => s.setSettingsTab)
  return (
    <section className="hm-card hm-app" aria-label="About hovr">
      <button type="button" className="hm-appmain" onClick={() => setTab('about')}>
        <Logo size={48} />
        <b>hovr</b>
        <small>{version}</small>
      </button>
      {update.phase === 'ready' ? (
        <button type="button" className="hm-update" onClick={() => void installUpdate()}>
          Restart to update
        </button>
      ) : (
        <ChevronRight size={22} className="hm-end" aria-hidden />
      )}
    </section>
  )
}

function Quick({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={`hm-quick ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
      {label}
      <u aria-hidden />
    </button>
  )
}

export function SettingsHome() {
  const settings = useStore((s) => s.settings)
  const patch = useStore((s) => s.patchSettings)
  const setTab = useStore((s) => s.setSettingsTab)
  return (
    <div className="layer hm">
      <header className="hm-head">
        <h2>Settings</h2>
        <button type="button" className="hm-round" onClick={closeNotch} title="Close" aria-label="Close">
          <X size={14} />
        </button>
      </header>
      <div className="hm-grid">
        <div>
          <ProvidersCard />
          <VoiceCard />
          <AppCard />
        </div>
        <div>
          <AppearanceCard />
          <ModelCard />
          <WordsCard />
        </div>
      </div>
      <footer className="hm-foot">
        <Quick label="Start with Windows" on={settings.launchAtLogin} onChange={(launchAtLogin) => void patch({ launchAtLogin })} />
        <Quick label="Limit warnings" on={settings.notifications} onChange={(notifications) => void patch({ notifications })} />
        <button type="button" className="hm-all" onClick={() => setTab('general')}>
          All settings
          <ArrowRight size={14} />
        </button>
      </footer>
    </div>
  )
}
