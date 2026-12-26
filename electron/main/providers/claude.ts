/**
 * Claude Code driver.
 *
 * Limits come from Claude Code itself (`claude -p /usage`, see claudeCli.ts). The credentials file
 * is only looked at locally, to know whether someone is signed in: nothing from it is ever sent.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { UsageLimits } from '../../../shared/usage'
import { makeUnavailableLimits } from '../../../shared/usageMath'
import { findClaude, readClaudeEmail, readClaudeUsageViaCli } from './claudeCli'
import type { ProviderDriver } from './types'
import { exists, isRecord, readJsonFile } from './util'

function configDir(env: NodeJS.ProcessEnv): string {
  return env.CLAUDE_CONFIG_DIR?.trim() || join(homedir(), '.claude')
}

async function readSignIn(env: NodeJS.ProcessEnv): Promise<{ plan?: string } | undefined> {
  const parsed = await readJsonFile(join(configDir(env), '.credentials.json'))
  const oauth = isRecord(parsed) && isRecord(parsed.claudeAiOauth) ? parsed.claudeAiOauth : undefined
  if (typeof oauth?.accessToken !== 'string' || !oauth.accessToken.trim()) return undefined
  const sub = typeof oauth.subscriptionType === 'string' ? oauth.subscriptionType.trim() : ''
  return sub ? { plan: sub.charAt(0).toUpperCase() + sub.slice(1) } : {}
}

export async function readClaudeUsage(env: NodeJS.ProcessEnv = process.env): Promise<UsageLimits> {
  const signIn = await readSignIn(env)
  if (!signIn) {
    return makeUnavailableLimits({
      checkedAt: new Date().toISOString(),
      reason: 'unsupported',
      message: 'Not signed in to Claude Code.'
    })
  }
  const [limits, account] = await Promise.all([readClaudeUsageViaCli(env), readClaudeEmail(env)])
  return { ...limits, ...(signIn.plan ? { plan: signIn.plan } : {}), ...(account ? { account } : {}) }
}

export const claudeDriver: ProviderDriver = {
  id: 'claude',
  label: 'Claude Code',
  supportsLimits: true,
  async detect(env = process.env) {
    const installed = (await findClaude(env)) !== undefined || (await exists(configDir(env)))
    const authenticated = (await readSignIn(env)) !== undefined
    return {
      installed,
      authState: authenticated ? 'authenticated' : installed ? 'unauthenticated' : 'unknown',
      ...(installed && !authenticated ? { hint: 'Run `claude` and sign in.' } : {})
    }
  },
  read: readClaudeUsage
}
