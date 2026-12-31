import { QuestionPage, questionMetadata, type Question } from '../_QuestionPage'

const data: Question = {
  path: '/claude-code-usage-limit',
  title: 'Check your Claude Code usage limit on Windows',
  description: 'Type /usage inside Claude Code, or open Settings > Usage on claude.ai. When the 5-hour and weekly limits reset, and what to do when you hit one.',
  question: 'How do I check my Claude Code usage limit on Windows?',
  answer: 'Open PowerShell or Windows Terminal, run claude, and type /usage. On a Pro, Max, Ultra, Team or Enterprise plan it shows your plan usage limits. You can also open Settings > Usage on claude.ai.',
  steps: {
    heading: 'Check it in three steps',
    items: [
      'Open PowerShell or Windows Terminal and run claude.',
      'Sign in with your Claude subscription if asked.',
      'Type /usage and press Enter. /cost and /stats are aliases for the same command.'
    ]
  },
  hovr: 'HOVR is a free, open source notch at the top of your Windows screen. It asks Claude Code’s own /usage for the numbers, shows what is left and when each limit resets, and warns you which one will run out first.',
  faq: [
    { q: 'When does the Claude 5-hour limit reset?', a: 'Five hours after it starts. The period starts when you send your first message, and the limit then resets in full.' },
    { q: 'When does the Claude weekly limit reset?', a: 'At a fixed day and time assigned to your account. It does not move with when you start using Claude. Settings > Usage on claude.ai shows your next reset.' },
    { q: 'Do Claude and Claude Code share the same limit?', a: 'Yes. Activity in claude.ai, Claude Desktop and Claude Code counts against the same usage limit.' },
    { q: 'What can I do when I hit the limit?', a: 'Wait for the reset, upgrade your plan, or turn on usage credits. Inside Claude Code, /usage-credits opens that setting.' },
    { q: 'Can I keep my Claude usage visible all the time?', a: 'Yes. A Claude Code status line can show the 5-hour and 7-day percentages for Pro, Max and Ultra subscribers, after the first response in a session. On Windows, a notch app such as HOVR keeps it on screen outside the terminal too.' },
    { q: 'What does /usage show with an API key?', a: 'The current session’s token use and an estimated cost. Plan usage bars are for subscription plans.' }
  ],
  sources: [
    ['Claude Code commands', 'https://code.claude.com/docs/en/commands'],
    ['Manage costs', 'https://code.claude.com/docs/en/costs'],
    ['Status line', 'https://code.claude.com/docs/en/statusline'],
    ['Usage and length limits', 'https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work']
  ],
  checked: '2026-12-30'
}

export const metadata = questionMetadata(data)

export default function Page() {
  return <QuestionPage {...data} />
}
