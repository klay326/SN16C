# HANDOFF — browser versions of the SN-16C emulators (branch `web`)

## Goal
Port the HP-16C Swift engine to strict TypeScript under `web/`, prove it against the 3,204 firmware fixtures, and serve a PWA from a static nginx container.

## Rules
- All new work under `web/`. Do not edit Swift sources or `SN16CTests`. No HP names/logos/ROMs. No commit/push. Do not touch any other machine.
- Engine port mirrors `SN16C/Calculator.swift`, `Calculator+Program.swift`, `DecimalFloat.swift` line by line. Words are `bigint`, always masked to 64 bits after `0n - x`.

## Test command
`cd web && npm install && npm test && npm run build`

## Steps (tick; add one line under each)
1. [x] `web/` scaffold: package.json (vite, typescript, vitest only), tsconfig strict, vite.config.ts. Check: `npm test` runs.
2. [x] `web/src/engine16c/decimal.ts`: `class DecimalFloat`, `make()`, add/sub/mul/div, `word`, `fromWord(w: bigint): DecimalFloat|null`, `cells()`, `FloatEntry`. Check: float fixtures.
3. [x] `web/src/engine16c/calculator.ts`: `class Calculator` with `keyDown(key: Key): boolean`, `keyUp()`, `press(key)`, `lcd(): Lcd`, `run(maxSteps)`, (program code is in the same file). Check: integer/program fixtures.
4. [x] `web/src/engine16c/fixtures.test.ts`: replay `../../SN16CTests/Fixtures/*.txt` like `FirmwareTests.swift` (held + released display, `!` known differences). Check: all 3,204 pass.
5. [x] `web/src/engine16c/calculator.test.ts`: worked examples ported from `SN16CTests/CalculatorTests.swift`. Check: pass.
6. [x] `web/src/shared/` (lcd.ts seven-segment SVG, keypad.ts, store.ts, stack panel) and `web/src/sn16c/` page (keys from `KeyLayout.swift`, holds SHOW/STATUS/MEM/SST, keyboard map, localStorage). Check: BEEFCAFE in hex.
7. [x] PWA: `public/manifest.webmanifest`, `public/sw.js`, icons; landing `index.html` listing models; 12C NOT done (landing card says Planned).
8. [x] `web/Dockerfile` (nginx:alpine, no-cache sw.js), `web/compose.yaml` (PORT env), `web/DEPLOY.md`, `web/README.md` (notes for 15C and 41). Check: `npm run build`, `npx vite preview`.

## Notes
- Fixture files: tab-separated entries `display|annunciators[|heldDisplay|heldAnn|kind]`; display is 11 cells with `.` `,` after their cell.

## Status (done)
- Steps 1-8 done: 58 tests pass (3,204 fixtures + 50 worked examples), `npm run build` ok, BEEFCAFE verified in browser pane.
- Not verified: service worker offline (embedded browser blocks SW registration), Docker (not installed). 12C/15C/41 not ported.
- Next: `src/engine12c/` validated against `SN16CTests/Calculator12CTests.swift`, then `src/sn12c/` page.
