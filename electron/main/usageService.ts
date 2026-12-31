/**
 * Detection + usage refresh loop.
 *
 * One refresh = for every driver: detect (cheap, local), then, if the tool is
 * installed and enabled, read its limits. A refresh never overlaps another (a slow,
 * stale read can't overwrite a newer one) and `resolveAfterProbe` keeps the last
 * good bars on transient failures. Each tool is published as soon as it answers, and
 * state is pushed to the renderer only when it actually changed.
 */
import type { ProviderId, ProviderStatus, UsageLimits, UsageState } from '../../shared/usage'
import { resolveAfterProbe } from '../../shared/usageMath'
import { accountStatuses, pendingAccount, refreshAccounts } from './accounts'
import { loadSettings } from '../store/settings'
import { runtime } from './config'
import { pushState } from './state'
import { canInstall } from './providers/install'
import { DRIVERS } from './providers/registry'
import { checkAlerts } from './alerts'
import { recordSamples } from './usageSamples'

const usage: Partial<Record<ProviderId, UsageLimits>> = {}
/** Message of the last transient read failure, cleared by the next success. */
const probeErrors = new Map<ProviderId, string>()
let providers: ProviderStatus[] = []
let lastPublished = ''
let running: Promise<void> | null = null
let rerun = false
let timer: NodeJS.Timeout | null = null

/**
 * Be gentle with the providers' (undocumented) usage endpoints. Anything that triggers a refresh —
 * toggling a tool, the tray, the refresh button, the timer, a dev restart — would otherwise hit
 * every endpoint, and Claude's starts answering 429. So each tool is read at most once per
 * `minGap`, and a 429 backs off exponentially (10 min, 20, 40 … up to an hour) instead of retrying.
 */
const MIN_GAP_MS: Partial<Record<ProviderId, number>> = { claude: 5 * 60_000 }
const DEFAULT_GAP_MS = 60_000
const MANUAL_GAP_MS = 30_000
const BACKOFF_START_MS = 10 * 60_000
const BACKOFF_MAX_MS = 60 * 60_000
const lastRead = new Map<ProviderId, number>()
const cooldownUntil = new Map<ProviderId, number>()
const rateLimitHits = new Map<ProviderId, number>()
let forceNext = false

function minutes(ms: number): number {
  return Math.max(1, Math.ceil(ms / 60_000))
}

export function getUsageState(): UsageState {
  return { usage: { ...usage }, providers: [...providers], accounts: accountStatuses(), pendingAccount: pendingAccount() }
}

