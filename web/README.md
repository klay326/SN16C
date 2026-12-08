# SN Calculators for the browser

Browser versions of the SN-16C emulators. Plain Vite + TypeScript, no runtime dependencies.

```bash
npm install
npm test          # engine tests, including all 3,204 recorded firmware sequences
npm run dev       # development server
npm run build     # static site in dist/
npm run preview   # serve dist/ locally
```

## Layout

| Path | What |
|---|---|
| `src/engine16c/` | The 16C engine, a line-by-line TypeScript port of `SN16C/Calculator.swift`, `Calculator+Program.swift` and `DecimalFloat.swift`. Words are `bigint`. |
| `src/engine16c/fixtures.test.ts` | Replays `SN16CTests/Fixtures/*.txt` (3,204 sequences) and compares the display position by position after every key, including held displays. |
| `src/engine16c/calculator.test.ts` | Worked examples ported from `SN16CTests/CalculatorTests.swift`. |
| `src/shared/` | Engine-agnostic pieces: seven-segment SVG LCD (`lcd.ts`), key panel (`keypad.ts`), storage, service-worker registration, theme. |
| `src/sn16c/` | The SN-16C page: key layout, stack panel, run loop, keyboard map. |
| `sn16c/index.html`, `index.html` | One page per model, and the landing page. |
| `public/` | Manifest, service worker, icons. The build injects the precache list into `sw.js`. |

## Adding a model

1. Engine in `src/engineNNx/` exposing keyDown/keyUp/lcd (cells + annunciators), tested against the matching Swift tests.
2. `src/snNNx/` with a layout (`KeySpec[]`) and `main.ts` using `createLcd` and `createKeypad`.
3. `snNNx/index.html`, an entry in `vite.config.ts` and a card in the landing page.

## Not done yet

- **SN-12C** (next: engine validated against `Calculator12CTests.swift`), **10C/11C/15C** and the **HP-41 family** (own apps later) are placeholders on the landing page. The 15C and 41 engines (`SN16C/Sci`, `HP41`) use Double rounded to ten digits rather than exact decimals, so they are straightforward ports but have no firmware oracle.
- SwiftWasm was assessed and not used; see `FEASIBILITY.md`.

SN-16C is an independent reimplementation, written from scratch from the HP-16C Owner's Handbook and checked against the behaviour of the original. It contains no HP ROM, firmware or other HP code, and it is not a product of, or affiliated with, Hewlett-Packard.
