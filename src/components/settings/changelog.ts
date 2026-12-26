/** "What's new" on the Updates page. Add the new version at the top before each release. */
export const CHANGELOG: ReadonlyArray<{ version: string; date: string; title: string; changes: readonly string[] }> = [
  { version: '1.0.4', date: '1 Nov', title: 'Notch picker and Timeline', changes: ['Pick which tools show in the notch', 'Timeline shows the next limit window, with tooltips', 'Tooltips and a clearer pace marker on usage rows', 'Smoother animation setting'] },
  { version: '1.0.3', date: '31 Oct', title: 'Silent updates', changes: ['Updates install silently and reopen HOVR', 'HOVR repairs its Start Menu shortcut'] },
  { version: '1.0.2', date: '31 Oct', title: 'Updates and tray', changes: ['Updates tab and an update button in the notch', 'Check for updates and an Enabled switch in the tray', 'Checks every 4 hours'] },
  { version: '1.0.1', date: '31 Oct', title: 'New Timeline', changes: ['Redesigned Timeline, a week at a time', 'Provider filter, and click a bar to pin it'] },
  { version: '1.0.0', date: '31 Oct', title: 'First release', changes: ['Usage limits for your AI tools in a notch'] }
]