/** Reads one tool but writes nothing: the returned commit does, so a push can't pair new numbers with an old status. */
async function refreshDriver(driver: (typeof DRIVERS)[number], disabled: ReadonlySet<string>): Promise<() => ProviderStatus> {
  const enabled = !disabled.has(driver.id)
  let detection: Awaited<ReturnType<typeof driver.detect>>
  try {
    detection = await driver.detect()
  } catch {
    detection = { installed: false, authState: 'unknown' as const }
  }

  let limits = usage[driver.id]
  let probeError = probeErrors.get(driver.id)
  if (!enabled || !detection.installed) {
    limits = undefined
    probeError = undefined
  } else if (driver.supportsLimits) {
    const now = Date.now()
    const gap = forceNext ? MANUAL_GAP_MS : (MIN_GAP_MS[driver.id] ?? DEFAULT_GAP_MS)
    const coolUntil = cooldownUntil.get(driver.id) ?? 0
    if (coolUntil > now) {
      // Rate limited earlier: leave the endpoint alone and keep showing the last reading.
      probeError = `Rate limited. Next try in ${minutes(coolUntil - now)} min.`
    } else if (limits && now - (lastRead.get(driver.id) ?? 0) < gap - 10_000) {
      // Read recently enough; reuse it.
    } else {
      lastRead.set(driver.id, now)
      try {
        const probed = await driver.read()
        const next = resolveAfterProbe({ published: limits, probed })
        if (next) limits = next
        const message = probed.unavailable?.message ?? ''
        if (probed.unavailable?.reason === 'probeFailed' && message.startsWith('Rate limited')) {
          const hits = (rateLimitHits.get(driver.id) ?? 0) + 1
          rateLimitHits.set(driver.id, hits)
          const wait = Math.min(BACKOFF_MAX_MS, BACKOFF_START_MS * 2 ** (hits - 1))
          cooldownUntil.set(driver.id, Date.now() + wait)
          probeError = `Rate limited. Next try in ${minutes(wait)} min.`
        } else if (probed.unavailable?.reason === 'probeFailed') {
          probeError = message || 'Could not read limits.'
        } else {
          rateLimitHits.delete(driver.id)
          cooldownUntil.delete(driver.id)
          probeError = undefined
        }
      } catch {
        /* readers never throw; a defect here must not take the loop down */
      }
    }
  }

  if (detection.authState === 'unknown' && detection.installed) detection = await driver.detect().catch(() => detection)

  const status: ProviderStatus = {
    id: driver.id,
    label: driver.label,
    installed: detection.installed,
    ...((await canInstall(driver.id)) ? { installable: true } : {}),
    authState: detection.authState,
    enabled,
    supportsLimits: driver.supportsLimits,
    ...(detection.hint ? { hint: detection.hint } : {}),
    ...(limits?.account ? { account: limits.account } : {}),
    ...(limits?.plan ? { plan: limits.plan } : {}),
    ...(probeError || limits?.unavailable?.message
      ? { lastError: probeError ?? limits?.unavailable?.message }
      : {}),
    ...(probeError && limits && limits.windows.length > 0 ? { stale: true } : {}),
    ...(limits ? { checkedAt: limits.checkedAt } : {})
  }
  return () => {
    if (limits) usage[driver.id] = limits
    else delete usage[driver.id]
    if (probeError) probeErrors.set(driver.id, probeError)
    else probeErrors.delete(driver.id)
    return status
  }
}

async function runRefresh(): Promise<void> {
  const disabled = new Set(loadSettings().disabledProviders)
  const first = providers.length === 0
  const latest = new Map(providers.map((p) => [p.id, p]))
  const publish = (): void => {
    const state = getUsageState()
    const serialized = JSON.stringify(state)
    if (serialized === lastPublished) return
    lastPublished = serialized
    pushState.usage(state)
  }
  const [statuses] = await Promise.all([
    Promise.all(
      DRIVERS.map(async (d) => {
        const status = (await refreshDriver(d, disabled))()
        // Show each tool as it answers. First run: only working ones, so the panel doesn't fill with absent tools.
        if (!first || (status.installed && status.enabled)) {
          latest.set(d.id, status)
          providers = DRIVERS.flatMap((x) => latest.get(x.id) ?? [])
          publish()
        }
        // After the main read, so one vendor is never asked twice at once.
        await refreshAccounts(forceNext, (p) => p === d.id, publish)
        return status
      })
    ),
    refreshAccounts(forceNext, (p) => !DRIVERS.some((d) => d.id === p), publish)
  ])
  providers = statuses
  const state = getUsageState()
  void recordSamples(state)
  checkAlerts(state)
  publish()
}

/** Refresh everything now. Calls made during a run schedule exactly one follow-up run. */
export function refreshUsage(manual = false): Promise<void> {
  if (running) {
    rerun = true
    return running
  }
  forceNext = manual
  running = runRefresh()
    .catch(() => {
      /* keep the loop alive */
    })
    .finally(() => {
      running = null
      if (rerun) {
        rerun = false
        void refreshUsage()
      }
    })
  return running
}

function schedule(): void {
  if (timer) clearInterval(timer)
  const minutes = loadSettings().usageRefreshMinutes
  timer = setInterval(() => void refreshUsage(), minutes * 60_000)
}

/** Call after settings change so toggles and the interval take effect immediately. */
export function onUsageSettingsChanged(): void {
  if (runtime.paused) return // pausing must survive a settings change; resuming restarts polling
  schedule()
  void refreshUsage()
}

export function startUsageService(): void {
  void refreshUsage()
  schedule()
}

export function stopUsageService(): void {
  if (timer) clearInterval(timer)
  timer = null
}
