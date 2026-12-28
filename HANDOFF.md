# HANDOFF

## Goal
Add every remaining HP RPN and RPL calculator to the web site, one page per model.

## Where
- Worktree `/Users/kladams/projects/SN16C-12c`, branch `web`, remote `fork`.
- The user's go-ahead (2026-12-26): download handbooks from literature.hpcalc.org, build, commit, push, deploy to LXC 118 without asking. Delete each handbook once built.
- Pattern: `web/src/engineNN/calculator.ts` + test, `web/src/pNN/main.ts`, `web/NN/index.html`, MODELS in `web/vite.config.ts`, card in `web/index.html`, preview in `web/src/landing.ts`, line in `web/README.md`.

## Steps
- [x] 1. Classics 35-80, then 21.
- [x] 2. 22: `web/src/engine22/`, `/22/`.
- [x] 3. 25: `web/src/engine25/`, `/25/`.
- [x] 4. 27: `web/src/engine27/`, `/27/`.
- [x] 4b. 29C: `web/src/engine29/`, `/29c/`. 19C (same calculator plus printer) still to do: handbook community/hp19c29c-oh-en.pdf.
- [x] 5a. 31E, 32E: `web/src/engine3xe/`.
- [x] 5b. 33E/C: `web/src/engine33/`; fixed GTO resuming one line late on 25 and 29C.
- [x] 5c. 37E, 38E/C: `web/src/engine3xf/` wraps engine12c. Fixed 12C CLEAR PRGM in run mode (web only).
- [x] 5d. 34C: `web/src/engine34/` (labels, flags, I, SOLVE, integrate).
- [x] 5e. 19C: `web/src/engine19/` (29C plus paper tape).
- [x] 5f. 97: `web/src/engine97/` maps its keys onto the 67 engine, plus tape.
- [x] 5g. 91: `web/src/engine91/` maps onto the 34C engine; tape in `classic/tape.ts`.
- [x] 5h. 92: `web/src/engine92/` (TVM, schedules, NPV/IRR, bonds; no notes).
- [x] 5i. 32S done: web/src/engine32 (words + menus), p32. Desktops 91/92/97 and 19C also done.
- [x] 5j. 32SII done: web/src/engine32sii (extends engine32: equations, fractions, units), p32sii.
- [x] 7. 28S (RPL) core done: web/src/engine28/, p28.
- [x] 8. 28S missing features done: run.ts (interpreter), modes.ts, arrays/cmatrix, symbolic.ts, form.ts, units.ts, browse.ts, printer.ts, plot.ts.
  Left out: SYSEVAL (needs the original ROM), catalog USE screen.
- [x] 9. 42S done: web/src/engine42/ (calculator, functions, matrices, program, menus), p42, /42s/.
  Left out: matrix-wide complex editing extras, ASSIGN of programs, some PGM.FCN options. Next: step 10.
- [x] 10. 17BII and 19BII done: web/src/engine17/ (calculator, solver), p17, /17bii/, /19bii/.
  Left out: ALG mode, appointments, graphs, printed amortization table, ACRS. Next: step 11.
- [ ] 11. 28C, 48, 49, 50g. No manual found: 12C Platinum, 33s, 35s.

## Test command
```
cd /Users/kladams/projects/SN16C-12c/web && npm test && npm run build
```
