# Baseline checks (before any change), 2026-11-17

- Backend tests: **none exist** in the repo (no `backend/tests`). A pytest suite is added with the REPLAY_MODE work.
- `npm run build`: passes (273.6 kB JS, 35.1 kB CSS).
- Playwright `layout-audit.js` and `errors-and-keyboard.js` (AI endpoints replayed from `baseline/ai-runs`, $0): results in `layout/` and `errors-keyboard/`.
  Identical to the numbers in `prepbrief-eval-baseline.md` (submit at y=1956 at 375px, page heights 5043/8437/8980, 49 Tab presses, 0 focus stops without a ring, 0 console errors).
- Device suite `scripts/suite.js` (Chromium 1440/1024, WebKit iPhone SE/14, Chromium Pixel 7; AI mocked, $0): `suite/suite.json`. 8 hard failures, all known issues from the report:
  - "Start over" leaves Fit and Tailor results on their tabs (all 5 devices)
  - the sample job button is below the first screen on iPhone SE (y=959/568), iPhone 14 (873/664) and Pixel 7 (833/839)
  - warnings: no "Try again" inside any error box; after an unreadable file the resume textarea stays locked
  Screenshots: `~/Desktop/prepbrief-screens/round-2/before/`.
