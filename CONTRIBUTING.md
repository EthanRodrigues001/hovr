# Contributing to HOVR

Thanks for helping. HOVR is a small Windows app (Electron, React, TypeScript), so most changes are quick to try.

## Run it

```bash
npm install
npm run dev          # the app (the notch appears at the top of the screen)
npm run typecheck    # both processes
npm test             # vitest
```

If `npm run dev` crashes with `Cannot read properties of undefined (reading 'exports')`, your shell exports `ELECTRON_RUN_AS_NODE=1`. Unset it for the command: `env -u ELECTRON_RUN_AS_NODE npm run dev` (Git Bash) or `Remove-Item Env:ELECTRON_RUN_AS_NODE` (PowerShell).

Main-process changes (`electron/`) need the dev app restarted. Renderer changes (`src/`) hot-reload.

To look at a screen without hovering and clicking, run the dev server, then:

```bash
npx electron scripts/shot.cjs "view=settings" out.png
```

It renders the UI against a mock bridge (`src/dev/mock.ts`) and saves a PNG. Please attach one to PRs that change how something looks.

## Where things live

See the layout in the [README](README.md#develop). The short version:

- Adding a tool to the usage notch is one driver file in `electron/main/providers/` and one line in `registry.ts`. Read the tool's own token file; never log, store or send a token anywhere but the tool's own API.
- Pure logic goes in `shared/` with a test in `tests/`. Prefer a pure function you can test over code that needs Electron.

## Ground rules

- **Privacy first.** No telemetry, no analytics, no network calls the user would not expect. A new outbound request needs a line in the README's Privacy section.
- **Light on resources.** HOVR sits on screen all day. Avoid timers that never stop, work while idle, and large dependencies. Say what a change costs in RAM or CPU if it is not obviously free.
- **Off by default for anything new that listens, records or reads more files.** The user opts in.
- **No new borders or heavy chrome in the UI.** Match the existing flat, dark look; look at a neighbouring screen first.
- **Windows only for now.** Do not add code paths for other systems unless that is the point of the PR.
- Do not commit secrets, tokens, credentials, personal paths or model files.

## Branches, commits, PRs

1. Fork, then branch from `main`: `feat/<short-name>`, `fix/<short-name>` or `docs/<short-name>`.
2. Commit messages follow `type(scope): what and why`, for example `fix(claude): fall back to /usage when the token has expired`. Types: `feat`, `fix`, `perf`, `docs`, `test`, `refactor`, `chore`.
3. Before you open a PR: `npm run typecheck` and `npm test` pass, and you ran the app and used the thing you changed.
4. Keep a PR to one idea. A small PR gets reviewed faster than a big one.
5. Open the PR against `main` and fill in the template. CI runs typecheck, tests and a build.

Good first issues are labelled `good first issue`. If you are unsure whether an idea fits, open an issue first and ask.

## Reporting bugs and security problems

Bugs and ideas go in [Issues](https://github.com/EthanRodrigues001/hovr/issues); the templates say what to include. Security problems: see [SECURITY.md](SECURITY.md), not a public issue.

## Licence

By contributing you agree your work is released under the project's Apache-2.0 licence. Third-party code and models keep their own licences.
