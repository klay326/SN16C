# HANDOFF

## Goal
Add an HP-45 style calculator page (`/45/`) to the web site, second of the "Classic" series.

## Where
- Worktree `/Users/kladams/projects/SN16C-12c`, branch `web`. Web only. No commit/push/deploy without the user's yes.
- Source: HP-45 Owner's Handbook (00045-90300). Page is called "45", no "HP" branding, no ROM.
- Reuse `web/src/classic/` (case, LED, keys). Done example: `engine35/`, `p35/`.

## Behaviour
- ENTER, CLx, Σ+, Σ- disable stack lift. LAST X = x before each function. y^x = Y^X.
- Display: FIX n (default 2) / SCI n; too big for FIX shows SCI 9. `→D.MS` switches to FIX 4.
- Error blinks; next key clears it and runs (CLx only clears the blink).
- gold+CLx clears stack and R5-R9. Stats: R5=n, R6=Σx², R7=Σx, R8=Σy. Trig/polar overwrite R9.
- Improper: y^x with y<=0, x<0 root/n!, 1/0, log x<=0, asin/acos |x|>1, stats n<2, D.MS >= 1e5.

## Steps
- [x] 1. `web/src/engine45/calculator.ts`: `class Calculator45 { press(key: Key45): void; get display() }` + `calculator.test.ts`.
- [x] 2. Gold legends and info line in `web/src/classic/mount.ts`; `web/src/p45/main.ts`; `web/45/index.html`.
- [x] 3. `45` in MODELS (`web/vite.config.ts`), card in `web/index.html`, preview in `src/landing.ts`, README line.
- [x] 4. Test, build, check in browser at desktop and 375x812.

## Test command
```
cd /Users/kladams/projects/SN16C-12c/web && npm test && npm run build
```

## Log
- Steps 1-4 done: `/45/` built; 248 tests and build pass; checked in a local preview at desktop and 375x812.
- Not pinned down by the handbook: LAST X after RCL arithmetic, R9 contents after trig (set to 0), stack after x̄,s.
- Next: commit/deploy only on the user's yes.
