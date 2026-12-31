import type { Metadata } from 'next'
import Image from 'next/image'
import { ContourBg } from './ContourBg'
import { Faq } from './Faq'
import { Footer } from './Footer'
import { MotionProvider } from './MotionProvider'
import { NotchNav } from './NotchNav'
import { WindowsIcon } from './WindowsIcon'
import { PAGES, UPDATED, type InfoData, type Slug } from '@/lib/pages'
import { getRelease } from '@/lib/release'
import { REPO, SITE_URL } from '@/lib/site'

const LINKS = [['Home', '/#top'], ['Limits', '/#limits'], ['Voice', '/#voice'], ['Install', '/#install'], ['FAQ', '/#faq']] as const

export function infoMetadata(slug: Slug): Metadata {
  const { title, description } = PAGES[slug]
  // openGraph replaces the layout's object as a whole, so the shared fields are repeated here
  return {
    title,
    description,
    alternates: { canonical: `/${slug}` },
    openGraph: { type: 'website', siteName: 'HOVR', locale: 'en_US', url: `/${slug}`, title, description, images: '/opengraph-image.png' },
    twitter: { card: 'summary_large_image', title, description, images: '/twitter-image.png' }
  }
}

const card = 'sc rounded-[30px] bg-white/[0.03] px-5 py-6 sm:px-8 md:py-8'
const h2 = 'text-[clamp(1.35rem,2vw,1.75rem)] font-bold leading-[1.15] tracking-[-0.03em]'
const body = 'mt-3 text-[15px] leading-[1.65] text-white/70'

/** A plain landing page in the home page's look: dark hero, then grey cards on white. */
export async function InfoPage({ slug }: { slug: Slug }) {
  const page: InfoData = PAGES[slug]
  const release = await getRelease()
  const url = `${SITE_URL}/${slug}`
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'HOVR', item: SITE_URL },
              { '@type': 'ListItem', position: 2, name: page.label, item: url }
            ]
          }).replace(/</g, '\\u003c')
        }}
      />
      {page.faq && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              url,
              dateModified: UPDATED,
              mainEntity: page.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))
            }).replace(/</g, '\\u003c')
          }}
        />
      )}
      <NotchNav downloadUrl={release.url} links={LINKS} />
      <MotionProvider>
        <main id="top">
          <section className="relative overflow-hidden px-5 pb-14 pt-32 text-center md:pt-40">
            <ContourBg className="h-full opacity-[0.2]" lines={14} scale={1.15} />
            <h1 className="relative mx-auto max-w-[900px] text-balance text-[clamp(2.25rem,5.6vw,4rem)] font-semibold leading-[1.1] tracking-[-0.035em]">{page.h1}</h1>
            <p className="relative mx-auto mt-5 max-w-[680px] text-pretty text-[clamp(1rem,1.5vw,1.125rem)] leading-[1.6] text-white/60">{page.intro}</p>
            <div className="relative mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a href={release.url} className="inline-flex h-12 items-center gap-2.5 rounded-full bg-white px-7 text-[15px] font-semibold text-black">
                <WindowsIcon size={18} />
                Download for Windows
              </a>
              <a href={REPO} className="inline-flex h-12 items-center px-3 text-[15px] font-medium text-white/65 underline decoration-white/25 underline-offset-[5px] hover:text-white">View on GitHub</a>
            </div>
            <p className="relative mt-4 text-[12px] text-white/60">Windows x64 · no admin rights{release.sizeMb ? ` · ${release.sizeMb} MB` : ''}</p>
          </section>

          <div className="light">
            <article className="mx-auto max-w-[800px] space-y-4 px-5 py-8 md:py-12">
              {page.shot && (
                <div className="keep-dark overflow-hidden rounded-[30px] bg-black p-3 sm:p-6">
                  <Image {...page.shot} alt={page.shot.alt} sizes="(max-width: 800px) 100vw, 752px" preload className="mx-auto h-auto w-full rounded-[20px]" />
                </div>
              )}
              {page.sections.map((s) => (
                <section key={s.h} className={card}>
                  <h2 className={h2}>{s.h}</h2>
                  {s.p?.map((t) => <p key={t} className={body}>{t}</p>)}
                  {s.list && <ul className={`${body} list-disc space-y-1.5 pl-5`}>{s.list.map((t) => <li key={t}>{t}</li>)}</ul>}
                  {s.rows && (
                    <table className="mt-4 w-full text-left text-[13px] sm:text-[14px]">
                      <thead>
                        <tr>
                          <td />
                          <th scope="col" className="p-2 font-semibold">HOVR</th>
                          <th scope="col" className="p-2 font-semibold">{page.other}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.rows.map(([what, us, them]) => (
                          <tr key={what} className="border-t border-white/10 align-top">
                            <th scope="row" className="py-2 pr-2 font-medium">{what}</th>
                            <td className="p-2 text-white/70">{us}</td>
                            <td className="p-2 text-white/70">{them}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              ))}

              {page.faq && (
                <section className={card}>
                  <h2 className={h2}>Common questions</h2>
                  <div className="mt-4">
                    <Faq items={page.faq} />
                  </div>
                </section>
              )}

              <nav aria-label="Related pages" className={card}>
                <h2 className={h2}>More from HOVR</h2>
                <ul className="mt-3 flex flex-wrap gap-x-5 text-[15px]">
                  {(Object.keys(PAGES) as Slug[]).filter((k) => k !== slug).map((k) => (
                    <li key={k}><a href={`/${k}`} className="inline-block py-1.5 underline decoration-white/25 underline-offset-4 hover:decoration-white">{PAGES[k].label}</a></li>
                  ))}
                </ul>
              </nav>

              <p className="px-2 text-[12px] leading-relaxed text-white/60">
                Updated <time dateTime={UPDATED}>{new Date(UPDATED).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</time>. Sources:{' '}
                {page.sources.map(([label, href], i) => (
                  <span key={href}>{i > 0 && ', '}<a href={href} className="underline">{label}</a></span>
                ))}. Product names belong to their owners; HOVR is not affiliated with them.
              </p>
            </article>
            <Footer version={release.version} downloadUrl={release.url} base="/" />
          </div>
        </main>
      </MotionProvider>
    </>
  )
}
