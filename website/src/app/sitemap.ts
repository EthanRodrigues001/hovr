import type { MetadataRoute } from 'next'
import { PAGES, UPDATED } from '@/lib/pages'
import { SITE_URL } from '@/lib/site'

export default function sitemap(): MetadataRoute.Sitemap {
  // lastModified is the real edit date, not the request time: search engines ignore dates that always read "now"
  return [
    { url: SITE_URL, lastModified: UPDATED },
    ...['facts', ...Object.keys(PAGES)].map((slug) => ({ url: `${SITE_URL}/${slug}`, lastModified: UPDATED }))
  ]
}
