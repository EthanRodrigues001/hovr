/**
 * Grok (xAI CLI) driver.
 *
 * Limits come from the CLI's own `grok usage --json`, so Grok keeps the sign-in and applies its own
 * config and environment. hovr sends no token anywhere.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { UsageLimits } from '../../../shared/usage'
import { makeUnavailableLimits } from '../../../shared/usageMath'
import { findCli, runCli } from './cli'
import { parseGrokUsage } from './grokParse'
import type { ProviderDriver } from './types'
import { exists, expandHome, isRecord, readJsonFile } from './util'

// CLIs that have the `usage` command. An older grok would take "usage" as a prompt and spend quota.
const hasUsage = new Set<string>()

function grokHome(env: NodeJS.ProcessEnv): string {
  const raw = env.GROK_HOME?.trim()
  return raw ? expandHome(raw) : join(homedir(), '.grok')
}

export function findGrok(env: NodeJS.ProcessEnv): Promise<string | undefined> {
  const name = process.platform === 'win32' ? 'grok.exe' : 'grok'
  // An added account has its own GROK_HOME; the program itself stays in the default one.
  return findCli('grok', env, [join(grokHome(env), 'bin', name), join(homedir(), '.grok', 'bin', name)])
}

export async function readGrokUsage(env: NodeJS.ProcessEnv = process.env): Promise<UsageLimits> {
  const checkedAt = new Date().toISOString()
  const unavailable = (message: string, reason: 'unsupported' | 'probeFailed' = 'unsupported'): UsageLimits =>
    makeUnavailableLimits({ checkedAt, reason, message })
  const bin = await findGrok(env)
  if (!bin) return unavailable('Grok CLI was not found.')
  if (!hasUsage.has(bin)) {
    const help = await runCli(bin, ['usage', '--help'], env, 20_000)
    if (!/usage limit/i.test(help.stdout)) return unavailable('Update the Grok CLI to see limits.')
    hasUsage.add(bin)
  }
  const res = await runCli(bin, ['usage', '--json'], env)
  if (!res.ok && /not signed in/i.test(res.stdout + res.stderr)) return unavailable('Not signed in to Grok.')
  let body: unknown
  try {
    body = JSON.parse(res.stdout)
  } catch {
    return unavailable('Grok did not report its limits.', 'probeFailed')
  }
  return parseGrokUsage(body, new Date().toISOString())
}

export const grokDriver: ProviderDriver = {
  id: 'grok',
  label: 'Grok',
  supportsLimits: true,
  async detect(env = process.env) {
    const installed = (await findGrok(env)) !== undefined || (await exists(grokHome(env)))
    // Only checked for presence; nothing in the file is sent.
    const auth = await readJsonFile(join(grokHome(env), 'auth.json'))
    const authenticated = isRecord(auth) && Object.keys(auth).length > 0
    return {
      installed,
      authState: authenticated ? 'authenticated' : installed ? 'unauthenticated' : 'unknown',
      ...(installed && !authenticated ? { hint: 'Run `grok` and sign in.' } : {})
    }
  },
  read: readGrokUsage
}
