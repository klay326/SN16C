# HANDOFF

## Goal
Add an HP-80 style business calculator page (`/80/`) to the web site, the last "Classic".

## Where
- Worktree `/Users/kladams/projects/SN16C-12c`, branch `web`. Web only. No commit/push/deploy without the user's yes.
- Source: HP-80 Owner's Handbook (downloads need a yes; delete handbook files once built).
- Page is "80", no "HP" branding. Reuse `web/src/classic/` and `solve()` from `engine70`; `p70/` is the page example.

## Behaviour
- One gold shift. Gold 0-6 sets decimals, gold 7-9 scientific. SAVE is ENTER; one STO constant.
- Money keys load values; with three kinds loaded, a fourth key works it out and the values are used up.
- `n n PV` gold SOD: depreciation / rebate. `STO n n i PMT Σ+`: interest paid. `i PV PV Σ+`: cash flows.
- Σ+ keeps sum, count, squares on the stack; x̄ gives mean, deviation, squares, count.
- TL fits a line; gold PV bond price, gold i yield, gold PMT interest or note; DAY/DATE dates.

## Steps
- [x] 1. `web/src/engine80/calculator.ts` (`Calculator80.press`, fromJSON) + tests from handbook examples.
- [x] 2. `web/src/p80/main.ts`, `web/80/index.html`, MODELS in vite.config.ts, card, preview, README.
- [x] 3. Test, build, check in browser at desktop and 375x812; delete handbook files.

## Test command
```
cd /Users/kladams/projects/SN16C-12c/web && npm test && npm run build
```

## Log
- Steps 1-3 done: `/80/` built; 319 tests and build pass; compound amount checked in a local preview, desktop and 375x812; handbook deleted.
- Guesses: money values are used up after an answer; DAY's result serves as n for bonds; gold x̄ label and behaviour.
- Next: commit/deploy only on the user's yes. All Classics (35-80) then built.
