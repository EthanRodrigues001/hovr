import type { Metadata, Viewport } from 'next'
import { Caveat, Fragment_Mono, Inter, Instrument_Serif } from 'next/font/google'
import Script from 'next/script'
import { SITE_URL } from '@/lib/site'
import './globals.css'

// Google Analytics 4 measurement ID for the website (not the app). Only loaded in production builds.
const GA_ID = 'G-TGR11QVRX4'

// Inter's optical-size axis gives the large "Display" cut automatically on big headings.
const inter = Inter({ variable: '--font-inter', subsets: ['latin'], display: 'swap', axes: ['opsz'] })
const serif = Instrument_Serif({ variable: '--font-serif', subsets: ['latin'], weight: '400', style: 'italic', display: 'swap' })
const hand = Caveat({ variable: '--font-hand', subsets: ['latin'], weight: '600', display: 'swap' })
const fragment = Fragment_Mono({ variable: '--font-fragment', subsets: ['latin'], weight: '400', display: 'swap' })

const TITLE = 'HOVR: Claude Code, Codex & Cursor usage limits in a notch'
// Kept under 160 characters so Google does not cut it off in results.
const DESCRIPTION =
  'A free, open source Windows notch that shows what is left on Claude Code, Codex, Cursor, Antigravity and Grok, when each limit resets, and which runs out first.'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: '%s | HOVR' },
  description: DESCRIPTION,
  applicationName: 'HOVR',
  keywords: [
    'AI usage limits',
    'Claude Code usage',
    'Claude Code limits',
    'Codex usage limit',
    'Cursor usage',
    'rate limit tracker',
    'AI coding tools',
    'Windows notch app',
    'token usage monitor',
    'API cost tracker',
    'Claude Code rate limit',
    'Claude Code 5-hour limit',
    'Claude weekly limit',
    'Codex rate limit checker',
    'Cursor usage limit',
    'Antigravity quota',
    'Grok usage',
    'AI usage dashboard',
    'AI token usage tracker',
    'Dynamic Island for Windows',
    'Windows notch overlay',
    'AI coding limits monitor',
    'open source usage tracker',
    'Electron desktop app'
  ],
  authors: [{ name: 'Ethan Rodrigues', url: 'https://github.com/EthanRodrigues001' }],
  creator: 'Ethan Rodrigues',
  category: 'developer tools',
  alternates: { canonical: '/' },
  verification: { google: 'J5b-_iX5_adxPQ4ezZ2A3QN3ImCOzB7H15UpEB14TMc' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: 'HOVR',
    title: TITLE,
    description: DESCRIPTION,
    locale: 'en_US'
    // images: app/opengraph-image.png is picked up automatically
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: 'See what is left on Claude Code, Codex, Cursor and more, in a notch at the top of your Windows screen.'
  },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#050505',
  colorScheme: 'dark'
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${serif.variable} ${fragment.variable} ${hand.variable} dark`}>
      <body>
        {children}
        {process.env.NODE_ENV === 'production' && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
            <Script id="ga4" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA_ID}');`}
            </Script>
          </>
        )}
      </body>
    </html>
  )
}
