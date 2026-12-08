# HANDOFF — KA-41 (HP-41C/CV/CX family) in the browser (branch `web-41`)

## Goal
Port the Swift HP-41 engine (`HP41/*.swift`) to strict TypeScript in `web/src/engine41/`, with every `KA41Tests` case passing in Vitest, and serve it as page `/ka41/`.

## Rules
- Do not edit Swift, `web/src/shared/`, or the Voyager work. Shared files allowed: `web/vite.config.ts` (add entry) and `web/src/landing.ts` (one card) only. No HP name/logos. No commit/push/deploy.
- Mirror Swift exactly (even quirks, e.g. `testResult` is not reset by `perform` for `#`/GTO lines). Numbers are JS doubles rounded by `r10` (ten digits).

## Test command
`cd web && npm test && npm run build`

## Steps (tick; add one line under each)
1. [x] `web/src/engine41/calculator.ts` (one file for steps 1-4 incl. functions/program/keys): `class Calculator41` (state, `static r10(v)`, `checked`, stack, entry editing, `format(v,fmt,n,grouping,commaRadix)`, `displayText`, `lcd`). Check: display tests.
2. [x] `web/src/engine41/functions.ts`: `execute(c, name, arg)` (all core functions), `coreFunctions`, `ArgKind.of`. Check: arithmetic/trig/stats tests.
3. [x] `web/src/engine41/program.ts`: `Instr41`, `Prompt41`, `perform`, `findLabel`, `segment`, `runToEnd`, `step`, `insert`. Check: program tests.
4. [x] `web/src/engine41/layout.ts`: 35-key `LAYOUT`, `pressKey(c,id): boolean`, `pressCharacter`, CATALOG, ASN, USER, prompts. Check: keystroke tests.
5. [x] `web/src/engine41/modules.ts`: Extended Functions, Math, Time; `setNow(fn)`. Check: module/time tests.
6. [x] `web/src/engine41/*.test.ts`: all 3 Swift test files ported 1:1 (`calculator.test.ts`, `program.test.ts`, `extra.test.ts`). Check: `npx vitest run src/engine41`.
7. [x] `web/src/ka41/{main.ts,lcd.ts,layout.ts,ka41.css,model.ts}` + `web/ka41/index.html`: SVG 14-segment LCD, key panel, model switch 41C/CV/CX, module toggles, USER/PRGM/ALPHA switches, PC keyboard, localStorage per model.
8. [x] `web/vite.config.ts` (+ `ka41` input) and the card in `web/index.html` (landing.ts only imports CSS). Check: `npm run build`, `dist/ka41/index.html` exists in sw precache.
9. [x] Verify: `npx vite preview`, open `/ka41/`; `2 ENTER 3 +` shows `5.0000`; ALPHA string shows. Report ported/verified/missing.

Done: 74 engine41 tests (Swift has 73 + 1 tie-rounding test) pass; `npm test` 132 pass; build ok; browser: 2 ENTER 3 + = 5.0000, ALPHA HELLO.
Open quirk (mirrored): `perform` does not reset `testResult` for `#`/GTO/XEQ lines, so a false test can skip two lines.
