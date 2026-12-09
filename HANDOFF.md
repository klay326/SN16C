# HANDOFF — remove SN/KA branding from the web site (branch `web`, worktree SN16C-12c)

## Goal
Names are plain model numbers (16C, 12C, 15C, 11C, 10C, 41), no "sn" badge, no SOFTWARE NERD strip, URLs /16c/ … /41/ with redirects from the old paths.

## Rules
- Presentation/naming only under `web/`. No engine/test logic, no Swift, no commit/push/deploy.
- Keep the not-affiliated disclaimer ("These are independent reimplementations … not products of, or affiliated with, Hewlett-Packard"), no HP names/logos elsewhere.
- Renamed localStorage keys migrate once from the old key: `migrateKey(old, new)` in `web/src/shared/storage.ts`.

## Test command
`cd web && npm test && npm run build` (211 tests), then `npx vite preview`; check
`grep -rniE "SN-?1|SN-?4|sn voyager|software.?nerd|KA-?41|ka41 " web/src web/index.html web/*/index.html web/public web/README.md web/DEPLOY.md` (only the old-path redirect pages may match).

## Steps (tick; add one line under each)
1. [x] Rename dirs `web/sn16c … ka41` → `web/16c, 12c, 15c, 11c, 10c, 41` and `web/src/sn16c … ka41` → `src/p16c … p41`; fix script paths in each index.html; `vite.config.ts` MODELS list. Check: `npm run build`.
   - dirs renamed (web/16c…41, src/p16c…p41, p16c.css/p41.css); vite MODELS updated.
2. [x] `web/public/<old>/index.html` redirect pages (meta refresh to `../16c/` etc). Check: dist has them, precache lists them.
   - redirect pages in web/public/{sn16c,sn12c,sn15c,sn11c,sn10c,ka41}/ (meta refresh); built and precached.
3. [x] Names: titles, headings, landing cards, `public/manifest.webmanifest` ("Calculators"), `sciPage/mount.ts` `name`, `sn12c` host name, page notes, `window.*` debug globals, comments, README/DEPLOY, `public/sw.js` cache prefix.
   - titles, landing, manifest ('Calculators'), sw cache prefix, README/DEPLOY, disclaimer wording, window.calc16c/calc12c/calc41 globals.
4. [x] Storage keys: add `migrateKey` to `shared/storage.ts`; call it in each page main and `p41/model.ts` before reading.
   - migrateKeys in storage.ts; old sn*/ka41 keys moved to 16c./12c./15c./11c./10c./41. on first load.
5. [x] Art: `shared/face.ts` `createFace`: drop the badge roundel and nameplate, keep a plain model plate; `face.css`/`voyager.css`/`ka41.css`; `p41/main.ts` badge; `landing.ts` previews.
   - badge roundel and nameplate removed; plain model plate stays; 41 face and landing previews updated.
6. [x] Verify: tests, build, grep, browser (16C, 12C, 41, landing); final URL list in report.
   - 211 tests + build pass; checked 16C, 12C, 41, landing and the /sn16c/ redirect.
