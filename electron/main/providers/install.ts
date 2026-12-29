/**
 * "Install" button: runs the vendor's own Windows install script (the same ones T3 Code runs).
 * The commands are fixed here; the renderer only names a provider.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import { INSTALL_SCRIPTS } from '../../../shared/installers'
import type { InstallResult, ProviderId } from '../../../shared/usage'
import { findCli, runCli, system32 } from './cli'

export const INSTALLERS: Partial<Record<ProviderId, { bin: string; script: string; dir: (env: NodeJS.ProcessEnv) => string }>> = {
  claude: {
    bin: 'claude',
    script: INSTALL_SCRIPTS.claude!,
    dir: (env) => join(env.USERPROFILE ?? homedir(), '.local', 'bin')
  },
  codex: {
    bin: 'codex',
    script: INSTALL_SCRIPTS.codex!,
    dir: (env) => join(env.LOCALAPPDATA ?? '', 'Programs', 'OpenAI', 'Codex', 'bin')
  },
  antigravity: {
    bin: 'agy',
    script: INSTALL_SCRIPTS.antigravity!,
    dir: (env) => join(env.LOCALAPPDATA ?? '', 'agy', 'bin')
  }
}

/** `id` comes from the renderer: only our own entries count, not `constructor` and friends. */
const installer = (id: ProviderId) => (Object.hasOwn(INSTALLERS, id) ? INSTALLERS[id] : undefined)

/** True when hovr has an installer for this tool and its program is not on this PC. */
export async function canInstall(id: ProviderId, env: NodeJS.ProcessEnv = process.env): Promise<boolean> {
  const tool = installer(id)
  if (!tool || process.platform !== 'win32') return false
  return (await findCli(tool.bin, env, [join(tool.dir(env), `${tool.bin}.exe`)])) === undefined
}

const running = new Map<ProviderId, Promise<InstallResult>>()

async function run(id: ProviderId): Promise<InstallResult> {
  const tool = installer(id)
  if (!tool || process.platform !== 'win32') return { ok: false, message: 'HOVR cannot install this tool.' }
  const res = await runCli(
    system32('WindowsPowerShell', 'v1.0', 'powershell.exe'),
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', `$ErrorActionPreference='Stop'; ${tool.script}`],
    process.env,
    15 * 60_000
  )
  // The program being there is what counts: some installers exit non-zero after a good install.
  if (!(await canInstall(id))) return { ok: true }
  const last = (res.stderr || res.stdout).trim().split(/\r?\n/)[0]?.slice(0, 200)
  return { ok: false, message: last || 'The installer did not finish.' }
}

/** One run per tool, however many times the button is pressed. */
export function installCli(id: ProviderId): Promise<InstallResult> {
  let job = running.get(id)
  if (!job) {
    job = run(id).finally(() => running.delete(id))
    running.set(id, job)
  }
  return job
}
