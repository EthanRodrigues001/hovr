import { InfoPage, infoMetadata } from '@/components/InfoPage'

export const metadata = infoMetadata('claude-code-usage')

export default function Page() {
  return <InfoPage slug="claude-code-usage" />
}
