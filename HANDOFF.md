# HANDOFF

## Goal
Add an HP-35 style calculator page (`/35/`) to the web site, first of the "Classic" series.

## Where
- Worktree `/Users/kladams/projects/SN16C-12c`, branch `web`. Web only. Do not commit, push or deploy without the user's yes.
- Behaviour source: HP-35 Operating Manual, https://archive.org/stream/hp35_manual/hp35_manual_djvu.txt
- No "HP" branding on the page: it is called "35". No ROM code.

## Behaviour
- Stack X Y Z T, one memory. ENTER copies X up and disables lift; CLx too. STO leaves lift enabled.
- `x^y` = X to the power Y (X is the base). Trig in degrees; trig sets T = Z. `arc` then sin/cos/tan.
- CHS while lift is disabled also applies to the number keyed next.
- 10 digits. |x| >= 1e10 or < 1e-2 shows mantissa + exponent. No leading "0." before a fraction; always a point.
- Overflow clamps to 9.999999999e99, underflow to 0. Improper op: blinking "0." until CLx.
- CLR clears stack and memory.

## Steps
- [x] 1. `web/src/engine35/calculator.ts`: `class Calculator35 { press(key: Key35): void; get display(): Display35 }` and `calculator.test.ts` with the manual's examples.
- [x] 2. `web/src/classic/{mount.ts,led.ts,classic.css}` (portrait case, red LED, 5-column keys) usable by later Classics; `web/src/p35/main.ts`; `web/35/index.html`.
- [x] 3. Add `35` to MODELS in `web/vite.config.ts`, a card in `web/index.html`, a line in `web/README.md`.
- [x] 4. Test, build, check in a browser at desktop and 375x812.

## Test command
```
cd /Users/kladams/projects/SN16C-12c/web && npm test && npm run build
```

## Log
- Steps 1-4 done: HP-35 page `/35/` built; 233 tests and build pass; checked in a local preview at desktop and 375x812.
- Next: deploy/commit only on the user's yes. Then the 45 (reuses `src/classic/`).
