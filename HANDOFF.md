# HANDOFF

## Goal
Add every remaining HP RPN and RPL calculator to the web site, one page per model.

## Where
- Worktree `/Users/kladams/projects/SN16C-12c`, branch `web`, remote `fork`.
- The user's go-ahead (2026-12-26): download handbooks from literature.hpcalc.org, build, commit, push, deploy to LXC 118 without asking. Delete each handbook once built.
- Pattern: `web/src/engineNN/calculator.ts` + test, `web/src/pNN/main.ts`, `web/NN/index.html`, MODELS in `web/vite.config.ts`, card in `web/index.html`, preview in `web/src/landing.ts`, line in `web/README.md`.

## Steps
- [x] 1. Classics 35-80, then 21.
- [x] 2. 22: `web/src/engine22/`, `/22/`.
- [ ] 3. 25/25C (keystroke programs, 49 steps): `web/src/engine25/calculator.ts` `Calculator25.press(key)`. NEXT.
- [ ] 4. 27, then 29C/19C.
- [ ] 5. Spice 31E-38C; desktops 91, 92, 97.
- [ ] 6. 32S-42S, 12C Platinum and business models; RPL last.

## Test command
```
cd /Users/kladams/projects/SN16C-12c/web && npm test && npm run build
```
