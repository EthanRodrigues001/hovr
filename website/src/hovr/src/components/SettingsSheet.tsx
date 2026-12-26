/**
 * Settings sheet: the notch's "modal". It opens on the home cards; "All settings" is a sidebar beside one page.
 * App (providers, general, look), Dictation (its own pages) and More (updates, about).
 */
import { AudioLines, BookText, ChevronLeft, Cpu, Download, FileText, Info, Mic, Palette, PanelTop, Plug, SlidersHorizontal, X, type LucideIcon } from 'lucide-react'
import { closeNotch } from '../hooks/useNotchHover'
import { type SettingsTab, useStore } from '../store/appStore'
import { ScrollArea } from './ScrollArea'
import '../styles/settingsPages.css'
import { AboutTab } from './settings/AboutTab'
import { AppearanceTab, DictationLookTab, NotchTab } from './settings/AppearanceTab'
import { DictationModelsTab } from './settings/DictationModelsTab'
import { DictationSetup } from './settings/DictationSetup'
import { DictationOutputTab } from './settings/DictationOutputTab'
import { DictationTab } from './settings/DictationTab'
import { DictationVocabTab } from './settings/DictationVocabTab'
import { GeneralTab } from './settings/GeneralTab'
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

export function SettingsSheet() {
  const tab = useStore((s) => s.settingsTab)
  const setTab = useStore((s) => s.setSettingsTab)
  const setup = useStore((s) => s.setup)

  if (setup) return <DictationSetup />
  if (tab === 'home') return <SettingsHome />

  return (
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
  )
}
