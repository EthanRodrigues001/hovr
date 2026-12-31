/** Copy for the landing pages (tool pages, voice typing, comparisons). Also feeds the sitemap.
 *  Vendor facts come from the pages listed in `sources`, read on 30 December 2026: recheck them when you bump `UPDATED`. */
export const UPDATED = '2026-12-30'

export interface InfoSection {
  h: string
  p?: string[]
  list?: string[]
  /** comparison table: [what, HOVR, the other app] */
  rows?: [string, string, string][]
}

export interface InfoData {
  title: string
  description: string
  h1: string
  intro: string
  /** short name for links and breadcrumbs */
  label: string
  shot?: { src: string; width: number; height: number; alt: string }
  other?: string
  sections: InfoSection[]
  faq?: { q: string; a: string }[]
  sources: [string, string][]
}

const HOVR_GIVES = [
  'A bar for what is left in each window, with the reset countdown.',
  'A forecast: which limit runs out before it resets, and when.',
  'A Windows notification when a limit is nearly used up or will run out early.'
]
const GET_HOVR = 'HOVR is free and open source (Apache-2.0), installs for your account only and needs no admin rights. It is built for Windows x64 and tested on Windows 11. There is nothing to configure: it uses the sign-in the tool already has.'

const USAGE_SHOT = { src: '/shots/usage.png', width: 1280, height: 900, alt: 'The HOVR usage card on Windows showing limits left, reset countdowns and a run-out warning (sample data)' }
const FORECAST_SHOT = { src: '/shots/forecast.png', width: 1623, height: 1143, alt: 'HOVR Forecast view showing which limits run out before they reset (sample data)' }

