import { describe, expect, it } from 'vitest'
import { accountEnv, isAccount, loginCommand } from '../shared/accounts'

describe('accounts', () => {
  it('points the CLI at its own folder and drops keys that would override the sign-in', () => {
    const env = accountEnv('claude', 'C:\\a', { ANTHROPIC_API_KEY: 'x', PATH: 'p' })
    expect(env).toEqual({ PATH: 'p', CLAUDE_CONFIG_DIR: 'C:\\a', CLAUDE_SECURESTORAGE_CONFIG_DIR: 'C:\\a' })
  })
  it('quotes a folder with an apostrophe for PowerShell', () => {
    expect(loginCommand('codex', "C:\\o'neil")).toBe("$env:CODEX_HOME='C:\\o''neil'; codex login")
  })
  it('keeps the main Cursor and OpenCode sign-ins out of an added account', () => {
    expect(accountEnv('cursor', 'C:\\a', { APPDATA: 'C:\\main', CURSOR_AUTH_TOKEN: 'x' })).toEqual({ APPDATA: 'C:\\a' })
    expect(accountEnv('opencode', 'C:\\a', { OPENCODE_API_KEY: 'x' })).toEqual({ XDG_DATA_HOME: 'C:\\a' })
    expect(loginCommand('cursor', 'C:\\a')).toBe("$env:APPDATA='C:\\a'; cursor-agent login")
  })
  it('refuses an id that could escape the accounts folder', () => {
    expect(isAccount({ id: 'claude-abc1', provider: 'claude', label: 'Work' })).toBe(true)
    expect(isAccount({ id: '../x', provider: 'claude', label: 'Work' })).toBe(false)
    expect(isAccount({ id: 'claude-a', provider: 'claude', label: '  ' })).toBe(false)
  })
})
