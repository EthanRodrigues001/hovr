<p align="center">
  <img src=".github/assets/banner.png?v=4" alt="HOVR" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/EthanRodrigues001/hovr/releases/latest"><img alt="Latest release" src="https://shieldcn.dev/github/release/EthanRodrigues001/hovr.svg?variant=secondary&size=xs&height=20" /></a>
  <a href="https://github.com/EthanRodrigues001/hovr/releases"><img alt="Downloads" src="https://shieldcn.dev/github/dt/EthanRodrigues001/hovr.svg?variant=secondary&size=xs&height=20" /></a>
  <a href="LICENSE"><img alt="Apache-2.0 license" src="https://shieldcn.dev/github/license/EthanRodrigues001/hovr.svg?variant=secondary&size=xs&height=20" /></a>
  <a href="https://github.com/EthanRodrigues001/hovr/commits/main"><img alt="Last commit" src="https://shieldcn.dev/github/last-commit/EthanRodrigues001/hovr.svg?variant=secondary&size=xs&height=20" /></a>
  <a href="#install"><img alt="Windows x64" src="https://shieldcn.dev/badge/Windows-x64-0078d4.svg?logo=windows&variant=secondary&size=xs&height=20" /></a>
  <a href="https://www.electronjs.org"><img alt="Built with Electron 45" src="https://shieldcn.dev/badge/Electron-45-47848f.svg?logo=electron&variant=secondary&size=xs&height=20" /></a>
</p>

<p align="center">
  <b>HOVR</b> is a free, open source Windows app that shows how much of your Claude Code, Codex and Cursor usage limits are left, in a small notch at the top of your screen.<br/>
  Hover it for every limit, when each one resets, and which will run out first. Nothing to set up. It also types what you say, on your PC.
</p>

<p align="center">
  <a href="https://hovr-ten.vercel.app">Website</a> ·
  <a href="https://hovr-ten.vercel.app/facts">Facts and comparison</a> ·
  <a href="#install">Install</a> ·
  <a href="#features">Features</a> ·
  <a href="#voice-typing">Voice typing</a> ·
  <a href="#supported-tools">Supported tools</a> ·
  <a href="#performance-and-testing">Performance</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#develop">Develop</a> ·
  <a href="#credits-and-licence">Credits</a>
</p>

---

<p align="center">
  <img src=".github/assets/demo.webp?v=2" alt="HOVR demo on a Windows desktop: the notch opens into the usage card, then the analytics, a limit alert, voice typing into Notepad, and the settings" width="100%" />
</p>

<p align="center"><sub>A 58-second tour on a loop: usage card, analytics, alerts, voice typing, settings.</sub></p>

## Why HOVR

Your Claude, Codex or Cursor limits live behind a different screen in every tool, and you usually find out you are out when a request fails. HOVR keeps them in one place that is always one hover away, and tells you before you run dry.

- **It finds your tools by itself.** It uses the sign-ins they already keep, so there is no account, key or config to enter.
- **It shows pace, not just a number.** A white marker on each bar shows where an even spend would be right now, so you can see you are burning too fast while there is still time to slow down.
- **It stays out of the way.** The notch is a small pill, it hides over fullscreen apps, and it polls gently so it does not trigger rate limits.

HOVR does not track anything for you, run a server, or send your usage anywhere. It is Windows only, and it does not change your tools' settings or sign-in files.

> [!NOTE]
> **Status:** actively maintained, currently version 1.1.0. Tested on Windows 11. It asks each tool's own command line where one can report usage; a tool changing its output or endpoint can break that provider until HOVR is updated. HOVR shows a message in that case, not wrong numbers.

## Install

HOVR is for **Windows** (x64).

