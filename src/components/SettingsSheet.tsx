/**
 * Settings sheet: the notch's "modal". It opens on the home cards; "All settings" is a sidebar beside one page.
 * App (providers, general, look), Dictation (its own pages) and More (updates, about).
 */
import { AudioLines, BookText, ChevronLeft, Cpu, Download, FileText, Info, Mic, Palette, PanelTop, Plug, SlidersHorizontal, X, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { closeNotch } from '../hooks/useNotchHover'
import { type SettingsTab, useStore } from '../store/appStore'
import { ScrollArea } from './ScrollArea'
import '../styles/settingsPages.css'
import { AboutTab } from './settings/AboutTab'
import { AppearanceTab, DictationLookTab, NotchTab } from './settings/AppearanceTab'
import { DictationModelsTab } from './settings/DictationModelsTab'
import { DictationOutputTab } from './settings/DictationOutputTab'
import { DictationTab } from './settings/DictationTab'
import { DictationVocabTab } from './settings/DictationVocabTab'
import { GeneralTab } from './settings/GeneralTab'
import { PreviewRest, restTimer } from './settings/previewRest'
import { SettingsHome } from './settings/SettingsHome'
import { ProvidersTab } from './settings/ProvidersTab'
import { UpdatesTab } from './settings/UpdatesTab'

const TABS: ReadonlyArray<{ id: SettingsTab; label: string; Icon: LucideIcon }> = [
  { id: 'general', label: 'General', Icon: SlidersHorizontal },
  { id: 'providers', label: 'Providers', Icon: Plug },
  { id: 'appearance', label: 'Appearance', Icon: Palette },
  { id: 'notch', label: 'Notch', Icon: PanelTop },
  { id: 'dictation-look', label: 'Dictation look', Icon: AudioLines },
  { id: 'dictation', label: 'Voice typing', Icon: Mic },
  { id: 'dictation-output', label: 'Voice output', Icon: FileText },
  { id: 'dictation-models', label: 'Voice model', Icon: Cpu },
  { id: 'dictation-vocab', label: 'My words', Icon: BookText },
  { id: 'updates', label: 'Updates', Icon: Download },
  { id: 'about', label: 'About', Icon: Info }
]

const ACTIVITY = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'focusin'] as const

/** True once nothing has happened in Settings for a while: no input, no tab change, no changed setting. */
function usePreviewRest(): boolean {
  const [rest, setRest] = useState(false)
  useEffect(() => {
    const timer = restTimer(setRest)
    for (const e of ACTIVITY) window.addEventListener(e, timer.poke, { capture: true, passive: true })
    const off = useStore.subscribe((s, p) => {
      if (s.settings !== p.settings || s.settingsTab !== p.settingsTab) timer.poke()
    })
    return () => {
      timer.stop()
      off()
      for (const e of ACTIVITY) window.removeEventListener(e, timer.poke, { capture: true })
    }
  }, [])
  // The CSS animations are paused from settingsPages.css.
  useEffect(() => {
    document.documentElement.toggleAttribute('data-preview-rest', rest)
    return () => document.documentElement.removeAttribute('data-preview-rest')
  }, [rest])
  return rest
}

export function SettingsSheet() {
  const tab = useStore((s) => s.settingsTab)
  const setTab = useStore((s) => s.setSettingsTab)

  const rest = usePreviewRest()

  if (tab === 'home')
    return (
      <PreviewRest.Provider value={rest}>
        <SettingsHome />
      </PreviewRest.Provider>
    )

  return (
    <PreviewRest.Provider value={rest}>
    <div className="layer sheet pages">
      <header className="pages-head">
        <button onClick={() => setTab('home')} title="Back" aria-label="Back to settings">
          <ChevronLeft size={15} />
        </button>
        <h2>All settings</h2>
        <button onClick={closeNotch} title="Close" aria-label="Close">
          <X size={14} />
        </button>
      </header>
      <div className="pages-body">
        <nav className="sheet-nav">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} className={`tab ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>
              <Icon size={15} />
              {label}
            </button>
          ))}
        </nav>
        <div className="sheet-main">
        <ScrollArea className="sheet-scroll" wrapClass="sa-fill">
          {tab === 'providers' && <ProvidersTab />}
          {tab === 'general' && <GeneralTab />}
          {tab === 'dictation' && <DictationTab />}
          {tab === 'dictation-models' && <DictationModelsTab />}
          {tab === 'dictation-vocab' && <DictationVocabTab />}
          {tab === 'dictation-output' && <DictationOutputTab />}
          {tab === 'appearance' && <AppearanceTab />}
          {tab === 'notch' && <NotchTab />}
          {tab === 'dictation-look' && <DictationLookTab />}
          {tab === 'updates' && <UpdatesTab />}
          {tab === 'about' && <AboutTab />}
        </ScrollArea>
        </div>
      </div>
    </div>
    </PreviewRest.Provider>
  )
}
