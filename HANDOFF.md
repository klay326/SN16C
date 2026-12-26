# HANDOFF

## Goal
Add an HP-70 style business calculator page (`/70/`) to the web site, sixth of the "Classic" series.

## Where
- Worktree `/Users/kladams/projects/SN16C-12c`, branch `web`. Web only. No commit/push/deploy without the user's yes.
- Source: HP-70 Owner's Handbook (downloads need a yes; delete handbook files once built).
- Page is "70", no "HP" branding. Reuse `web/src/classic/`; `p35/`, `p67/` are page examples.

## Behaviour
- No shift keys. Four-level stack; M and K stores (K starts at 12); DSP 0-9 fix, DSP . sci, DSP n/i/PMT/PV/FV recalls.
- ENTER, CLx, STO, M+ and storing n i PMT PV FV make the next number overwrite X.
- A top key stores X unless three inputs are already stored and it is not one of them; then it computes.
- INT: with FV a discounted note (X..T = D360, yield360, D365, yield365); with PV simple interest (X=360, Y=PV, Z=365, T=old Y).
- % and delta% keep Y. Errors blink zeros until CLx.

## Steps
- [x] 1. `web/src/engine70/calculator.ts` (`Calculator70.press`, fromJSON) + tests from handbook examples.
- [x] 2. `web/src/p70/main.ts`, `web/70/index.html`, MODELS in vite.config.ts, card, preview, README.
- [x] 3. Test, build, check in browser at desktop and 375x812; delete handbook files.

## Test command
```
cd /Users/kladams/projects/SN16C-12c/web && npm test && npm run build
```

## Log
- Steps 1-3 done: `/70/` built; 305 tests and build pass; compound amount checked in a local preview, desktop and 375x812; handbook deleted.
- Guesses: when a top key stores or computes, Δ% keeps Y, DSP . layout, recall of a worked-out value.
- Next: commit/deploy only on the user's yes.
