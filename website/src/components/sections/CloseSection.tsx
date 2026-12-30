import { SectionHeading } from '../SectionHeading'
import { Presence } from '../Presence'
import { Reveal } from '../Reveal'
import { Footer } from '../Footer'
import { InstallHero } from './InstallHero'
import { Faq } from '../Faq'

export const FAQ_ITEMS: { q: string; a: string }[] = [
  { q: 'Is HOVR free?', a: 'Yes. It is free and open source under the Apache License 2.0, with no account to create.' },
  { q: 'Does it change my tools’ files?', a: 'No. HOVR asks your tools’ own command lines for usage where it can, and never modifies or copies their sign-in files.' },
  { q: 'Does voice typing work offline?', a: 'Yes. Speech is turned into text on your PC, and the only network use is the one-time model download from huggingface.co.' },
  { q: 'Which voice models are there?', a: 'Parakeet Unified English (the default), Moonshine Streaming Small, Parakeet TDT v3, Whisper Small and Whisper Large v3 Turbo. You switch them in Settings.' },
  { q: 'Which tools show live limits?', a: 'Claude Code, Codex, Cursor, Antigravity, Grok and OpenCode. Muse, Pi, Fx, Devin, Droid, Copilot and Gemini CLI are detected, but have no usage source yet.' },
  { q: 'Is Windows 10 supported?', a: 'HOVR is built for Windows x64 and is tested on Windows 11. Windows 10 has not been tested.' },
  { q: 'Where does my data go?', a: 'Nowhere but the service it belongs to. The app has no telemetry, and its only other calls are a GitHub update check and an optional daily price list. This website counts visits with Google Analytics.' }
]

/** Privacy, install, FAQ, closing call to action and footer. */
export function CloseSection({ version, downloadUrl, sizeMb }: { version: string; downloadUrl: string; releasePage?: string; sizeMb: number | null }) {
  const wrap = 'relative mx-auto w-full max-w-[1120px] scroll-mt-24 px-5 py-6 md:py-8'
  return (
    <>
      <section id="install" className={wrap}>
        <Presence>
          <InstallHero version={version} downloadUrl={downloadUrl} sizeMb={sizeMb} />
        </Presence>
      </section>

      <section id="faq" className={wrap + " pb-2 md:pb-10"}>
<Presence>
<div className="mx-auto max-w-[680px]">
        <SectionHeading title="Quick answers." text="Cost, privacy, voice models and supported tools." align="center" />
        <Reveal className="mt-4">
          <Faq items={FAQ_ITEMS} />
        </Reveal>
      </div>
</Presence>
</section>

      <Footer version={version} downloadUrl={downloadUrl} />
    </>
  )
}
