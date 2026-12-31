import type { Metadata } from 'next'
import { OgSite } from '@/components/OgSite'

// Render source for app/opengraph-image.png and twitter-image.png. Not for visitors.
export const metadata: Metadata = { title: 'og', robots: { index: false, follow: false } }

export default function Og() {
  return <OgSite />
}
