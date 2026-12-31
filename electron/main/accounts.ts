/** Extra accounts: add (browser sign-in, or a pasted key for OpenCode), rename, switch off, remove, and read. */
import { app, safeStorage } from 'electron'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { accountEnv, cleanLabel, isAccountProvider, loginCommand, LOGIN_ARGS, type Account, type AccountProvider, type AccountStatus, type PendingAccount } from '../../shared/accounts'
import type { UsageLimits } from '../../shared/usage'
import { resolveAfterProbe } from '../../shared/usageMath'
import { loadSettings, saveSettings } from './state'
import { claudeDriver } from './providers/claude'
import { findClaude } from './providers/claudeCli'
import { findCli, killCli, spawnCli } from './providers/cli'
import { codexDriver, findCodex } from './providers/codex'
import { cursorDriver } from './providers/cursor'
import { findGrok, grokDriver } from './providers/grok'
import { opencodeDriver } from './providers/opencode'

const LOGIN_TIMEOUT_MS = 5 * 60_000
/** Same gentleness as the main loop (usageService): Claude answers 429 when asked often. */
const GAP_MS = 5 * 60_000
const MANUAL_GAP_MS = 30_000

const TOOLS = {
  claude: { driver: claudeDriver, find: findClaude },
  codex: { driver: codexDriver, find: findCodex },
  grok: { driver: grokDriver, find: findGrok },
  cursor: {
    driver: cursorDriver,
    find: (env: NodeJS.ProcessEnv) => findCli('cursor-agent', env, [join(env.LOCALAPPDATA ?? '', 'cursor-agent', 'cursor-agent.cmd')])
  },
  opencode: { driver: opencodeDriver, find: async () => undefined }
}
const dirOf = (id: string): string => join(app.getPath('userData'), 'accounts', id)
const keyFile = (id: string): string => join(dirOf(id), 'key.bin')

async function envOf(p: AccountProvider, id: string): Promise<NodeJS.ProcessEnv> {
  const env = accountEnv(p, dirOf(id), process.env)
  if (p !== 'opencode') return env
  const key = await readFile(keyFile(id)).then((b) => safeStorage.decryptString(b)).catch(() => undefined)
  return { ...env, OPENCODE_API_KEY: key }
}

const seen = new Map<string, { at: number; signedIn: boolean; limits?: UsageLimits }>()
let pending: (PendingAccount & { id: string; cancelled: boolean }) | null = null

export function pendingAccount(): PendingAccount | undefined {
  return pending && !pending.cancelled ? { provider: pending.provider, label: pending.label } : undefined
}

export function accountStatuses(): AccountStatus[] {
  return loadSettings().accounts.map((a) => {
    const hit = seen.get(a.id)
    const limits = hit?.limits
    return {
      ...a,
      signedIn: hit?.signedIn ?? true,
      ...(limits?.account ? { email: limits.account } : {}),
      ...(limits?.plan ? { plan: limits.plan } : {}),
      windows: limits?.windows ?? [],
      ...(limits?.unavailable?.message ? { error: limits.unavailable.message } : {})
    }
  })
}

async function readAccount(a: Account, manual: boolean): Promise<void> {
  const env = await envOf(a.provider, a.id)
  const { driver } = TOOLS[a.provider]
  const signedIn = (await driver.detect(env)).authState === 'authenticated'
  const hit = seen.get(a.id)
  if (a.off || !signedIn || (hit?.limits && Date.now() - hit.at < (manual ? MANUAL_GAP_MS : GAP_MS))) {
    seen.set(a.id, { at: hit?.at ?? 0, signedIn, limits: signedIn ? hit?.limits : undefined })
    return
  }
  const probed = await driver.read(env)
  const next = resolveAfterProbe({ published: hit?.limits, probed })
  seen.set(a.id, { at: Date.now(), signedIn, limits: next ? { ...next, account: next.account ?? hit?.limits?.account } : hit?.limits })
}

export async function refreshAccounts(manual: boolean, wanted: (provider: string) => boolean, onRead: () => void): Promise<void> {
  const accounts = loadSettings().accounts.filter((a) => wanted(a.provider))
  await Promise.all(accounts.map((a) => readAccount(a, manual).then(onRead).catch(() => {})))
}

