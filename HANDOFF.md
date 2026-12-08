# HANDOFF — HP-41 family (41C/41CV/41CX), branch hp12c, worktree SN16C-12c

## Goal
Add 41C, 41CV and 41CX as new calculators (alpha 12-char LCD, 35 keys, RPN+LASTX, keystroke programming) beside the 16C/12C/10C/11C/15C, reachable from `CalculatorKind`.

## Rules
- Do NOT edit Calculator.swift, Calculator+Program.swift, DecimalFloat.swift, or 12C/Sci engines. No pbxproj edits. No push. No HP ROM code (from scratch).
- New code lives in `SN16C/HP41/`, tests in `SN16CTests/Calculator41Tests.swift`.
- Numbers are Double rounded to 10 significant digits (not true BCD). Layout legends are from memory, NOT checked against a handbook.
- Prior phases (16C, 12C, 10C/11C/15C, 124 tests) are done and must keep passing.

## Steps (tick; add one line under each)
1. [x] `HP41/Engine41.swift` (+Functions41.swift): `struct Calculator41: Codable, Equatable` (`model: Model41`, stack x/y/z/t/lastX, regs, flags[56], alpha, fmt/digits/angle), `mutating func execute(_ name: String, _ arg: Operand?) throws`, `static func format(...)`. Check: Calculator41Tests math/stack/format.
2. [x] `HP41/Program41.swift` (+Keys41.swift): `Instr41`, `Operand`, program lines, labels, GTO/XEQ/RTN/END, tests (X?Y, ISG/DSE, FS?), `step()`, `pressKey(id:)` with arg prompts (IND, ST). Check: program tests (sum loop, factorial, subroutine).
3. [x] `HP41/Layout41.swift`: 35-key table (plain, shifted, alpha letter). Check: 35 unique ids; each name executes or is a prompt.
4. [x] `HP41/LCD41.swift`: `Lcd41` cells (12 chars, glued . , :, annunciators) + `AlphaLCDView` (14-segment drawing). Check: build; cell tests.
5. [x] `HP41/Model41.swift` + `View41.swift`: `Calculator41Model` (persist, run loop), `Calculator41View` (case, LCD, keys, USER/PRGM/ALPHA switch). Check: build, launch.
6. [x] `CalculatorKind.swift` + `SN16CApp.swift`: add hp41c/hp41cv/hp41cx, `RootCalculatorView` case. Check: build; chooser lists 8.
7. [x] `HP41/Module41.swift`: `protocol Module41` (name, functions by name) + registry; `MathModule41` (SINH, COSH, TANH, ASINH, ACOSH, ATANH). Check: module tests.
8. [x] Full test run; run the app; write report (implemented / verified / missing).
9. [ ] Later (not this session): Stat, Time (41CX built-in clock), Financial, Extended Functions, X-Memory, printer, HP-IL, card reader, SOLVE/INTEG pacs.

## Test command
cd /Users/kladams/projects/SN16C-12c && xcodebuild -project SN16C.xcodeproj -scheme SN16C -derivedDataPath build CODE_SIGN_IDENTITY="-" CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM="" test 2>&1 | tail -30
Done = `** TEST SUCCEEDED **`.

## Status log
Steps 1-8 done. Tests: 63 new XCTest (Calculator41Tests, Calculator41ProgramTests) + 130 existing Swift Testing, all pass.
UI (LCD41.swift, Model41.swift, View41.swift) builds and launches; NOT visually checked (screenshot was black). Next session: look at it, check layout/legends vs a handbook, then step 9 modules.

Polish pass: 41 face redrawn (bevelled caps, front faces, dark bezel); first-launch chooser removed, Calculator menu (cmd-1..8) added, default 16C. Screenshot-checked: 2 ENTER 3 + shows 5.0000. Open: split 41 into own app target (needs name/bundle id/icon/Sparkle decisions), layout legends vs handbook.
