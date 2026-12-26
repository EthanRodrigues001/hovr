/**
 * Runs a tool's own CLI. hovr asks the CLI for usage instead of reading its token:
 * the vendor's program keeps the sign-in and talks to its own service.
 */
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { tmpdir } from 'node:os'
import { exists, findOnPath } from './util'

/**
 * PATH first, then the installer's own folder (apps started from the Start menu often have a stale
 * PATH). On Windows only real executables count: npm also drops an extensionless shell script.
 */
export async function findCli(
  name: string,
  env: NodeJS.ProcessEnv,
  fallbacks: readonly string[] = []
): Promise<string | undefined> {
  const names = process.platform === 'win32' ? [`${name}.exe`, `${name}.cmd`] : [name]
  const onPath = await findOnPath(names, env)
  if (onPath) return onPath
  for (const path of fallbacks) if (await exists(path)) return path
  return undefined
}

/** A `.cmd` shim needs the shell. `args` must be fixed strings from this code, never user input. */
export function spawnCli(bin: string, args: readonly string[], env: NodeJS.ProcessEnv): ChildProcess {
  const options = { env, cwd: tmpdir(), windowsHide: true } as const
  return /\.(cmd|bat)$/i.test(bin)
    ? spawn(`"${bin}" ${args.join(' ')}`, { ...options, shell: true })
    : spawn(bin, [...args], options)
}

/** Kill the whole tree: ending the shell alone would leave the CLI running. */
export function killCli(child: ChildProcess): void {
  if (child.exitCode !== null || child.pid === undefined) return
  if (process.platform === 'win32') execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {})
  else child.kill('SIGKILL')
}

export interface CliResult {
  ok: boolean
  stdout: string
  stderr: string
}

/** One run with stdin closed, so a CLI that wants to sign in or chat can never wait on us. */
export function runCli(
  bin: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  timeoutMs = 45_000
): Promise<CliResult> {
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    let child: ChildProcess
    try {
      child = spawnCli(bin, args, env)
    } catch {
      resolve({ ok: false, stdout, stderr })
      return
    }
    const done = (ok: boolean): void => {
      clearTimeout(timer)
      resolve({ ok, stdout, stderr })
    }
    const timer = setTimeout(() => {
      killCli(child)
      done(false)
    }, timeoutMs)
    child.stdin?.on('error', () => {})
    child.stdin?.end()
    child.stdout?.on('data', (d) => (stdout += d))
    child.stderr?.on('data', (d) => (stderr += d))
    child.on('error', () => done(false))
    child.on('close', (code) => done(code === 0))
  })
}
