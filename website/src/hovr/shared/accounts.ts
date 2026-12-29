/**
 * Extra sign-ins added in hovr. Each one is its own config folder that the tool's CLI is pointed at;
 * the CLI keeps the token there and hovr never sends or stores one itself. Two exceptions: Cursor has no
 * usage command, so its saved token goes to Cursor's dashboard, and OpenCode's pasted Go key is kept
 * (encrypted by Windows) and sent to OpenCode.
 */
import type { UsageWindow } from './usage'

export type AccountProvider = 'claude' | 'codex' | 'grok' | 'cursor' | 'opencode'

export interface Account {
  id: string
  provider: AccountProvider
  label: string
  /** Switched off: its limits are not read. */
  off?: boolean
}

export interface AccountStatus extends Account {
  signedIn: boolean
  email?: string
  plan?: string
  windows: UsageWindow[]
  error?: string
}

export interface PendingAccount {
  provider: AccountProvider
  label: string
}

export function isAccountProvider(v: unknown): v is AccountProvider {
  return v === 'claude' || v === 'codex' || v === 'grok' || v === 'cursor' || v === 'opencode'
}

export function cleanLabel(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 24) : ''
}

/** The id becomes a folder name, so its shape is strict. */
export function isAccount(v: unknown): v is Account {
  if (typeof v !== 'object' || v === null) return false
  const a = v as Record<string, unknown>
  return (
    isAccountProvider(a.provider) &&
    typeof a.id === 'string' &&
    /^(claude|codex|grok|cursor|opencode)-[a-z0-9]+$/.test(a.id) &&
    cleanLabel(a.label) !== '' &&
    (a.off === undefined || typeof a.off === 'boolean')
  )
}

/** Keys that would override the account's own sign-in are dropped. */
const OVERRIDES: Record<AccountProvider, string[]> = {
  claude: ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN'],
  codex: ['OPENAI_API_KEY', 'CODEX_API_KEY', 'CODEX_ACCESS_TOKEN'],
  grok: ['XAI_API_KEY', 'GROK_CODE_XAI_API_KEY'],
  cursor: ['CURSOR_AUTH_TOKEN', 'CURSOR_API_KEY'],
  opencode: ['OPENCODE_API_KEY']
}
const HOME_VARS: Record<AccountProvider, string[]> = {
  claude: ['CLAUDE_CONFIG_DIR', 'CLAUDE_SECURESTORAGE_CONFIG_DIR'],
  codex: ['CODEX_HOME'],
  grok: ['GROK_HOME'],
  cursor: ['APPDATA'],
  opencode: ['XDG_DATA_HOME']
}
export const LOGIN_ARGS: Record<AccountProvider, string[]> = { claude: ['auth', 'login'], codex: ['login'], grok: ['login', '--oauth'], cursor: ['login'], opencode: [] }

export function accountEnv(provider: AccountProvider, dir: string, base: Record<string, string | undefined>): Record<string, string | undefined> {
  const env = { ...base }
  for (const key of OVERRIDES[provider]) delete env[key]
  for (const key of HOME_VARS[provider]) env[key] = dir
  return env
}

/** PowerShell, for someone whose browser did not open. */
export function loginCommand(provider: AccountProvider, dir: string): string {
  const quoted = `'${dir.replace(/'/g, "''")}'`
  const set = HOME_VARS[provider].map((key) => `$env:${key}=${quoted}; `).join('')
  const bin = provider === 'cursor' ? 'cursor-agent' : provider
  return `${set}${bin} ${LOGIN_ARGS[provider].join(' ')}`
}
