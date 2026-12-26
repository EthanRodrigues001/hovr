| Date | Change / PR | Test | Type | Result | Proof |
|---|---|---|---|---|---|
| 2026-12-26 | feat/stt (dry) | typecheck | static | passed | npm run typecheck |
| 2026-12-26 | feat/stt (dry) | 401 tests in 46 files | unit, integration | passed | npm test |
| 2026-12-26 | feat/stt (dry) | app build | smoke | passed | npx electron-vite build |
| 2026-12-26 | feat/stt (dry) | website build | smoke | passed | npm run build (website) |
| 2026-12-26 | feat/stt (dry) | website lint: 40 errors, 11 warnings | static | failed | npm run lint (website) |
| 2026-12-26 | feat/stt (dry) | usage, forecast, settings, timeline with mock data | visual | passed | scripts/shot.cjs |
| 2026-12-26 | feat/stt (dry) | real app, dictation, installer, upgrade from 1.0.4 | end to end | not run | |
