| Date | Change / PR | Test | Type | Result | Proof |
|---|---|---|---|---|---|
| 2026-12-29 | feat/stt | typecheck, 403 tests in 47 files, app build (clean checkout) | static, unit, integration, smoke | passed | npm ci, typecheck, test, build |
| 2026-12-29 | feat/stt | CLI working folder, Windows tool paths, unknown install name | unit | passed | tests/spawnPaths.test.ts, tests/providerInstall.test.ts |
| 2026-12-29 | feat/stt | website lint (0 errors), build, typecheck (clean checkout) | static, smoke | passed | npm run lint, build |
| 2026-12-29 | feat/stt | dev app starts; usage, settings, forecast with mock data | visual, smoke | passed | scripts/shot.cjs |
| 2026-12-29 | feat/stt | website at 1280 and 390: no sideways scroll, no broken images, /old gone | visual | passed | T3 preview, next start |
| 2026-12-29 | feat/stt | dictation, installer, upgrade from 1.0.4 | end to end | not run | |
| 2026-12-26 | feat/stt (dry) | typecheck | static | passed | npm run typecheck |
| 2026-12-26 | feat/stt (dry) | 401 tests in 46 files | unit, integration | passed | npm test |
| 2026-12-26 | feat/stt (dry) | app build | smoke | passed | npx electron-vite build |
| 2026-12-26 | feat/stt (dry) | website build | smoke | passed | npm run build (website) |
| 2026-12-26 | feat/stt (dry) | website lint: 40 errors, 11 warnings | static | failed | npm run lint (website) |
| 2026-12-26 | feat/stt (dry) | usage, forecast, settings, timeline with mock data | visual | passed | scripts/shot.cjs |
| 2026-12-26 | feat/stt (dry) | real app, dictation, installer, upgrade from 1.0.4 | end to end | not run | |