export const PAGES = {
  'claude-code-usage': {
    label: 'Claude Code usage',
    title: 'Claude Code usage limits: how to check them on Windows',
    description: 'Check your Claude Code 5-hour and weekly limits with /usage, or keep them in view in a free Windows notch that warns you before one runs out.',
    h1: 'Claude Code usage limits on Windows',
    intro: 'Run /usage inside Claude Code to see your plan usage. HOVR shows the same limits at the top of your screen, so you do not have to stop and ask.',
    shot: USAGE_SHOT,
    sections: [
      { h: 'What the limits are', p: ['Anthropic says Pro and Max plans have a five-hour session limit and a weekly limit, and that these are shared across Claude and Claude Code. The limit message shows when the window resets.'] },
      { h: 'Check them in Claude Code', p: ['Type /usage at the Claude Code prompt. Subscribers see plan usage bars there, along with the current session’s token use.'] },
      { h: 'Keep them in view with HOVR', p: ['HOVR reads Claude Code’s own /usage, so your sign-in stays with Claude Code. It shows the session, weekly and per-model weekly windows.'], list: HOVR_GIVES },
      { h: 'Install', p: [GET_HOVR] }
    ],
    faq: [
      { q: 'How do I check my Claude Code usage limit on Windows?', a: 'Open PowerShell or Windows Terminal, run claude, and type /usage. On a Pro, Max, Ultra, Team or Enterprise plan it shows your plan usage limits. You can also open Settings > Usage on claude.ai.' },
      { q: 'When does the Claude 5-hour limit reset?', a: 'Five hours after it starts. The period starts when you send your first message, and the limit then resets in full.' },
      { q: 'When does the Claude weekly limit reset?', a: 'At a fixed day and time assigned to your account. It does not move with when you start using Claude. Settings > Usage on claude.ai shows your next reset.' },
      { q: 'Do Claude and Claude Code share the same limit?', a: 'Yes. Activity in claude.ai, Claude Desktop and Claude Code counts against the same usage limit.' },
      { q: 'What can I do when I hit the limit?', a: 'Wait for the reset, upgrade your plan, or turn on usage credits. Inside Claude Code, /usage-credits opens that setting.' },
      { q: 'Can I keep my Claude usage visible all the time?', a: 'Yes. A Claude Code status line can show the 5-hour and 7-day percentages for Pro, Max and Ultra subscribers, after the first response in a session. On Windows, a notch app such as HOVR keeps it on screen outside the terminal too.' },
      { q: 'What does /usage show with an API key?', a: 'The current session’s token use and an estimated cost. Plan usage bars are for subscription plans.' }
    ],
    sources: [
      ['Anthropic help: Claude Code with Pro or Max', 'https://support.claude.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan'],
      ['Claude Code docs: costs and /usage', 'https://code.claude.com/docs/en/costs'],
      ['Claude Code commands', 'https://code.claude.com/docs/en/commands'],
      ['Status line', 'https://code.claude.com/docs/en/statusline'],
      ['Usage and length limits', 'https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work']
    ]
  },
  'codex-usage': {
    label: 'Codex usage',
    title: 'Codex usage limits: how to check them on Windows',
    description: 'Check your OpenAI Codex limits and reset times with /status or ChatGPT settings, or see them in a free Windows notch next to your other AI tools.',
    h1: 'Codex usage limits on Windows',
    intro: 'Codex limits depend on your ChatGPT plan. HOVR shows what is left and when it resets without leaving the app you are working in.',
    shot: USAGE_SHOT,
    sections: [
      { h: 'What the limits are', p: ['OpenAI says Plus and Business Standard have both 5-hour and weekly limits for shared usage, while Pro and Business Premium have only the weekly limit. Starting a new chat does not reset them.'] },
      { h: 'Check them yourself', p: ['Enter /status in a Codex CLI session. On a personal plan you can also open Settings, Usage in ChatGPT to see the remaining allowance, reset times and credit balance.'] },
      { h: 'Keep them in view with HOVR', p: ['HOVR asks Codex’s own codex app-server for your limits and shows the session, weekly or monthly windows your plan has.'], list: HOVR_GIVES },
      { h: 'Install', p: [GET_HOVR] }
    ],
    faq: [
      { q: 'How do I check how much Codex usage I have left?', a: 'Type /status during a Codex CLI session to see your remaining limits, or open the usage dashboard at chatgpt.com/codex/settings/usage, which also shows when a limit resets.' },
      { q: 'What is the difference between /status and /usage in Codex?', a: '/status is where OpenAI says to see your remaining limits during a CLI session. /usage shows your account’s daily, weekly or cumulative token activity, and lets you redeem an earned reset if you have one.' },
      { q: 'Does Codex still have a 5-hour limit?', a: 'It depends on your plan. OpenAI’s pricing page says Pro plans currently have no five-hour limit, while Plus and Standard Business usage is estimated per five-hour period. Weekly limits may also apply.' },
      { q: 'Do local messages and cloud chats share a limit?', a: 'Yes. Local messages and cloud chats share your plan’s usage allowance.' },
      { q: 'What happens when I hit my Codex limit?', a: 'The usage dashboard shows when it resets. On Plus and Pro, eligible requests can use credits you already have, and you can buy more. You can also run extra local chats with an API key, billed at API rates.' },
      { q: 'Do these limits apply if I use an API key?', a: 'No. With an API key, API pricing applies instead of your ChatGPT limits.' }
    ],
    sources: [
      ['OpenAI help: using Codex with your ChatGPT plan', 'https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan'],
      ['Codex pricing and limits', 'https://developers.openai.com/codex/pricing'],
      ['Codex CLI slash commands', 'https://developers.openai.com/codex/cli/slash-commands']
    ]
  },
  'cursor-usage': {
    label: 'Cursor usage',
    title: 'Cursor usage limits: track them on Windows',
    description: 'See how much of your Cursor usage pools is left and when they reset, in a free Windows notch alongside Claude Code, Codex and other AI tools.',
    h1: 'Cursor usage limits on Windows',
    intro: 'HOVR shows your Cursor usage at the top of your screen: overall, Cursor-model and other-model pools.',
    shot: FORECAST_SHOT,
    sections: [
      { h: 'What the limits are', p: ['Cursor’s usage documentation now redirects to the Grok documentation. It says legacy plans, including Pro, Pro+ and Ultra, keep two monthly pools (first-party models and other models) that reset with your billing cycle. Newer plans use one weekly pool.'] },
      { h: 'Check them yourself', p: ['On a legacy plan, open Billing in the dashboard. It shows the reset date.'] },
      { h: 'Keep them in view with HOVR', p: ['HOVR uses the sign-in the Cursor CLI or editor already saved and sends it only to Cursor. It shows the overall, Cursor-model and other-model pools, and reads spend history from Cursor’s dashboard. Cursor changes its plans, so if a reading stops working, HOVR shows a message instead of a wrong number.'], list: HOVR_GIVES },
      { h: 'Install', p: [GET_HOVR] }
    ],
    faq: [
      { q: 'How do I check my Cursor usage limit?', a: 'It depends on your plan. On The X Subscription, open Usage at grok.com/dashboard/usage. On a legacy plan such as Pro or Ultra, open Billing at grok.com/dashboard/billing. Cursor’s usage help now lives on docs.grok.com and points to the Grok Dashboard for both.' },
      { q: 'When does Cursor usage reset?', a: 'On The X Subscription the included pool refreshes weekly. On legacy plans usage resets monthly with your billing cycle. Unused included usage does not roll over on either.' },
      { q: 'What happens when I hit my Cursor usage limit?', a: 'The editor shows a notification. On The X Subscription you can use prepaid credit, wait for the weekly reset or upgrade. On a legacy plan you can enable on-demand usage or upgrade.' },
      { q: 'What are the two usage pools on legacy plans?', a: 'A first-party models pool and an Other Models pool for third-party models. The Start plan includes only the first-party pool.' },
      { q: 'Does my own API key count against my included usage?', a: 'Not on individual plans: your provider bills you directly. Teams and Enterprise requests can still carry a per-token rate.' }
    ],
    sources: [
      ['Cursor docs: usage limits', 'https://cursor.com/help/models-and-usage/usage-limits']
    ]
  },
  'antigravity-usage': {
    label: 'Antigravity quota',
    title: 'Antigravity quota: how to check it on Windows',
    description: 'Check your Google Antigravity 5-hour and weekly quotas with agy usage, or watch them in a free Windows notch with reset countdowns and alerts.',
    h1: 'Antigravity quota on Windows',
    intro: 'Antigravity limits its models by quota. HOVR shows how much is left and when it comes back.',
    shot: USAGE_SHOT,
    sections: [
      { h: 'What the limits are', p: ['Google lists a weekly rate limit for Free and Google AI Plus. Paid Google AI Pro and Ultra refresh every 5 hours, up to a weekly limit. Models in a group share both limits.'] },
      { h: 'Check them yourself', p: ['Run agy usage in a terminal to print each quota and when it resets. Inside a CLI session, use /usage. In the app, open Settings, then Usage.'] },
      { h: 'Keep them in view with HOVR', p: ['HOVR runs agy usage for you, so your Google sign-in stays with Antigravity. It shows the 5-hour and weekly quotas.'], list: HOVR_GIVES },
      { h: 'Install', p: [GET_HOVR] }
    ],
    sources: [
      ['Antigravity docs: plans', 'https://antigravity.google/docs/plans'],
      ['Antigravity docs: the usage command', 'https://antigravity.google/docs/cli/commands/usage']
    ]
  },
  'grok-usage': {
    label: 'Grok Build usage',
    title: 'Grok Build usage limit: how to check it on Windows',
    description: 'Check your Grok Build credits with grok usage or /usage, or see them in a free Windows notch next to your other AI coding tools.',
    h1: 'Grok Build usage limits on Windows',
    intro: 'HOVR shows how many Grok Build credits are left in the current period, without opening a terminal.',
    sections: [
      { h: 'What the limits are', p: ['xAI says paid plans include a weekly pool of usage, shared across Grok and Grok Build. Unused included usage does not roll over. Legacy plans use monthly pools.'] },
      { h: 'Check them yourself', p: ['Run grok usage in a terminal, or /usage inside a Grok Build session. The web dashboard shows the next reset date.'] },
      { h: 'Keep them in view with HOVR', p: ['HOVR runs grok usage and shows the credits for your billing period.'], list: HOVR_GIVES },
      { h: 'Install', p: [GET_HOVR] }
    ],
    sources: [['Grok docs: usage limits', 'https://docs.grok.com/build/agents-window/help/models-and-usage/usage-limits']]
  },
  'opencode-usage': {
    label: 'OpenCode Go usage',
    title: 'OpenCode Go usage limits: track them on Windows',
    description: 'OpenCode Go has 5-hour, weekly and monthly limits. Watch all three in a free Windows notch with reset countdowns and alerts.',
    h1: 'OpenCode Go usage limits on Windows',
    intro: 'HOVR shows the three OpenCode Go meters at the top of your screen.',
    sections: [
      { h: 'What the limits are', p: ['OpenCode says the 5-hour limit is 20% of your monthly allowance and starts when you first use it. The weekly limit is 50% and resets on Monday at 00:00 UTC. The monthly allowance resets with your billing cycle.'] },
      { h: 'Check them yourself', p: ['Open Go subscription in the OpenCode Console.'] },
      { h: 'Keep them in view with HOVR', p: ['HOVR uses your OpenCode Go key, sends it only to opencode.ai, and shows the session, weekly and monthly meters.'], list: HOVR_GIVES },
      { h: 'Install', p: [GET_HOVR] }
    ],
    sources: [['OpenCode docs: Go', 'https://opencode.ai/docs/go/']]
  },
  'voice-typing': {
    label: 'Voice typing',
    title: 'Free offline voice typing for Windows',
    description: 'Hold Ctrl + Space, speak, and your words are typed into any Windows app. Speech is transcribed on your PC with Parakeet, Whisper or Moonshine.',
    h1: 'Offline voice typing for Windows',
    intro: 'Hold Ctrl + Space, say what you want, let go. The words are typed into the app you are in, and the audio stays on your PC.',
    shot: { src: '/shots/pill.png', width: 960, height: 640, alt: 'Four HOVR notch styles on Windows, each with the voice typing pill (sample data)' },
    sections: [
      { h: 'How it works', p: ['Voice typing is off until you turn it on in Settings. A short setup tour downloads a speech model once and checks your microphone. You can hold the key for a quick line, or tap once to talk hands-free and tap again to finish. The shortcut can be changed.'] },
      { h: 'Models', list: ['Parakeet Unified English: the default, works while you speak.', 'Moonshine Streaming Small: English, about 0.2 GB.', 'Parakeet TDT v3: 25 European languages.', 'Whisper Small and Whisper Large v3 Turbo: about 100 languages.'] },
      { h: 'Privacy and requirements', p: ['Transcription runs on your PC, on a Vulkan graphics card when there is one and on the CPU otherwise. The only download is the model itself, from huggingface.co. On the CPU a loaded model uses about 1 GB of memory, and HOVR unloads it after two idle minutes by default.', 'If the app you are typing into runs as administrator, Windows blocks the typing.'] },
      { h: 'Also in the same app', p: ['HOVR also shows how much of your Claude Code, Codex, Cursor and other AI coding limits is left. It is free and open source under Apache-2.0, for Windows x64.'] }
    ],
    sources: [['HOVR source code and README', 'https://github.com/EthanRodrigues001/hovr']]
  },
  'alternatives/codexbar': {
    label: 'CodexBar for Windows',
    title: 'CodexBar alternative for Windows',
    description: 'CodexBar is a macOS menu bar app with no native Windows version. HOVR is a free, open source Windows notch for AI coding limits.',
    h1: 'Looking for CodexBar on Windows?',
    intro: 'CodexBar is a macOS menu bar app, with a Linux app and CLI. It has no native Windows version. HOVR is a free Windows app for the same job.',
    shot: USAGE_SHOT,
    other: 'CodexBar',
    sections: [
      { h: 'Side by side', rows: [
        ['Windows', 'Yes (x64)', 'No native version'],
        ['macOS and Linux', 'No', 'Yes'],
        ['Where it sits', 'Notch at the top of the screen', 'macOS menu bar'],
        ['Tools covered', 'Six with live limits', 'A longer provider list'],
        ['Voice typing', 'Yes, on your PC', 'Not a listed feature'],
        ['Licence', 'Apache-2.0', 'MIT']
      ] },
      { h: 'If you want CodexBar itself', p: ['Win-CodexBar is a separate, MIT-licensed Windows port that runs in the tray and covers many more providers than HOVR. Pick it if your tool is not one HOVR reads. Pick HOVR if you use Claude Code, Codex, Cursor, Antigravity, Grok or OpenCode Go and want a run-out forecast at the top of the screen.'] }
    ],
    sources: [['CodexBar on GitHub', 'https://github.com/steipete/CodexBar'], ['Win-CodexBar on GitHub', 'https://github.com/nesszer/Win-CodexBar']]
  },
  'alternatives/ccusage': {
    label: 'ccusage with a GUI',
    title: 'ccusage alternative with a GUI for Windows',
    description: 'ccusage reports token use and cost in the terminal. HOVR is a free Windows notch that shows plan limits left, reset times and a run-out forecast.',
    h1: 'A ccusage alternative with a window',
    intro: 'ccusage is a command-line report of tokens and cost from local data. HOVR is an always-visible Windows app focused on how much of your plan limit is left.',
    shot: { src: '/shots/spend.png', width: 1623, height: 1143, alt: 'HOVR Spend view with daily cost and cost by model (sample data)' },
    other: 'ccusage',
    sections: [
      { h: 'Side by side', rows: [
        ['Interface', 'Windows notch and analytics window', 'Terminal'],
        ['Plan limits left and reset times', 'Yes', 'Reports tokens and cost, including 5-hour blocks'],
        ['Tokens and estimated cost', 'Yes, for Claude Code, Codex, Antigravity and Cursor', 'Yes, from many more agent CLIs'],
        ['Alerts before a limit runs out', 'Yes', 'Not a listed feature'],
        ['Price and licence', 'Free, Apache-2.0', 'Free, MIT']
      ] },
      { h: 'Which to use', p: ['Use ccusage for detailed token and cost reports in a terminal or a script. Use HOVR to know, at a glance, whether you are about to hit a limit. You can run both.'] }
    ],
    sources: [['ccusage on GitHub', 'https://github.com/ryoppippi/ccusage']]
  },
  'alternatives/wispr-flow': {
    label: 'Wispr Flow alternative',
    title: 'Free offline Wispr Flow alternative for Windows',
    description: 'Wispr Flow transcribes in the cloud. HOVR is a free, open source Windows app that turns speech into text on your own PC.',
    h1: 'A free, offline Wispr Flow alternative',
    intro: 'HOVR types what you say into any Windows app and transcribes it on your PC. There is no account and no word limit.',
    shot: { src: '/shots/pill.png', width: 960, height: 640, alt: 'Four HOVR notch styles on Windows, each with the voice typing pill (sample data)' },
    other: 'Wispr Flow',
    sections: [
      { h: 'Side by side', rows: [
        ['Price', 'Free', 'Free tier with a weekly word limit; Pro $15 a month, or $12 billed yearly'],
        ['Where speech is transcribed', 'On your PC', 'In the cloud'],
        ['Licence', 'Open source, Apache-2.0', 'Commercial service'],
        ['Platforms', 'Windows', 'Mac, Windows, Linux, iPhone, iPad, Android']
      ] },
      { h: 'What you give up', p: ['HOVR is Windows only, needs a model download of 0.2 to 0.85 GB, and uses your own CPU or graphics card. If you want dictation on your phone, or do not want a model on your PC, Wispr Flow is the better fit.'] }
    ],
    sources: [['Wispr Flow pricing', 'https://wisprflow.ai/pricing'], ['Wispr Flow privacy', 'https://wisprflow.ai/privacy']]
  }
} satisfies Record<string, InfoData>

export type Slug = keyof typeof PAGES
