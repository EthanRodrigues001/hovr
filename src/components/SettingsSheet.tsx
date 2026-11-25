/**
 * Settings sheet: the notch's "modal". A grouped sidebar on the left, content on the right.
 * App (providers, general, look), Dictation (its own pages) and More (updates, about).
 */
import { ArrowLeft, BookText, Cpu, Download, FileText, Info, Mic, Palette, Plug, SlidersHorizontal, X, type LucideIcon } from 'lucide-react'
import { closeNotch } from '../hooks/useNotchHover'
import { type SettingsTab, useStore } from '../store/appStore'
import { ScrollArea } from './ScrollArea'
import { AboutTab } from './settings/AboutTab'
import { AppearanceTab } from './settings/AppearanceTab'
import { DictationModelsTab } from './settings/DictationModelsTab'
import { DictationSetup } from './settings/DictationSetup'
import { DictationOutputTab } from './settings/DictationOutputTab'
import { DictationTab } from './settings/DictationTab'
import { DictationVocabTab } from './settings/DictationVocabTab'
import { GeneralTab } from './settings/GeneralTab'
import { ProvidersTab } from './settings/ProvidersTab'
import { UpdatesTab } from './settings/UpdatesTab'

const GROUPS: ReadonlyArray<{ title: string; tabs: ReadonlyArray<{ id: SettingsTab; label: string; Icon: LucideIcon }> }> = [
  {
    title: 'App',
    tabs: [
      { id: 'providers', label: 'Providers', Icon: Plug },
      { id: 'general', label: 'General', Icon: SlidersHorizontal },
      { id: 'appearance', label: 'Appearance', Icon: Palette }
    ]
  },
  {
    title: 'Dictation',
    tabs: [
      { id: 'dictation', label: 'General', Icon: Mic },
      { id: 'dictation-models', label: 'Models', Icon: Cpu },
      { id: 'dictation-vocab', label: 'Vocabulary', Icon: BookText },
      { id: 'dictation-output', label: 'Output', Icon: FileText }
    ]
  },
  {
    title: 'More',
    tabs: [
      { id: 'updates', label: 'Updates', Icon: Download },
      { id: 'about', label: 'About', Icon: Info }
    ]
  }
]

export function SettingsSheet() {
  const tab = useStore((s) => s.settingsTab)
  const setTab = useStore((s) => s.setSettingsTab)
  const showUsage = useStore((s) => s.showUsage)
  const setup = useStore((s) => s.setup)

  if (setup) return <DictationSetup />

  return (
    <div className="layer sheet">
      <nav className="sheet-nav">
        <button className="back-btn" onClick={showUsage}>
          <ArrowLeft size={14} />
          Usage
        </button>
        {GROUPS.map((g) => (
          <div key={g.title} className="nav-group">
            <div className="nav-title">{g.title}</div>
            {g.tabs.map(({ id, label, Icon }) => (
              <button key={id} className={`tab ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="sheet-main">
        <button className="icon-btn sheet-close" onClick={closeNotch} title="Close" aria-label="Close">
          <X size={15} />
        </button>
        <ScrollArea className="sheet-scroll" wrapClass="sa-fill">
          {tab === 'providers' && <ProvidersTab />}
          {tab === 'general' && <GeneralTab />}
          {tab === 'dictation' && <DictationTab />}
          {tab === 'dictation-models' && <DictationModelsTab />}
          {tab === 'dictation-vocab' && <DictationVocabTab />}
          {tab === 'dictation-output' && <DictationOutputTab />}
          {tab === 'appearance' && <AppearanceTab />}
          {tab === 'updates' && <UpdatesTab />}
          {tab === 'about' && <AboutTab />}
        </ScrollArea>
      </div>
    </div>
  )
}
