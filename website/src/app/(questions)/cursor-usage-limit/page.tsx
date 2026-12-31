import { QuestionPage, questionMetadata, type Question } from '../_QuestionPage'

const data: Question = {
  path: '/cursor-usage-limit',
  title: 'How to check your Cursor usage limit',
  description: 'Where to see Cursor usage on current and legacy plans, when it resets (weekly or monthly), and what happens when you reach the limit.',
  question: 'How do I check my Cursor usage limit?',
  answer: 'It depends on your plan. On The X Subscription, open Usage at grok.com/dashboard/usage. On a legacy plan such as Pro or Ultra, open Billing at grok.com/dashboard/billing. Cursor’s usage help now lives on docs.grok.com and points to the Grok Dashboard for both.',
  steps: {
    heading: 'Find your usage',
    items: [
      'Sign in to the Grok Dashboard with the account you use in Cursor.',
      'On The X Subscription, open Usage: it shows how much of the weekly pool you have used and the next reset date.',
      'On a legacy plan, open Billing: it shows both usage pools, what remains and any on-demand charges.'
    ]
  },
  hovr: 'HOVR is a free, open source notch at the top of your Windows screen. It reads your Cursor CLI or IDE sign-in and shows the overall, Cursor-model and other-model pools next to your other AI tools.',
  faq: [
    { q: 'When does Cursor usage reset?', a: 'On The X Subscription the included pool refreshes weekly. On legacy plans usage resets monthly with your billing cycle. Unused included usage does not roll over on either.' },
    { q: 'What happens when I hit my Cursor usage limit?', a: 'The editor shows a notification. On The X Subscription you can use prepaid credit, wait for the weekly reset or upgrade. On a legacy plan you can enable on-demand usage or upgrade.' },
    { q: 'What are the two usage pools on legacy plans?', a: 'A first-party models pool and an Other Models pool for third-party models. The Start plan includes only the first-party pool.' },
    { q: 'Does my own API key count against my included usage?', a: 'Not on individual plans: your provider bills you directly. Teams and Enterprise requests can still carry a per-token rate.' }
  ],
  sources: [['Cursor usage and limits', 'https://cursor.com/help/models-and-usage/usage-limits']],
  checked: '2026-12-30'
}

export const metadata = questionMetadata(data)

export default function Page() {
  return <QuestionPage {...data} />
}
