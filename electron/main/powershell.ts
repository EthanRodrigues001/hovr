export function getSystemPowerShellPath(): string {
  const systemRoot = process.env.SystemRoot || 'C:\\Windows'
  return `${systemRoot}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`
}
