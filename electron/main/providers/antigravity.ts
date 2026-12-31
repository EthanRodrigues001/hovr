/**
 * Antigravity driver.
 *
 * Limits come from Google's own CLI (`agy usage --json`). Google's terms forbid using Antigravity
 * tokens in other software and calling its internal APIs, so hovr never reads a token.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { UsageLimits } from '../../../shared/usage'
import { makeUnavailableLimits, makeUsageLimits } from '../../../shared/usageMath'
import { parseAgyUsage } from './antigravityParse'
import { findCli, runCli } from './cli'
import type { ProviderDriver } from './types'
import { exists } from './util'

// The sign-in sits in the OS keychain, so it is only known after asking the CLI once.
let signedIn: boolean | undefined
// CLIs that have the `usage` command. An older agy would take "usage" as a prompt and spend quota.
const hasUsage = new Set<string>()

function findAgy(env: NodeJS.ProcessEnv): Promise<string | undefined> {
  return findCli('agy', env, [join(env.LOCALAPPDATA ?? '', 'agy', 'bin', 'agy.exe')])
}

export async function readAntigravityUsage(env: NodeJS.ProcessEnv = process.env): Promise<UsageLimits> {
  const checkedAt = new Date().toISOString()
  const unavailable = (message: string, reason: 'unsupported' | 'probeFailed' = 'unsupported'): UsageLimits =>
    makeUnavailableLimits({ checkedAt, reason, message })
  const bin = await findAgy(env)
  if (!bin) return unavailable('Limits need the Antigravity CLI (agy).')
  const quiet = { ...env, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' }
  if (!hasUsage.has(bin)) {
    const help = await runCli(bin, ['usage', '--help'], quiet, 20_000)
    if (!/account quota usage/i.test(help.stdout + help.stderr)) return unavailable('Update the Antigravity CLI to see limits.')
    hasUsage.add(bin)
  }
  const res = await runCli(bin, ['usage', '--json'], quiet)
  if (!res.ok && /sign in|authentication required/i.test(res.stdout + res.stderr)) {
    signedIn = false
    return unavailable('Run `agy` and sign in.')
  }
  let body: unknown
  try {
    body = JSON.parse(res.stdout)
  } catch {
    return unavailable('Antigravity did not report its limits.', 'probeFailed')
  }
  const windows = parseAgyUsage(body)
  if (windows.length === 0) return unavailable('Antigravity did not return usable quota information.', 'probeFailed')
  signedIn = true
  return makeUsageLimits({ checkedAt: new Date().toISOString(), windows })
}

export const antigravityDriver: ProviderDriver = {
  id: 'antigravity',
  label: 'Antigravity',
  supportsLimits: true,
  async detect(env = process.env) {
    const home = env.USERPROFILE || env.HOME || homedir()
    const installed =
      (await findAgy(env)) !== undefined ||
      (await exists(join(home, '.antigravity'))) ||
      (await exists(join(home, '.gemini', 'antigravity')))
    return {
      installed,
      authState: signedIn === true ? 'authenticated' : signedIn === false ? 'unauthenticated' : 'unknown',
      ...(installed && signedIn === false ? { hint: 'Run `agy` and sign in.' } : {})
    }
  },
  read: readAntigravityUsage
}
