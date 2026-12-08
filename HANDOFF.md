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

## Split: separate 41 app (user-approved pbxproj edit) — product KA-41, module KA41, bundle com.kladams.ka41
S1. [x] Move `SN16C/HP41`->`HP41/`; `KeySound`,`WindowShadow`,`KeyableWindow`,`CheckForUpdatesView`+Palette/BrushedMetal/Badge (new `Shared/Look.swift`) ->`Shared/`.
S2. [x] Remove 41 from `CalculatorKind.swift`/`SN16CApp.swift` (Voyager app = 5 calculators).
S3. [x] `KA41/`: `KA41App.swift` (@main, Models, Model41 menu), Info.plist (Sparkle placeholders, updater off), Assets (copy icon).
S4. [x] `project.pbxproj`: targets KA41 + KA41Tests, groups HP41/Shared/KA41/KA41Tests; schemes KA41 + SN16C tests both.
S5. [x] Tests to `KA41Tests/` (`@testable import KA41`); `release-ka41.sh` copy of release.sh with TODO placeholders. Test command above must pass.

## Phase 2 (this round)
T1. [x] `HP41/Module41.swift`: `Time` module (TIME DATE DOW DATE+ DDAYS MDY DMY ADATE ATIME ATIME24; `Calculator41.now` injectable), built into 41CX. Check: KA41Tests/Calculator41ExtraTests.
T2. [x] `HP41/Keys41.swift`: CATALOG 1-3 browse (SST/BST, R/S runs, ← exits) and ASN (name then key; used in USER mode). Check: same tests.
T3. [x] Full test run; commit. Not doable without user: legend check (needs photo), Sparkle/release keys, push.

## Status log
Steps 1-8 done earlier (41 engine/UI, 63 tests). Polish + Calculator menu done (3d4c465). KA-41 split done (S1-S5), both apps launch, all tests pass. Placeholder icon; no real Sparkle keys/feed for KA-41 yet.
Phase 2 done: Time module (CX), CATALOG, ASN; 73 KA41 tests. Still needs user: legend photo, Sparkle/release keys, push.
