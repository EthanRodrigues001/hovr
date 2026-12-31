import type { ProviderId } from './usage'

/** The vendors' own Windows install scripts (the ones T3 Code runs). Shown under the Install button. */
export const INSTALL_SCRIPTS: Partial<Record<ProviderId, string>> = {
  claude: 'irm https://claude.ai/install.ps1 | iex',
  codex: "$env:CODEX_NON_INTERACTIVE='1'; irm https://chatgpt.com/codex/install.ps1 | iex",
  antigravity: 'irm https://antigravity.google/cli/install.ps1 | iex'
}