1. Download **`HOVR-Setup-1.1.0.exe`** from the [latest release](https://github.com/EthanRodrigues001/hovr/releases/latest).
2. Run it and press **Install**. It installs for your account only and needs no admin rights. HOVR opens when it finishes.

Running the setup again on a PC that already has HOVR offers **Reinstall** or **Uninstall**; your settings are kept when you uninstall. HOVR checks for updates every few hours and installs them when you quit, or from the update button in the notch header.

> [!IMPORTANT]
> The installer is not code-signed yet, so Windows SmartScreen may say "Windows protected your PC". Choose **More info**, then **Run anyway**.

**Open it** by hovering the pill at the top of the screen, pressing **Alt + C**, or clicking the tray icon.

## Features

- **At-a-glance pill.** The collapsed notch shows what is left on the limit you will hit first, as a small ring with the number inside. Settings → Appearance → *Tools in the notch* picks which tools appear.
- **Every limit in one card.** Session, weekly, monthly and per-model windows, each as a bar of what is **left**, with the reset countdown inside it. Hover any part for the detail.
- **Forecast.** Which limits will run out before they reset, when, and how long they stay locked.
- **Spend.** Tokens and estimated API cost per day and per model, read from your tools' local session logs.
- **Timeline.** Every limit window on a time axis, as a Gantt chart, a calendar of resets or your activity.
- **Monitor.** One chart per tool: the readings HOVR saved while running, and a dashed line for where the recent pace leads.
- **Alerts.** A Windows notification when a limit is nearly used up or will run out early. Each alert shows once per window and survives restarts. *Send test* in Settings checks that it reaches you.
- **Voice typing.** Hold a key, speak, and your words are typed into the app you are in. It runs on your PC. See [Voice typing](#voice-typing).
- **Smoother animation.** An optional setting that draws with your graphics card. Helps on large screens and while screen recording.

<table>
  <tr>
    <td width="50%"><img src=".github/assets/notch.png" alt="Four closed notch styles (Percentages, Compact, Edge glow, and Mini as a Dynamic Island), each with the dictation pill in a different state" /><br/><sub><b>Notch and pill.</b> Four closed styles, and the pill while you dictate.</sub></td>
    <td width="50%"><img src=".github/assets/settings.png" alt="Settings: tiles for providers, voice typing, dictation look, voice model and my words" /><br/><sub><b>Settings.</b> The things you change most, on one screen.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src=".github/assets/usage.png" alt="The usage card: session, weekly and monthly bars with a pace marker on each, and a warning where a limit will run out early" /><br/><sub><b>Usage.</b> What is left in each window, and the white marker for an even spend.</sub></td>
    <td width="50%"><img src=".github/assets/forecast.png" alt="Forecast: which limits run out before they reset" /><br/><sub><b>Forecast.</b> Which limits run out early, and when.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src=".github/assets/spend.png" alt="Spend: daily cost and cost by model" /><br/><sub><b>Spend.</b> Tokens and estimated cost per day and per model.</sub></td>
    <td width="50%"><img src=".github/assets/timeline.png" alt="Timeline: every limit window on one time axis" /><br/><sub><b>Timeline.</b> Every limit window on a time axis.</sub></td>
  </tr>
</table>

<p align="center"><sub>Screenshots use sample data.</sub></p>

## Voice typing

HOVR includes free voice dictation for Windows that transcribes on your PC. Hold **Ctrl + Space**, say what you want, let go. The words are typed into whatever app has focus. It is **off until you turn it on**, so nothing listens or loads until then.

<table>
  <tr>
    <td width="50%"><img src=".github/assets/voice.png" alt="Settings, Voice typing: the on switch, the Hold, Tap and Both press styles, the shortcut and the microphone" /><br/><sub><b>Voice typing.</b> The switch, the press style, the shortcut and the microphone.</sub></td>
    <td width="50%"><img src=".github/assets/voice-look.png" alt="Settings, Dictation look: the notch while you talk, with live words, and the five voice animations" /><br/><sub><b>Dictation look.</b> The notch while you talk, with the words as you say them.</sub></td>
  </tr>
</table>

<p align="center"><sub>Screenshots use sample data.</sub></p>

### Turn it on

1. Open Settings → **Voice typing** and switch it on. A two-minute **setup tour** downloads a speech model (once), checks live that your microphone hears you, and lets you try a real dictation.
2. Pick how the key works. **Both** (the default) means hold for a quick line, or tap once to talk hands-free and tap again to finish. **Hold** and **Tap** do one or the other.
3. Change the shortcut if Ctrl + Space is taken by another app.

**Esc** cancels a hands-free recording. A key you are holding has no cancel: let go, or just keep what you said.

### Pick a model

| Model | Languages | Size | Notes |
| --- | --- | --- | --- |
| Parakeet Unified English | English | 0.45 to 0.7 GB | The default. Works while you speak, so text arrives fast. |
| Moonshine Streaming Small | English | about 0.2 GB | Smallest, also works while you speak. |
| Parakeet TDT v3 | 25 European languages | 0.45 to 0.7 GB | A good multilingual pick. |
| Whisper Small | About 100 languages | 0.16 to 0.26 GB | Small, wide language support. |
| Whisper Large v3 Turbo | About 100 languages | 0.5 to 0.85 GB | The most accurate, but slow without a GPU. |

Models run on your PC, on a Vulkan graphics card when there is one and on the CPU otherwise; HOVR chooses. You switch models in Settings → **Voice model**. On the CPU a loaded model uses about 1 GB of memory; HOVR unloads it after two idle minutes, which you can change in Voice output.

### Make it yours

Settings → **Voice output** has: skip "um" and "uh" (English only), press Enter after pasting, put your clipboard back after pasting, and show dictations in Win+V history (never synced to the cloud). **My words** teaches it names and spellings. **Dictation look** changes the voice animation, colour and background, and shows the words as you say them.

### Troubleshooting

| Symptom | Check |
| --- | --- |
| The shortcut does nothing | Is Voice typing switched on? Is another app using the same shortcut? Pick a different one. |
| It listens but nothing is typed | The app you are typing into may be running as administrator. Windows blocks typing into it from a normal app. |
| It hears the wrong microphone | Settings → Voice typing → Microphone. |
| It will not start, or says no model | Settings → Voice model: download or pick one. Model downloads come from `huggingface.co`, which a work network may block. |
| It is slow | Use a smaller model, or one of the Parakeet or Moonshine models, which work while you speak. |

## Supported tools

| Tool | Live limits | Where HOVR reads them |
| --- | --- | --- |
| Claude Code | Session, weekly, per-model weekly | Claude Code's own `/usage` |
| Codex | Session, weekly or monthly (by plan) | Codex's own `codex app-server` |
| Cursor | Overall, Cursor-model and other-model pools | Cursor CLI or IDE login → `api2.cursor.sh` |
| Antigravity | 5-hour and weekly quotas | `agy usage` |
| Grok | Credits for the billing period | `grok usage` |
| OpenCode | Go plan session, weekly and monthly | OpenCode Go key → `opencode.ai` |
| Muse, Pi, Fx, Devin, Droid, Copilot, Gemini CLI | Detected only (no usage source is known) | PATH or config folder |

Spend history comes from the local session logs of Claude Code, Codex and Antigravity, and from Cursor's dashboard.

## Performance and testing

### Faster in the next release

These are merged but are not in the 1.1.0 installer. Each figure is a median from a test setup on one PC, not from everyday use.

| What | Before → after | Measured on |
| --- | --- | --- |
| A tool hangs: the others show new numbers ([#48](https://github.com/EthanRodrigues001/hovr/pull/48)) | 93.2 s → about 1.0 s | Stand-in tools, Claude hanging |
| Analytics opens on a stalled network with day-old prices ([#49](https://github.com/EthanRodrigues001/hovr/pull/49)) | 15.09 s → 19 ms | 10,000 records, local mock server |
| First open of Settings after launch: voice models listed ([#57](https://github.com/EthanRodrigues001/hovr/pull/57)) | 554 → 31 ms, voice engine memory 360 → 89 MB | Real engine, no model loaded |
| Finding installed tools, each refresh ([#47](https://github.com/EthanRodrigues001/hovr/pull/47)) | 602 → 46 ms, CPU 1,687 → 63 ms | A real 65-folder PATH |
| Reading the Cursor app's sign-in, each refresh ([#53](https://github.com/EthanRodrigues001/hovr/pull/53)) | 885 → 11 ms | Synthetic 200 MB database (3 MB: 19 → 8 ms) |
| Reading saved history for Forecast and Monitor ([#46](https://github.com/EthanRodrigues001/hovr/pull/46)) | 142 → 26 ms | 40 days of samples, in Node rather than the app |
| Settings open and untouched: CPU used per second ([#52](https://github.com/EthanRodrigues001/hovr/pull/52)) | 743–1,388 → 12–25 ms | Five pages, software drawing, sample data |
| Analytics after a large log grows ([#51](https://github.com/EthanRodrigues001/hovr/pull/51)) | 1,093 → 34 ms | A 230 MB log with 10 KB added |
| Saving history after one log changes ([#58](https://github.com/EthanRodrigues001/hovr/pull/58)) | 17.8 MB → 20 KB written | 900 logs, 95,000 records |
| Spend with a very large history ([#45](https://github.com/EthanRodrigues001/hovr/pull/45)) | failed → loads in 1.7 s | 220,000 synthetic records, first load |

### What was tested

- **1.1.0, on one Windows PC:** upgrading from 1.0.4 kept settings and history; first-run setup, model download and dictation into another app worked (played speech, scripted keys); uninstalling kept the tools' sign-ins; after an hour running, no tool processes were left over.
- **Not tested yet:** a real keyboard and voice, a blocked microphone, and 1.0.4 updating itself from the public release. The speed changes above passed type checks, tests and a build, but were not tried by hand in the app.

## Privacy

For Claude Code, Codex, Antigravity and Grok, HOVR runs the tool's own command-line program and reads the answer, so the tool keeps your sign-in and talks to its own service. For Cursor and OpenCode, which have no such command, HOVR reads their saved sign-in or key and sends it only to that service. It never modifies those files and never copies them anywhere.

- **Expired sign-in:** HOVR does not renew it itself. The tool may, when HOVR asks it for usage.
- **Accounts:** HOVR shows limits. It never switches or rotates accounts.
- **Other network calls:** an update check against GitHub, and an optional daily download of a public price list for the dollar estimates (switch it off in General).
- **No analytics and no telemetry.**

## Develop

```bash
npm install
npm run dev              # run the app
npm run typecheck
npm test
npm run build:installer  # app + the dark setup window, written to %USERPROFILE%\hovr-dist
```

Electron 45, React 19, TypeScript and Vite (electron-vite). Layout:

- `shared/`: types and pure logic used by both processes (`usage.ts`, `usageMath.ts`, `forecast.ts`, `notch.ts`, IPC contracts).
- `electron/main/providers/`: one driver per tool (`detect()` + `read()`), registered in `registry.ts`. Adding a tool is one file and one line.
- `electron/main/usageService.ts`: detect and refresh loop with per-provider throttling and backoff; publishes to the UI only on change.
- `electron/main/history/`: log scanners, pricing, aggregation.
- `electron/main/window.ts`, `geometry.ts`: the transparent top-centre window, cursor-poll hover, multi-display placement.
- `src/`: the notch, usage card, analytics and settings.
- `installer/`: the setup window. It wraps the standard Windows installer, which is also what auto-update uses.
- `scripts/make-icons.cjs`: renders the logo and every icon size from one traced shape.

Release assets: `HOVR-Setup-<version>.exe` is what people download. `HOVR-Update-<version>.exe`, its `.blockmap` and `latest.yml` are read by the in-app updater.

Bugs and ideas go in [Issues](https://github.com/EthanRodrigues001/hovr/issues); the templates tell you what to include.

## Credits and licence

HOVR is licensed under the [Apache License 2.0](LICENSE).

- **Edge-Drop** by Deepender25 and contributors (Apache-2.0): <https://github.com/Deepender25/Edge-Drop>. HOVR started as a fork of Edge-Drop v0.2.2 (commit `5a7c907`, tagged `upstream-baseline`). It keeps the transparent edge-anchored window, the hover-expand interaction and the Electron/React structure, and replaces the clipboard-manager features with the usage-limits notch. Edge-Drop's files have been modified; `git diff upstream-baseline` shows every change.
- **T3 Code** by T3 Tools Inc. (MIT, Copyright (c) 2026 T3 Tools Inc.): <https://github.com/pingdotgg/t3code>. The provider usage logic follows what T3 Code does (which endpoint each tool exposes, the Antigravity conversation-database field layout and model-id table). HOVR's code for it is written fresh, and the facts above come from T3 Code's MIT-licensed source.
- **Brand marks** (Claude, OpenAI/Codex, Cursor, Antigravity, Grok, OpenCode, Gemini, Copilot, Devin, Muse, Pi) come from [@lobehub/icons](https://github.com/lobehub/lobe-icons) (MIT) and belong to their owners.
- Dollar estimates use the public [LiteLLM](https://github.com/BerriAI/litellm) (MIT) price list, downloaded at runtime and not bundled.
- Badges by [shieldcn](https://shieldcn.dev).

Claude, Codex, Cursor, Antigravity, Grok, OpenCode and the other tools named here belong to their owners; HOVR is not affiliated with or endorsed by them.
