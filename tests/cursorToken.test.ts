import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readCursorToken } from '../electron/main/providers/cursor'

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = (n: number) => `${b64({ alg: 'none' })}.${b64({ exp: 2_000_000_000 + n })}.sig`

describe('readCursorToken from the IDE database', () => {
  let root: string
  let file: string
  let env: NodeJS.ProcessEnv
  const open: DatabaseSync[] = []

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'hovr cursor#'))
    env = { APPDATA: root, HOME: root, USERPROFILE: root, XDG_CONFIG_HOME: root }
    const app =
      process.platform === 'win32'
        ? join(root, 'Cursor')
        : process.platform === 'darwin'
          ? join(root, 'Library', 'Application Support', 'Cursor')
          : join(root, 'cursor')
    file = join(app, 'User', 'globalStorage', 'state.vscdb')
    mkdirSync(dirname(file), { recursive: true })
  })
  afterEach(() => {
    open.splice(0).forEach((db) => db.close())
    rmSync(root, { recursive: true, force: true })
  })

  function create(value: string | Uint8Array | null | undefined, mode = 'WAL'): DatabaseSync {
    const db = new DatabaseSync(file)
    db.exec(`PRAGMA journal_mode=${mode}; CREATE TABLE ItemTable (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)`)
    if (value !== undefined) put(db, value)
    return db
  }
  const put = (db: DatabaseSync, value: string | Uint8Array | null) =>
    db.prepare('INSERT INTO ItemTable VALUES (?, ?)').run('cursorAuth/accessToken', value)
  const listing = () =>
    readdirSync(dirname(file)).map((n) => [n, readFileSync(join(dirname(file), n)).toString('base64')])
  /** Reads the token and checks that Cursor's folder is byte for byte as it was. */
  async function read() {
    const before = listing()
    const auth = await readCursorToken(env)
    expect(listing()).toEqual(before)
    return 'token' in auth ? auth.token : undefined
  }

  it.each([
    ['text', jwt(1)],
    ['blob', Buffer.from(jwt(1))],
    ['quoted', `"${jwt(1)}"`]
  ])('reads a %s value without creating sidecars', async (_, value) => {
    create(value).close()
    expect(await read()).toBe(jwt(1))
  })

  it('sees a token renewed in the write-ahead log', async () => {
    const db = create(jwt(2))
    open.push(db)
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
    put(db, jwt(1))
    // Cursor's own -shm is locked against reading on Windows, so compare names only.
    const names = readdirSync(dirname(file))
    expect(await readCursorToken(env)).toEqual({ token: jwt(1), source: 'ide' })
    expect(readdirSync(dirname(file))).toEqual(names)
  })

  it.each([
    ['no row', undefined],
    ['an empty value', ''],
    ['a null value', null]
  ])('is signed out with %s, even with an old token in the file', async (_, value) => {
    const db = create(jwt(1))
    db.exec('PRAGMA secure_delete=OFF; DELETE FROM ItemTable')
    if (value !== undefined) put(db, value)
    db.close()
    expect(await read()).toBeUndefined()
  })

  it('scans, creating nothing, when the log has no -shm', async () => {
    create(jwt(1)).close()
    writeFileSync(`${file}-wal`, '')
    expect(await read()).toBe(jwt(1))
  })

  it('scans when another process holds the database', async () => {
    const db = create(jwt(1), 'DELETE')
    open.push(db)
    db.exec('BEGIN EXCLUSIVE')
    const auth = await readCursorToken(env)
    // Linux and macOS locks do not stop the scan either.
    expect(auth).toEqual({ token: jwt(1), source: 'ide' })
  })

  it('scans a file SQLite cannot read, and reports a missing one', async () => {
    expect(await read()).toBeUndefined()
    writeFileSync(file, `not a database cursorAuth/accessToken\x01${jwt(1)}\x00`.repeat(20))
    expect(await read()).toBe(jwt(1))
  })
})
