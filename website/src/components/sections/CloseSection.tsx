import { SectionHeading } from '../SectionHeading'
import { Presence } from '../Presence'
import { Reveal } from '../Reveal'
import { WindowsIcon } from '../WindowsIcon'
import { Logo } from '@/hovr/src/components/Logo'
import { REPO } from '@/lib/site'
import { InstallHero } from './InstallHero'
import { Faq } from '../Faq'
import { PressLink } from '../PressLink'

export const FAQ_ITEMS: { q: string; a: string }[] = [
  { q: 'Is HOVR free?', a: 'Yes. It is free and open source under the Apache License 2.0, with no account to create.' },
  { q: 'Does it change my tools’ files?', a: 'No. HOVR asks your tools’ own command lines for usage where it can, and never modifies or copies their sign-in files.' },
  { q: 'Does voice typing work offline?', a: 'Yes. Speech is turned into text on your PC, and the only network use is the one-time model download from huggingface.co.' },
  { q: 'Which voice models are there?', a: 'Parakeet Unified English (the default), Moonshine Streaming Small, Parakeet TDT v3, Whisper Small and Whisper Large v3 Turbo. You switch them in Settings.' },
  { q: 'Which tools show live limits?', a: 'Claude Code, Codex, Cursor, Antigravity, Grok and OpenCode. Muse, Pi, Fx, Devin, Droid, Copilot and Gemini CLI are detected, but have no usage source yet.' },
  { q: 'Is Windows 10 supported?', a: 'HOVR is built for Windows x64 and is tested on Windows 11. Windows 10 has not been tested.' },
  { q: 'Where does my data go?', a: 'Nowhere but the service it belongs to. The app has no telemetry, and its only other calls are a GitHub update check and an optional daily price list. This website counts visits with Google Analytics.' }
]

const FOOTER_LINKS: [string, string][] = [
  ['Limits', '#limits'],
  ['Voice', '#voice'],
  ['FAQ', '#faq'],
  ['Install', '#install'],
  ['GitHub', REPO],
  ['Changelog', `${REPO}/releases`],
  ['llms.txt', '/llms.txt']
]

const TOOL_LINKS: [string, string][] = ['Claude Code', 'Codex', 'Cursor', 'Antigravity', 'Grok', 'OpenCode'].map((t) => [t, '#tools'])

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

      <footer className="keep-dark relative overflow-hidden bg-[#000] px-6 pb-0 pt-[64px] md:pt-[88px] text-[#fff]">
        {/* White tab cut into the top edge: rounded bottom corners, black corners rounded where it meets the flat edge. */}
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-0 h-10 w-[min(1080px,calc(100%-72px))] -translate-x-1/2 rounded-b-[18px] bg-[#fff]">
          {(['right-[calc(100%-1px)]', 'left-[calc(100%-1px)]'] as const).map((side) => (
            <svg key={side} width="18" height="18" viewBox="0 0 18 18" className={`absolute top-0 ${side}`} style={side.startsWith('left') ? { transform: 'scaleX(-1)' } : undefined}>
              <path d="M0 0H18V18A18 18 0 0 0 0 0Z" fill="#fff" />
            </svg>
          ))}
        </div>
        <div className="mx-auto grid max-w-[1080px] max-md:grid-cols-3 max-md:gap-x-4 max-md:gap-y-5 md:grid-cols-[1.7fr_1fr_1fr_1fr] md:gap-8">
          <div className="max-md:col-span-3">
            <a href="#top" className="flex items-center gap-2.5 text-[16px] font-semibold">
              <Logo size={22} />
              HOVR <span className="font-normal text-[#fff]/45">for Windows</span>
            </a>
            <p className="mt-3 text-[24px] font-semibold leading-[1.1] tracking-[-0.03em]">Know your limits.<br />Speak your prompts.</p>
            <p className="mt-3 max-w-[360px] text-[14px] leading-relaxed text-[#fff]/55">A notch for your AI tool limits, plus voice typing that runs on your PC. Free and open source.</p>
            <PressLink href={downloadUrl} className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-[#fff] px-4 text-[13px] font-semibold text-[#000]">
              <WindowsIcon size={15} />
              Download for Windows
            </PressLink>
            <p className="mt-4 text-[12px] text-[#fff]/35">Apache-2.0 · v{version} · Windows x64 · no admin rights</p>
          </div>
          {[
            ['Menu', FOOTER_LINKS.slice(0, 4)],
            ['Project', FOOTER_LINKS.slice(4)],
            ['Works with', TOOL_LINKS]
          ].map(([title, links]) => (
            <nav key={title as string} aria-label={title as string}>
              <p className="text-[14px] font-medium text-[#fff]/45">{title as string}</p>
              <ul className="mt-2 space-y-1.5 text-[14px] max-md:space-y-0">
                {(links as typeof FOOTER_LINKS).map(([label, href]) => (
                  <li key={label}>
                    <a href={href} className="inline-block py-1 text-[#fff]/90 transition-colors hover:text-[#fff] max-md:flex max-md:min-h-11 max-md:items-center">{label}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div aria-hidden className="pointer-events-none mx-auto -mb-[0.2em] mt-4 md:mt-6 select-none text-center text-[clamp(7rem,24vw,19rem)] font-bold leading-[0.8] tracking-[-0.05em] text-[#fff]/[0.06]">HOVR</div>
      </footer>
    </>
  )
}
