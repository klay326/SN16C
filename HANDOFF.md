# HANDOFF

## Goal
Make the 12C behave like the HP 12C user's guide, in both the web engine and the Mac app.

## Where
- Worktree `/Users/kladams/projects/SN16C-12c`, branch `web`. Do not commit, push or deploy without the user's yes.
- Web (done, use as the reference): `web/src/engine12c/{calculator,finance,calendar}.ts`, `web/src/p12c/main.ts`.
- Mac: `SN16C/HP12C/{Engine12C,Finance12C,Calendar12C}.swift`, annunciators in the 12C view.
- New saved fields `finStored`, `compoundOdd` must be optional on load (Swift `Bool?`).

## Required behaviour (same on both)
- A. n/i/PV/PMT/FV computes only if a value was just stored (key, 12x, 12÷); otherwise stores X.
- B. `g 6` weighted mean = R6 / R2.
- C. `f INT`: X = 360-day interest, Y = -PV, Z = 365-day interest, T = old Y.
- D. Bonds: actual/actual, semiannual, end-of-month; last period uses simple discounting.
- E. AMORT adds x to n. NPV stores into PV, IRR into i. `g CF0` clears flows, n = 0; `g CFj` sets n = count.
- F. Solving n: round down if fraction < 0.005, else up.
- G. Nonzero result showing as all zeros in FIX switches to scientific notation.
- H. `g 1` = x-hat. `STO EEX` toggles compound odd period ("C"). Non-integer n: PV*(1+i*frac) or PV*(1+i)^frac.
- NPV within 1e-12 of the largest flow is 0.

## Steps
- [x] 1. Web: done; guide examples added to `calculator.test.ts`, 219 tests and build pass.
- [x] 2. Mac: done; same guide examples in Calculator12CTests.swift, 138 tests pass.
- [x] 3. Both suites pass (web 219). Nothing committed or deployed; wait for the user.

## Test commands
```
cd /Users/kladams/projects/SN16C-12c/web && npm test && npm run build
cd /Users/kladams/projects/SN16C-12c && xcodebuild -project SN16C.xcodeproj -scheme SN16C -derivedDataPath build-15c CODE_SIGN_IDENTITY="-" CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM="" test
```
