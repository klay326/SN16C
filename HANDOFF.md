# HANDOFF — Voyager family phase 2 (worktree SN16C-12c, branch hp12c)

## Goal
Add HP-10C, 11C and 15C (scientific RPN) beside the 16C and 12C, and a first-launch chooser; phase 1 (12C) is done and must keep passing.

## Rules
- Do NOT edit Calculator.swift, Calculator+Program.swift, DecimalFloat.swift, or the 12C engine files.
- No project.pbxproj edits; no commit/push. From-scratch, no HP ROM code.
- No programming, complex, matrices, SOLVE or integrate in this phase (keys beep).
- There is no HP-14C in the Voyager line; skip it.

## Steps (tick, add one line under each)
1. [x] `SN16C/HP12C/VoyagerFace.swift`: generic `VoyagerFace` view + `FaceKey` (id String, label, f, g, row, col, role); move case/LCD/key drawing out of View12C.swift; `Calculator12CView` becomes a thin wrapper. Check: build; 12C tests pass.
2. [x] `SN16C/Sci/EngineSci.swift`: `enum SciAction`, `struct CalculatorSci: Codable, Equatable` (`variant`, `perform(_:)`, `lcd`, `displayText`): stack/LSTx, FIX/SCI/ENG, DEG/RAD/GRAD, trig+HYP, logs, powers, %, Δ%, n!, Cy,x/Py,x, R↔P, H↔HMS, stats, registers 0–19. Check: `SN16CTests/CalculatorSciTests.swift`.
3. [x] `SN16C/Sci/LayoutSci.swift` + `ModelSci.swift` + `ViewSci.swift`: key tables for 10C/11C/15C, `CalculatorSciModel`, `CalculatorSciView`. Check: build.
4. [x] `SN16C/CalculatorKind.swift`: add hp10c/hp11c/hp15c; `CalculatorChooserView` shown while the stored kind is empty; picker lists all five. Check: build; `defaults delete` shows chooser.
5. [x] Full test run; report implemented / verified / missing.

## Test command
cd /Users/kladams/projects/SN16C-12c && xcodebuild -project SN16C.xcodeproj -scheme SN16C -derivedDataPath build CODE_SIGN_IDENTITY="-" CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM="" test 2>&1 | tail -30
Done = `** TEST SUCCEEDED **`.

## Status log
Phase 1 (12C, 89 tests) finished earlier.

Phase 2 done: VoyagerFace, EngineSci (+16 tests), LayoutSci/ModelSci/ViewSci, 5-way picker + first-launch chooser. 105 tests pass. Missing: programming, 15C complex/matrix/SOLVE/integrate, dates/bonds on 12C.

Phase 3 done: 12C dates/bonds/INT + 99-line programming; 10C/11C/15C programming (GTO/GSB/RTN/TEST). 124 tests pass. Still missing: 15C complex, matrices, SOLVE, integrate; HP-41 family (separate effort).
