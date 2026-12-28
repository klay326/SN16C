# Calculators for the browser

Browser versions of the 16C, 12C, 15C, 11C, 10C and 41 emulators. Plain Vite + TypeScript, no runtime dependencies.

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
| `src/p16c/` | The 16C page: key layout, stack panel, run loop, keyboard map. |
| `src/engine12c/`, `src/engineSci/` | The 12C engine and the scientific (10C/11C/15C) engine, ports of `SN16C/HP12C` and `SN16C/Sci`. Doubles rounded to ten digits, like the Swift code. Tests are ports of `Calculator12CTests`, `Calculator12CProgramTests` and `CalculatorSciTests`. |
| `src/shared/voyager.ts`, `src/p12c/`, `src/sciPage/`, `src/p1[015]c/` | The shared Voyager page shell and the 12C, 15C, 11C and 10C pages. |
| `src/engine35/`, `src/classic/`, `src/p35/` | The 35 (from its operating manual) and the page shell for the Classic series; `engine45/`, `p45/` are the 45 `engine55/`, `p55/` the 55 `engine65/`, `p65/` the 65 and `engine67/`, `p67/` the 67, `engine70/`, `p70/` the 70, `engine80/`, `p80/` the 80, `engine21/`, `p21/` the 21, `engine22/`, `p22/` the 22, `engine25/`, `p25/` the 25, `engine27/`, `p27/` the 27, `engine29/`, `p29/` the 29C, `engine19/`, `p19/` the 19C, `engine97/`, `p97/` the 97, `engine91/`, `p91/` the 91, `engine92/`, `p92/` the 92, `engine32/`, `p32/` the 32S, `engine32sii/`, `p32sii/` the 32SII, `engine28/`, `p28/` the 28S, `engine42/`, `p42/` the 42S, `engine17/`, `p17/` the 17BII and 19BII, `engine3xe/`, `p31/`, `p32/` the 31E and 32E, `engine33/`, `p33/` the 33E/C, `engine34/`, `p34/` the 34C, `engine3xf/`, `p37/`, `p38/` the 37E and 38E/C (on the 12C engine). |
| `16c/index.html`, `index.html` | One page per model, and the landing page. |
| `public/` | Manifest, service worker, icons. The build injects the precache list into `sw.js`. |

## Adding a model

1. Engine in `src/engineNNx/` exposing keyDown/keyUp/lcd (cells + annunciators), tested against the matching Swift tests.
2. `src/snNNx/` with a layout (`KeySpec[]`) and `main.ts` using `createLcd` and `createKeypad`.
3. `snNNx/index.html`, an entry in `vite.config.ts` and a card in the landing page.

## Not done yet

- **12C, 15C, 11C, 10C** are live (pages `/12c/`, `/15c/`, `/11c/`, `/10c/`). Their engines use Double rounded to ten digits like the Swift code, so they are straightforward ports with the Swift tests as oracle, not firmware fixtures.
- The **HP-41 family** is a placeholder on the landing page.
- SwiftWasm was assessed and not used; see `FEASIBILITY.md`.

These are independent reimplementations, written from scratch from the originals' published handbooks and checked against their behaviour. It contains no HP ROM, firmware or other HP code, and it is not a product of, or affiliated with, Hewlett-Packard.
