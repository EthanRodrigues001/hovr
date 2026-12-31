import type { Metadata } from 'next'
import { ContourBg } from '@/components/ContourBg'
import { Faq } from '@/components/Faq'
import { MotionProvider } from '@/components/MotionProvider'
import { NotchNav } from '@/components/NotchNav'
import { PressLink } from '@/components/PressLink'
import { WindowsIcon } from '@/components/WindowsIcon'
import { getRelease } from '@/lib/release'
import { REPO, SITE_URL } from '@/lib/site'

export interface Question {
  path: string
  title: string
  description: string
  question: string
  answer: string
  steps: { heading: string; items: string[] }
  hovr: string
  faq: { q: string; a: string }[]
  sources: [string, string][]
  /** ISO date the vendor pages were last read. */
  checked: string
}

const PAGES: [string, string][] = [
  ['/claude-code-usage-limit', 'Claude Code usage limit'],
  ['/codex-usage-limit', 'Codex usage limit'],
  ['/cursor-usage-limit', 'Cursor usage limit']
]

const NAV = [
  ['Home', '/'],
  ['Answer', '#answer'],
  ['Questions', '#questions']
] as const

export function questionMetadata({ path, title, description }: Question): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'article', url: path, siteName: 'HOVR', title, description, images: ['/opengraph-image.png'] },
    twitter: { card: 'summary_large_image', title, description, images: ['/opengraph-image.png'] }
  }
}

const h2 = 'text-balance text-[clamp(1.5rem,2.3vw,2.2rem)] font-bold leading-[1.1] tracking-[-0.04em]'
const link = 'underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground'

export async function QuestionPage({ path, question, answer, steps, hovr, faq, sources, checked }: Question) {
  const release = await getRelease()
  const date = new Date(checked).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      url: SITE_URL + path,
      dateModified: checked,
      mainEntity: [{ q: question, a: answer }, ...faq].map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'HOVR', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: question, item: SITE_URL + path }
      ]
    }
  ]
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />
      <a href="#answer" className="skip-link">Skip to content</a>
      <NotchNav downloadUrl={release.url} links={NAV} />
      <MotionProvider>
        <main id="top">
          <section id="answer" className="relative overflow-hidden px-5 pb-12 pt-32 md:pt-40">
            <ContourBg className="h-[420px] opacity-[0.2]" lines={14} scale={1.15} />
            <div className="relative mx-auto max-w-[680px] text-center">
              <h1 className="text-balance text-[clamp(1.9rem,4.4vw,3.25rem)] font-bold leading-[1.06] tracking-[-0.045em]">{question}</h1>
              <p className="mt-5 text-pretty text-[clamp(1rem,1.5vw,1.125rem)] leading-[1.6] text-white/75">{answer}</p>
              <p className="mt-4 text-[12px] text-white/60">
                Checked against the vendor’s docs on <time dateTime={checked}>{date}</time>
              </p>
            </div>
          </section>

          <div className="light px-5 py-10 md:py-14">
            <div className="mx-auto max-w-[680px] space-y-12">
              <section>
                <h2 className={h2}>{steps.heading}</h2>
                <ol className="mt-4 list-decimal space-y-2 pl-5 text-[15px] leading-[1.6] text-foreground/75">
                  {steps.items.map((s) => <li key={s}>{s}</li>)}
                </ol>
              </section>

              <section>
                <h2 className={h2}>See it without typing anything</h2>
                <p className="mt-4 text-[15px] leading-[1.6] text-foreground/75">{hovr}</p>
                <PressLink href={release.url} className="keep-dark mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-black px-6 text-[14px] font-semibold text-white">
                  <WindowsIcon size={16} />
                  Download HOVR for Windows
                </PressLink>
              </section>

              <section id="questions" className="scroll-mt-24">
                <h2 className={h2}>Common questions</h2>
                <div className="mt-4">
                  <Faq items={faq} />
                </div>
              </section>

              <footer className="space-y-3 text-[13px] leading-[1.6] text-foreground/60">
                <p>
                  Sources:{' '}
                  {sources.map(([label, href], i) => (
                    <span key={href}>
                      {i > 0 && ' · '}
                      <a href={href} className={link}>{label}</a>
                    </span>
                  ))}
                </p>
                <p>
                  {[['/', 'HOVR home'], ...PAGES.filter(([p]) => p !== path), [REPO, 'GitHub']].map(([href, label], i) => (
                    <span key={href}>
                      {i > 0 && ' · '}
                      <a href={href} className={link}>{label}</a>
                    </span>
                  ))}
                </p>
                <p>Vendors change limits often. HOVR is not affiliated with or endorsed by Anthropic, OpenAI or Cursor.</p>
              </footer>
            </div>
          </div>
        </main>
      </MotionProvider>
    </>
  )
}
