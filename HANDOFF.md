# HANDOFF

## Goal
Add an HP-67 style calculator page (`/67/`) to the web site, fifth of the "Classic" series.

## Where
- Worktree `/Users/kladams/projects/SN16C-12c`, branch `web`. Web only. No commit/push/deploy without the user's yes.
- Source: HP-67 Owner's Handbook (user downloads need a yes; delete handbook files once the model is built).
- Page is "67", no "HP" branding, no ROM. Reuse `web/src/classic/`. Done examples: `engine65/`, `p65/`.

## Behaviour
- f gold, g blue, h black. 224 steps, one instruction each (prefixes merged); empty step is R/S.
- Top keys do 1/x sqrt y^x Rdn x<>y only while program memory is empty.
- Registers 0-9 primary, 10-19 secondary, 20-24 A-E, 25 I. Sums go in secondary 14-19.
- Three subroutine levels. False test skips one step. F2 F3 clear when tested; F3 set by typed digits.
- GTO/GSB (i) with negative I jumps back that many steps. Pauses, STK, REG are timed frames.

## Steps
- [x] 1. `web/src/engine67/calculator.ts` (`Calculator67`: press, setMode, advance(ms), loadProgram, loadData) + tests.
- [x] 2. `web/src/p67/main.ts`, `web/67/index.html`, `h` legend in `classic/mount.ts`, E r o in `classic/led.ts`; MODELS, card, preview, README.
- [x] 3. Test, build, check in browser at desktop and 375x812; delete the handbook files.

## Test command
```
cd /Users/kladams/projects/SN16C-12c/web && npm test && npm run build
```

## Log
- Steps 1-3 done: `/67/` built; 293 tests and build pass; program and default keys checked in a local preview, desktop and 375x812; handbook deleted. Card shelf now shared in `classic/cards.ts`.
- Guesses: GSB past three levels, merge behaviour, pause key handling, data cards hold all registers. W/DATA and MERGE keys do nothing (card buttons instead).
- Next: commit/deploy only on the user's yes.
