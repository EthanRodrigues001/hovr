import type { Metadata } from 'next'
import Link from 'next/link'
import { getRelease } from '@/lib/release'
import { REPO } from '@/lib/site'

const TITLE = 'HOVR facts and comparison'
const DESCRIPTION = 'What HOVR is, which AI coding tools it reads, and how it differs from other Windows usage limit trackers.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/facts' },
  openGraph: { type: 'article', url: '/facts', siteName: 'HOVR', title: TITLE, description: DESCRIPTION }
}

// Bump only after re-reading every source in OTHERS.
const CHECKED = { iso: '2026-12-30', text: 'December 30, 2026' }

const FACTS = [
  ['Type', 'Usage limit monitor for AI coding tools, shown as a notch at the top of the screen'],
  ['Platform', 'Windows (x64), tested on Windows 11. No macOS or Linux version'],
  ['Price and licence', 'Free, open source, Apache-2.0'],
  ['Live limits for', 'Claude Code, Codex, Cursor, Antigravity, Grok and OpenCode Go'],
  ['Detected, no limits shown', 'Gemini CLI, GitHub Copilot, Devin, Droid, Muse, Pi and Fx'],
  ['Views', 'Usage, Forecast, Spend, Timeline and Monitor'],
  ['Voice typing', 'Hold Ctrl + Space and speak. Transcribed on your PC; off until you turn it on'],
  ['Telemetry', 'None in the app. This website uses Google Analytics'],
  ['Installer', 'Per user, no admin rights. Not code-signed yet, so SmartScreen may warn']
]

const OTHERS = [
  { name: 'HOVR', where: 'Notch at the top of the screen', tools: '6', price: 'Free, Apache-2.0', source: REPO },
  { name: 'Win-CodexBar', where: 'Tray icon and panel', tools: 'More than 100', price: 'Free, MIT', source: 'https://github.com/nesszer/Win-CodexBar' },
  { name: 'OpenTokenUsage', where: 'Tray and taskbar (Windows 11)', tools: '25', price: 'Free, MIT', source: 'https://opentokenusage.app/' },
  { name: 'Claude Code Usage Monitor (CodeZeno)', where: 'Taskbar widget', tools: '9', price: 'Free, MIT', source: 'https://github.com/CodeZeno/Claude-Code-Usage-Monitor' },
  { name: 'Codenotch', where: 'Screen-edge notch (macOS app with a Windows port)', tools: 'More than 10', price: 'Free, MIT', source: 'https://github.com/vinzdg/codenotch' },
  { name: 'SessionWatcher', where: 'Taskbar', tools: '36', price: 'Paid, from $6.99 once; 7-day trial', source: 'https://sessionwatcher.com/windows' }
]

const H2 = 'mt-14 text-[1.6rem] font-bold tracking-[-0.03em]'
const TD = 'border-b border-white/10 py-3 pr-4 align-top'
const A = 'underline underline-offset-4'

export default async function Facts() {
  const release = await getRelease()
  return (
    <div className="light min-h-screen">
      <main className="mx-auto max-w-[820px] px-5 py-16 text-[15px] leading-[1.65]">
        <Link href="/" className={A}>HOVR home</Link>
        <h1 className="mt-8 text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.05] tracking-[-0.05em]">HOVR: facts and comparison</h1>
        <p className="mt-5 text-[17px]">
          HOVR is a free, open source Windows app that shows how much of your AI coding tools&apos; usage limits are left, in a small notch at the top of the screen. Hover it to see every limit, when each one resets, and which is likely to run out first. It uses the sign-ins your tools already have, so there is no account or key to enter.
        </p>
        <p className="mt-4 text-white/60">
          Latest version {release.version}. Last updated <time dateTime={CHECKED.iso}>{CHECKED.text}</time>. <a href={release.url} className={A}>Download for Windows</a> or <a href={REPO} className={A}>read the source</a>.
        </p>

        <h2 className={H2}>Key facts</h2>
        <table className="mt-4 w-full border-collapse text-left">
          <tbody>
            {FACTS.map(([k, v]) => (
              <tr key={k}>
                <th scope="row" className={`${TD} w-[38%] font-semibold`}>{k}</th>
                <td className={TD}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2 className={H2}>Checking limits without installing anything</h2>
        <p className="mt-3">
          In Claude Code, run <code>/usage</code>. In the Codex CLI, run <code>/status</code>. For Cursor, open the usage page in the Cursor dashboard. HOVR is for when you would rather see all of them in one place without asking each tool.
        </p>

        <h2 className={H2}>How HOVR compares with other Windows usage trackers</h2>
        <p className="mt-3">
          HOVR covers fewer tools than most of these. Pick it if you want the limits in a notch at the top of the screen, with voice typing in the same app. If you use a tool outside its six, one of the others is the better choice.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left">
            <thead>
              <tr>{['App', 'Where it sits', 'Tools covered', 'Price'].map((h) => <th key={h} scope="col" className={TD}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {OTHERS.map((o) => (
                <tr key={o.name}>
                  <th scope="row" className={`${TD} font-semibold`}><a href={o.source} className={A}>{o.name}</a></th>
                  <td className={TD}>{o.where}</td>
                  <td className={TD}>{o.tools}</td>
                  <td className={TD}>{o.price}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-white/60">
          Taken from each project&apos;s own page on {CHECKED.text}; we did not test them. HOVR is our own app. Check the linked page for current details.
        </p>

        <p className="mt-14 text-white/60">
          Claude, Codex, Cursor, Antigravity, Grok, OpenCode and the other names here belong to their owners. HOVR is not affiliated with or endorsed by them.
        </p>
      </main>
    </div>
  )
}
