# HANDOFF

## Goal
Add an HP-21 style scientific calculator page (`/21/`) to the web site, first of the 1970s handhelds.

## Where
- Worktree `/Users/kladams/projects/SN16C-12c`, branch `web`. Web only. No commit/push/deploy without the user's yes.
- Source: HP-21 Owner's Handbook (downloads need a yes; delete handbook files once built).
- Page is "21", no "HP" branding. Reuse `web/src/classic/`; `p35/`, `p70/` are page examples.

## Behaviour
- One blue shift (printed on the key faces), DEG/RAD switch, four-level stack, one storage register.
- DSP . n is fixed, DSP n scientific (at most 7 decimals shown). Too big or small for fixed shows SCI 7.
- Blue + - x / do storage arithmetic. RCL lifts except after ENTER or CLx. Error clears with CLx or a number.

## Steps
- [x] 1. `web/src/engine21/calculator.ts` (`Calculator21.press`, fromJSON) + tests from handbook examples.
- [x] 2. `web/src/p21/main.ts`, `web/21/index.html`, MODELS in vite.config.ts, card, preview, README.
- [x] 3. Test, build, check in browser at desktop and 375x812; delete handbook files.

## Test command
```
cd /Users/kladams/projects/SN16C-12c/web && npm test && npm run build
```

## Log
- Steps 1-3 done: `/21/` built; 327 tests and build pass; checked in a local preview, desktop and 375x812; handbook deleted.
- Also fixed `classic/numeric.ts`: FIX showed NaN from about 1e19 (affects the live 45-80 until deployed).
- Guesses: seven decimals shown at most; lift after DSP and mode changes.
- Next: commit/deploy only on the user's yes. Then the 22.
