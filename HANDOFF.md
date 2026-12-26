# HANDOFF

## Goal
Add an HP-65 style calculator page (`/65/`) to the web site, fourth of the "Classic" series.

## Where
- Worktree `/Users/kladams/projects/SN16C-12c`, branch `web`. Web only. No commit/push/deploy without the user's yes.
- Source: HP-65 Owner's Handbook. Page is "65", no "HP" branding, no ROM, none of HP's card programs.
- Reuse `web/src/classic/`. Done examples: `engine55/`, `p55/`.

## Behaviour
- Keys A-E, DSP GTO LBL RTN SST, f f⁻¹ STO RCL g. Registers R1-R9 (R8 = DSZ, R9 wiped by trig and tests).
- DSP n = SCI, DSP . n = FIX. Error blinks zero; next key only clears it.
- 100 steps; position 0 = top. Run/SST execute the step after the pointer. Codes are row,column; digits 0n.
- One step each for: g with LSTX NOP x<>y Rdn Rup and the four tests; STO/RCL 1-8. Else one key per step.
- Tests, TF and DSZ skip two steps. One level of subroutine return. Power-on memory holds A-E defaults.
- Program cards = named saves in localStorage.

## Steps
- [x] 1. `web/src/engine65/calculator.ts`: `class Calculator65 { press(key); setMode(m); step(); loadProgram(); get display() }` + tests.
- [x] 2. `web/src/p65/main.ts` (card shelf), `web/65/index.html`, `extra` slot in `classic/mount.ts`, CSS; MODELS, card, preview, README.
- [x] 3. Test, build, check in browser at desktop and 375x812.

## Test command
```
cd /Users/kladams/projects/SN16C-12c/web && npm test && npm run build
```

## Log
- Steps 1-3 done: `/65/` built; 279 tests and build pass; default A function, a keyed program and a saved card checked in a local preview, desktop and 375x812.
- Guesses (handbook silent or unread): label search direction, what R9 holds after trig (0), g DEL detail, program speed.
- Next: commit/deploy only on the user's yes.
