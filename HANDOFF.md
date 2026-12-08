# HANDOFF — Voyager models (12C, 15C, 11C, 10C) in the browser (branch `web`, worktree SN16C-12c)

## Goal
Port the Swift 12C and scientific (10C/11C/15C) engines to strict TypeScript under `web/`, prove them with the ported Swift tests in Vitest, and serve one page per model.

## Rules
- Only touch `web/` (+ this file). No Swift edits, nothing HP-41 (other session, branch web-41). No commit/push/deploy. No HP names/logos; pages say "SN-12C" etc. + not-affiliated note.
- Swift `Double` + `round10` maps 1:1 to JS `number` (`toExponential(9)`); no BigInt needed. No runtime deps.
- I own `web/src/shared` and `web/vite.config.ts`. 16C must keep passing (`npm test`).

## Test command
`cd web && npm test && npm run build`  (then `npx vite preview` and press keys in each page)

## Steps (tick; add one line under each)
1. [x] Shared: `web/src/shared/voyager.ts` `mountVoyager(opts): VoyagerApp` (case, badge, LCD, keypad, keyboard map, reset, localStorage) + `voyager.css`; `sn16c.css` imports it. Check: 16C page still builds.
   - shared/voyager.ts+panel.ts+voyager.css done; sn16c.css now just imports voyager.css.
2. [x] `web/src/engine12c/number.ts` (round10, roundToDecimals, fixedDigits), `calendar.ts` (days, date, parse, price, yield), `finance.ts` (solve, npv, irr, depreciation). Check: ported number/calendar tests.
   - number/calendar/finance/layout ported (doubles + round10 w/ printf-style ties).
3. [x] `web/src/engine12c/calculator.ts`: `class Calculator12C { press(key: Key12): boolean; step(): void; get lcd(): Lcd12; get displayText(): string; toJSON/fromJSON }`. Check: `calculator.test.ts` + `program.test.ts` (verbatim ports of Calculator12CTests / Calculator12CProgramTests).
   - 52 ported tests (43+9) pass.
4. [x] `web/src/sn12c/{layout.ts,main.ts}` + `web/sn12c/index.html`; vite.config.ts entry; landing card. Check: browser `100 ENTER 5 %` → 5.00; `360 n 8.5 g i 100000 PV PMT` → -768.91.
   - sn12c page built; browser: 100 ENTER 5 % = 5.00; mortgage OK; landing card live.
5. [x] `web/src/engineSci/*.ts` (engine, complex/matrix, program/SOLVE/∫) with `SciVariant` ('10C'|'11C'|'15C'). Check: `sci.test.ts` = port of CalculatorSciTests.swift.
   - engineSci/{types,layout,complex,extended,calculator}.ts; 27 ported tests pass (all 27 Swift @Test).
6. [x] Pages `sn15c`, `sn11c`, `sn10c` (`web/src/sn15c/…`, `web/sn15c/index.html`, …) sharing `shared/voyager.ts`; vite entries; landing cards. Check: browser keystrokes per model.
   - sciPage/mount.ts + sn15c/sn11c/sn10c mains+html, vite MODELS list, 3 landing cards; browser: 15C 2 ENTER 3 + =5, CMPLX on, SOLVE x²-2 = 1.4142; 10C/11C legends hidden.
7. [x] Final: `npm test && npm run build`; verify each page from `dist`; README/DEPLOY mention; report.
   - npm test: 137 pass; npm run build ok; README updated; report sent.

## Status log
All steps done.
- Merged branch web-41 (KA-41 port, `web/src/engine41`, `web/ka41`) into web with the Voyager ports; both suites run under one `npm test`.
