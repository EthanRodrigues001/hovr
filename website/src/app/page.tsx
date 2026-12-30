import type { Metadata } from 'next'
import { ArrowUpRight } from 'lucide-react'
import { ContourBg } from '@/components/ContourBg'
import { HeroLaptop } from '@/components/HeroLaptop'
import { HeroTitle } from '@/components/HeroTitle'
import { NotchNav } from '@/components/NotchNav'
import { MotionProvider } from '@/components/MotionProvider'
import { PressLink } from '@/components/PressLink'
import { Gate } from '@/components/Gate'
import { WindowsIcon } from '@/components/WindowsIcon'
import { ClosedSection } from '@/components/sections/ClosedSection'
import { CloseSection, FAQ_ITEMS } from '@/components/sections/CloseSection'
import { CustomizeSection } from '@/components/sections/CustomizeSection'
import { LimitsMobile } from '@/components/sections/LimitsMobile'
import { LimitsSection } from '@/components/sections/LimitsSection'
import { ToolsSection } from '@/components/sections/ToolsSection'
import { VoiceSection } from '@/components/sections/VoiceSection'
import { getRelease } from '@/lib/release'
import { REPO, SITE_URL } from '@/lib/site'

// here and not in the layout, or every other route would inherit "/" as its canonical
export const metadata: Metadata = { alternates: { canonical: '/' } }

/** v2, built part by part. The previous site lives at /old. */
const LINKS = [
  ['Limits', '#limits'],
  ['Voice', '#voice'],
  ['Customize', '#customize'],
  ['Tools', '#tools'],
  ['Install', '#install'],
  ['FAQ', '#faq']
] as const

export default async function Home() {
  const release = await getRelease()
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: FAQ_ITEMS.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))
          }).replace(/</g, '\\u003c')
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              { '@type': 'WebSite', name: 'HOVR', alternateName: 'HOVR for Windows', url: SITE_URL },
              {
                '@type': 'SoftwareApplication',
                name: 'HOVR',
                description: 'A Windows notch that shows AI coding tool usage limits, with local voice typing.',
                url: SITE_URL,
                operatingSystem: 'Windows',
                applicationCategory: 'DeveloperApplication',
                softwareVersion: release.version,
                downloadUrl: release.url,
                screenshot: `${SITE_URL}/shots/usage.png`,
                license: 'https://www.apache.org/licenses/LICENSE-2.0',
                offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
                author: { '@type': 'Person', name: 'Ethan Rodrigues', url: 'https://github.com/EthanRodrigues001' },
                sameAs: [REPO]
              }
            ]
          }).replace(/</g, '\\u003c')
        }}
      />
      <a href="#limits" className="skip-link">Skip to content</a>
      <NotchNav downloadUrl={release.url} links={LINKS} />
      <MotionProvider>
      <main id="top">
        {/* hero */}
        <section className="relative overflow-hidden px-5 pb-6 pt-32 text-center md:pt-40">
          <ContourBg className="h-[560px] opacity-[0.2]" lines={14} scale={1.15} />
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-0 h-[420px] w-[900px] -translate-x-1/2 bg-[radial-gradient(ellipse_50%_100%_at_50%_0%,rgba(255,255,255,0.16),transparent_70%)]" />
          <div>
            <HeroTitle />
            <p style={{ '--d': '0.5s' } as React.CSSProperties} className="rise mx-auto mt-5 max-w-[680px] text-pretty text-[clamp(1rem,1.5vw,1.125rem)] leading-[1.6] text-white/60">
              HOVR is a notch at the top of your screen that shows how much of your AI limits is left, plus local voice typing: hold a key, talk, and text appears in any app.
            </p>
            <div style={{ '--d': '0.62s' } as React.CSSProperties} className="rise mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <PressLink href={release.url} className="inline-flex h-12 items-center gap-2.5 rounded-full bg-white px-7 text-[15px] font-semibold text-black">
                <WindowsIcon size={18} />
                Download for Windows
              </PressLink>
              <a href={REPO} className="group inline-flex h-12 items-center gap-2 px-3 text-[15px] font-medium text-white/65 transition-colors hover:text-white">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.59.23 2.76.11 3.05.74.81 1.18 1.83 1.18 3.09 0 4.42-2.7 5.4-5.27 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/></svg>
                <span className="underline decoration-white/25 underline-offset-[5px] transition-colors group-hover:decoration-white">View on GitHub</span>
                <ArrowUpRight size={14} className="text-white/60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white" />
              </a>
            </div>
            <p style={{ '--d': '0.74s' } as React.CSSProperties} className="rise mt-4 text-[12px] text-white/60">
              Windows x64 · no admin rights{release.sizeMb ? ` · ${release.sizeMb} MB` : ''}
            </p>
          </div>
        </section>

        <HeroLaptop />
        <div className="light relative -mt-[2px]">
          {/* phones get their own section: the hidden desktop demo never mounts, as it is never on screen */}
          <div id="limits">
            <div className="max-md:hidden">
              <Gate heights={[438, 547, 640, 760, 845]}>
                <LimitsSection />
              </Gate>
            </div>
            <LimitsMobile />
          </div>
          <Gate id="voice" heights={[538, 558, 532, 626, 660]}>
            <VoiceSection />
          </Gate>
          <Gate id="closed" heights={[1530, 1492, 896, 594, 622]}>
            <ClosedSection />
          </Gate>
          <Gate id="customize" heights={[815, 777, 458, 458, 472]}>
            <CustomizeSection />
          </Gate>
          <ToolsSection />
          <CloseSection version={release.version} downloadUrl={release.url} releasePage={release.page} sizeMb={release.sizeMb} />
        </div>
      </main>
      </MotionProvider>
    </>
  )
}