/** Checks a pasted OpenCode Go key with one read, then saves it encrypted. */
async function addKey(id: string, rawKey: unknown): Promise<string | undefined> {
  const key = typeof rawKey === 'string' ? rawKey.trim() : ''
  if (!/^\S{8,500}$/.test(key)) return 'Paste an OpenCode Go key.'
  if (!safeStorage.isEncryptionAvailable()) return 'Windows cannot encrypt the key, so it was not saved.'
  const limits = await opencodeDriver.read({ ...accountEnv('opencode', dirOf(id), process.env), OPENCODE_API_KEY: key })
  if (limits.unavailable) return limits.unavailable.message ?? 'OpenCode did not accept the key.'
  await mkdir(dirOf(id), { recursive: true })
  await writeFile(keyFile(id), safeStorage.encryptString(key))
  return undefined
}

/** Runs the sign-in hidden (it opens the browser) and waits until the account's folder is signed in. */
export async function addAccount(provider: AccountProvider, rawLabel: string, onChange: () => void, key?: string): Promise<{ ok: boolean; message?: string }> {
  const label = cleanLabel(rawLabel)
  if (!isAccountProvider(provider) || !label) return { ok: false, message: 'Give the account a name.' }
  if (pending) return { ok: false, message: 'Finish the other sign-in first.' }
  const job = { id: `${provider}-${Date.now().toString(36)}`, provider, label, cancelled: false }
  pending = job
  let added = false
  try {
    if (provider === 'opencode') {
      onChange()
      const problem = await addKey(job.id, key)
      if (problem) return { ok: false, message: problem }
      added = true
      saveSettings({ accounts: [...loadSettings().accounts, { id: job.id, provider, label }] })
      return { ok: true }
    }
    const env = await envOf(provider, job.id)
    const bin = await TOOLS[provider].find(env)
    if (!bin) return { ok: false, message: provider === 'cursor' ? 'Install the Cursor command line (cursor-agent) first.' : 'The command line was not found.' }
    await mkdir(dirOf(job.id), { recursive: true })
    onChange()
    const child = spawnCli(bin, LOGIN_ARGS[provider], env)
    child.on('error', () => {})
    child.stdin?.on('error', () => {})
    child.stdout?.resume()
    child.stderr?.resume()
    const closed = new Promise<void>((resolve) => child.once('close', () => resolve()))
    const deadline = Date.now() + LOGIN_TIMEOUT_MS
    // The folder is polled, not the process: the copied command may finish the sign-in instead.
    while (!added && !job.cancelled && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      added = (await TOOLS[provider].driver.detect(env)).authState === 'authenticated'
    }
    // Let the CLI finish writing before it is stopped.
    if (added) await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, 8000))])
    killCli(child)
    if (!added) return job.cancelled ? { ok: false } : { ok: false, message: 'Sign-in did not finish.' }
    saveSettings({ accounts: [...loadSettings().accounts, { id: job.id, provider, label }] })
    return { ok: true }
  } catch {
    return { ok: false, message: 'Sign-in could not start.' }
  } finally {
    if (!added) await rm(dirOf(job.id), { recursive: true, force: true }).catch(() => {})
    pending = null
  }
}

export function cancelAccount(): void {
  if (pending) pending.cancelled = true
}

export function pendingCommand(): string {
  return pending ? loginCommand(pending.provider, dirOf(pending.id)) : ''
}

export function updateAccount(id: string, patch: { label?: string; off?: boolean }): void {
  saveSettings({
    accounts: loadSettings().accounts.map((a) =>
      a.id === id ? { ...a, label: cleanLabel(patch.label) || a.label, off: patch.off ?? a.off } : a
    )
  })
}

/** Deletes only hovr's own folder for the account. */
export async function removeAccount(id: string): Promise<void> {
  const accounts = loadSettings().accounts
  if (!accounts.some((a) => a.id === id)) return
  await rm(dirOf(id), { recursive: true, force: true })
  seen.delete(id)
  saveSettings({ accounts: accounts.filter((a) => a.id !== id) })
}
