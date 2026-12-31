# Maintaining HOVR

Notes for the maintainer. Contributors only need [CONTRIBUTING.md](CONTRIBUTING.md).

## Flow

- `main` is what has been released or is ready to. Nothing lands on it except through a PR with CI green.
- Work happens on `feat/…`, `fix/…`, `docs/…` branches. Larger features (like Dictation, `feat/stt`) live on one branch and merge as one PR when ready.
- Merge with **squash** for small PRs (one clean commit on `main`) and a **merge commit** for a long feature branch whose commit history is worth keeping.
- Nothing is pushed, merged, tagged or released until the maintainer says so.

## Issues and labels

Labels to create once (Issues > Labels): `bug`, `enhancement`, `dictation`, `providers` (a new tool or a broken reader), `good first issue`, `help wanted`, `needs info`, `wontfix`.

Triage in this order: security report (private, see SECURITY.md) > crash or data loss > broken reader for a tool people use > everything else. Ask for the version and Windows build when a bug report lacks them; label `needs info` and close after two weeks of silence.

Each open issue should have at most one owner. An issue that is "someone should" and has no taker is `help wanted`.

## PR review checklist

1. CI is green (typecheck, tests, build).
2. The PR template is filled in; the person ran the app.
3. Privacy: no new network call, no token or audio leaves the PC, nothing new runs while idle (or it is opt-in).
4. UI: flat, dark, matches the neighbours, screenshot attached.
5. Tests for any new pure logic.

## Releasing

1. Branch is merged to `main`, CI green.
2. Bump `version` in `package.json` (new features: minor, for example 1.1.0; fixes: patch). Auto-update only offers a version higher than the installed one, so a build with the same version never reaches users.
3. `npm run build:installer`. Set `HOVR_OUT` to a fresh folder so the previous release build is not deleted:
   `HOVR_OUT=%USERPROFILE%\hovr-dist-1.1.0 npm run build:installer`.
4. Test the installers (below).
5. Tag `v<version>`, create the GitHub release and upload the four files: `HOVR-Setup-<version>.exe` (what people download), `HOVR-Update-<version>.exe`, its `.blockmap` and `latest.yml` (read by the in-app updater).
6. Release notes: what changed in plain words, then anything that needs the user to do something.

## Testing the installer without breaking your own copy

The installer uses the same app id as the copy you use every day, so installing it replaces that copy and shares its settings.

- **Best:** Windows Sandbox (a disposable Windows). Turn it on once: Windows Features > Windows Sandbox, then restart. Copy the Setup file in, run it, check that HOVR starts, the notch shows, Settings > Dictation > Set up runs through, then close the Sandbox. Nothing is left behind.
- **Otherwise:** back up `%LOCALAPPDATA%\Programs\hovr` and `%APPDATA%\hovr`, install, check the same things, uninstall, restore the backups.

Check list: installs without a prompt, notch appears, usage numbers load, Dictation > Set up downloads the model and the practice step pastes text, uninstall removes the app (settings are kept on purpose), and an update from the previous version installs over it.

Unsigned builds trigger SmartScreen ("Windows protected your PC"). That is expected until the app is code-signed; mention it in the release notes.
