import { QuestionPage, questionMetadata, type Question } from '../_QuestionPage'

const data: Question = {
  path: '/codex-usage-limit',
  title: 'How to check your Codex usage limit',
  description: 'Type /status in the Codex CLI, or open the Codex usage dashboard. What /usage shows, whether there is a 5-hour limit, and what happens when you run out.',
  question: 'How do I check how much Codex usage I have left?',
  answer: 'Type /status during a Codex CLI session to see your remaining limits, or open the usage dashboard at chatgpt.com/codex/settings/usage, which also shows when a limit resets.',
  steps: {
    heading: 'Check it on Windows',
    items: [
      'Open PowerShell or Windows Terminal and run codex.',
      'Sign in with your ChatGPT account if asked.',
      'Type /status and press Enter.'
    ]
  },
  hovr: 'HOVR is a free, open source notch at the top of your Windows screen. It asks Codex’s own app-server for your limits, shows what is left and when each one resets, and warns you which one will run out first.',
  faq: [
    { q: 'What is the difference between /status and /usage in Codex?', a: '/status is where OpenAI says to see your remaining limits during a CLI session. /usage shows your account’s daily, weekly or cumulative token activity, and lets you redeem an earned reset if you have one.' },
    { q: 'Does Codex still have a 5-hour limit?', a: 'It depends on your plan. OpenAI’s pricing page says Pro plans currently have no five-hour limit, while Plus and Standard Business usage is estimated per five-hour period. Weekly limits may also apply.' },
    { q: 'Do local messages and cloud chats share a limit?', a: 'Yes. Local messages and cloud chats share your plan’s usage allowance.' },
    { q: 'What happens when I hit my Codex limit?', a: 'The usage dashboard shows when it resets. On Plus and Pro, eligible requests can use credits you already have, and you can buy more. You can also run extra local chats with an API key, billed at API rates.' },
    { q: 'Do these limits apply if I use an API key?', a: 'No. With an API key, API pricing applies instead of your ChatGPT limits.' }
  ],
  sources: [
    ['Codex pricing and limits', 'https://developers.openai.com/codex/pricing'],
    ['Codex CLI slash commands', 'https://developers.openai.com/codex/cli/slash-commands']
  ],
  checked: '2026-12-30'
}

export const metadata = questionMetadata(data)

export default function Page() {
  return <QuestionPage {...data} />
}
