# HANDOFF

## Goal
Add an HP-55 style calculator page (`/55/`) to the web site, third of the "Classic" series.

## Where
- Worktree `/Users/kladams/projects/SN16C-12c`, branch `web`. Web only. No commit/push/deploy without the user's yes.
- Source: HP-55 Owner's Handbook (00055-90001). Page is "55", no "HP" branding, no ROM.
- Reuse `web/src/classic/`. Done examples: `engine45/`, `p45/`.

## Behaviour
- f gold, g blue. ENTER, CLx, Σ+, Σ- disable lift. Registers R0-R9, R.0-R.9. Stats in R.0-R.5.
- Error flashes; the next key only clears it. y^x = Y^X.
- Program lines 01-49, one keycode each (row,column; digits 0n); GTO nn is one line, "-nn"; after f/g it tests x<=y / x=y.
- R/S from line 00 or an R/S line starts at the next line. Line 00 halts.
- Modes RUN / PRGM / TIMER. Timer HH.MM.SS hh, digits take splits into R0-R9, leaving TIMER puts H.MS in X in FIX 6.

## Steps
- [x] 1. `web/src/classic/numeric.ts` (round10, formatValue, toDms, fromDms, factorial) shared with engine45.
- [x] 2. `web/src/engine55/calculator.ts`: `class Calculator55 { press(key); setMode(m); step(); get display() }` + tests.
- [x] 3. `g` legends, mode switch and tick in `classic/mount.ts`; `web/src/p55/main.ts`; `web/55/index.html`; MODELS, card, preview, README.
- [x] 4. Test, build, check in browser at desktop and 375x812.

## Test command
```
cd /Users/kladams/projects/SN16C-12c/web && npm test && npm run build
```

## Log
- Steps 1-4 done: `/55/` built; 263 tests and build pass; program and timer checked in a local preview, desktop and 375x812.
- Guesses (handbook silent): register arithmetic on R.x not allowed; SST/R/S pointer detail after GTO; program speed.
- Next: commit/deploy only on the user's yes.
