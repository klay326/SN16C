# HANDOFF

## Goal
Make the wide web calculators (16C, 12C, 15C, 11C, 10C) easier to use on a phone with a full-screen "Zoom" view.

## Context
- Worktree `/Users/kladams/projects/SN16C-12c`, branch `web`; site in `web/` (Vite + TS).
- Face: `web/src/shared/face.ts` (`createFace` returns a `.fit` element), styles `web/src/shared/voyager.css`.
- Toolbars: `web/src/p16c/main.ts` (16C) and `web/src/shared/voyager.ts` (`mountVoyager`, the other four).
- The 41 (`web/src/p41`) is portrait-shaped: no Zoom button, only the touch-callout fix.
- Live at https://calc.klayshomelab.com/ . Do not commit, push or deploy without the user's yes.

## Steps
- [x] 1. New `web/src/shared/zoom.ts`: `export function addZoom(toolbar: HTMLElement): void` adds a "Zoom" toolbar button that toggles `body.zoomed`, plus a fixed close button; Escape closes. Check: build passes.
- [x] 2. `voyager.css`: `body.zoomed .fit` is fixed and centred, fills the screen, rotated 90deg in portrait; Zoom button shown only on touch or narrow screens. Check: at 375x812 the case is about 535x375 on screen.
- [x] 3. Call `addZoom(toolbar)` in `p16c/main.ts` and `shared/voyager.ts`. Check: button on all five pages.
- [x] 4. Add `-webkit-touch-callout: none` to `.case` (voyager.css) and `.case.case41` (p41.css).
- [x] 5. Check in a browser at 375x812 and 812x375: a key pressed in zoom view changes the display.

## Test command
```
cd /Users/kladams/projects/SN16C-12c/web && npm test && npm run build
```

## Progress log
- Steps 1-5 done: added `shared/zoom.ts`, zoom CSS, button on all five wide pages, touch-callout fix. 211 tests and build pass; checked at 375x812 and 812x375 in a local preview (not on a real phone).
- Next: deploy/commit only if the user says so.
