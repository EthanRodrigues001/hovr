/**
 * Codex driver.
 *
 * Limits come from Codex's own `codex app-server` (`account/rateLimits/read`), so Codex keeps the
 * sign-in, refreshes it and talks to OpenAI. hovr sends no token anywhere.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { UsageLimits } from '../../../shared/usage'
import { makeUnavailableLimits } from '../../../shared/usageMath'
import { findCli, killCli, spawnCli } from './cli'
import { parseCodexRateLimits } from './codexParse'
import type { ProviderDriver } from './types'
import { exists, expandHome, isRecord, readJsonFile } from './util'

function codexHome(env: NodeJS.ProcessEnv): string {
  const raw = env.CODEX_HOME?.trim()
  return raw ? expandHome(raw) : join(homedir(), '.codex')
}

/** Whether someone is signed in, judged from the local file. Nothing from it is ever sent. */
async function readAuth(env: NodeJS.ProcessEnv): Promise<'chatgpt' | 'apikey' | undefined> {
  const auth = await readJsonFile(join(codexHome(env), 'auth.json'))
  if (!isRecord(auth)) return undefined
  if (isRecord(auth.tokens) && typeof auth.tokens.access_token === 'string') return 'chatgpt'
  return auth.auth_mode === 'apikey' ? 'apikey' : undefined
}

export function findCodex(env: NodeJS.ProcessEnv): Promise<string | undefined> {
  return findCli('codex', env, [join(env.LOCALAPPDATA ?? '', 'Programs', 'OpenAI', 'Codex', 'bin', 'codex.exe')])
}

/** The app-server speaks JSON lines: initialize, then ask for the limits and the account. */
function askAppServer(
  bin: string,
  env: NodeJS.ProcessEnv,
  timeoutMs = 30_000
): Promise<{ limits?: unknown; account?: unknown }> {
  return new Promise((resolve) => {
    const child = spawnCli(bin, ['app-server'], env)
    const out: { limits?: unknown; account?: unknown } = {}
    let waiting = 2
    let buffer = ''
    const send = (message: object): void => void child.stdin?.write(`${JSON.stringify(message)}\n`)
    const done = (): void => {
      clearTimeout(timer)
      child.stdin?.end()
      // It exits on its own once stdin closes; make sure it really did.
      setTimeout(() => killCli(child), 3_000).unref()
      resolve(out)
    }
    const timer = setTimeout(done, timeoutMs)
    child.on('error', done)
    child.on('close', done)
    child.stdin?.on('error', () => {})
    child.stderr?.resume()
    child.stdout?.on('data', (data) => {
      buffer += data
      for (let end = buffer.indexOf('\n'); end >= 0; end = buffer.indexOf('\n')) {
        const line = buffer.slice(0, end)
        buffer = buffer.slice(end + 1)
        let message: unknown
        try {
          message = JSON.parse(line)
        } catch {
          continue
        }
        if (!isRecord(message)) continue
        if (message.id === 1) {
          send({ method: 'initialized' })
          send({ id: 2, method: 'account/rateLimits/read' })
          send({ id: 3, method: 'account/read', params: {} })
        } else if (message.id === 2 || message.id === 3) {
          out[message.id === 2 ? 'limits' : 'account'] = message.result
          if (--waiting === 0) done()
        }
      }
    })
    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'hovr', title: 'HOVR', version: '1' } } })
  })
}

export async function readCodexUsage(env: NodeJS.ProcessEnv = process.env): Promise<UsageLimits> {
  const checkedAt = new Date().toISOString()
  const unavailable = (message: string, reason: 'unsupported' | 'probeFailed' = 'unsupported'): UsageLimits =>
    makeUnavailableLimits({ checkedAt, reason, message })
  const auth = await readAuth(env)
  if (auth === 'apikey') return unavailable('Codex is using an API key, which has no subscription limits.')
  if (!auth) return unavailable('Not signed in to Codex.')
  const bin = await findCodex(env)
  if (!bin) return unavailable('Codex CLI was not found.')
  const { limits, account } = await askAppServer(bin, { ...env, CODEX_HOME: codexHome(env) })
  if (!limits) return unavailable('Codex did not report its limits. Update Codex or sign in again.', 'probeFailed')
  return parseCodexRateLimits(limits, account, new Date().toISOString())
}

export const codexDriver: ProviderDriver = {
  id: 'codex',
  label: 'Codex',
  supportsLimits: true,
  async detect(env = process.env) {
    const installed = (await findCodex(env)) !== undefined || (await exists(codexHome(env)))
    const authenticated = (await readAuth(env)) !== undefined
    return {
      installed,
      authState: authenticated ? 'authenticated' : installed ? 'unauthenticated' : 'unknown',
      ...(installed && !authenticated ? { hint: 'Run `codex login`.' } : {})
    }
  },
  read: readCodexUsage
}
