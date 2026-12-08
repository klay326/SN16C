# HANDOFF — 15C complex, matrices, SOLVE, integrate (branch hp12c)

## Goal
Give the 15C variant of the scientific engine complex numbers, matrices A–E, SOLVE and ∫xy; 10C/11C unchanged.

## Rules
- Only touch SN16C/Sci/*, SN16CTests/CalculatorSciTests.swift; another session (HP-41) shares this folder: don't touch its files, don't run git stash/switch branches.
- Build with its own dir: derivedDataPath build-15c (see test command). No pbxproj edits. Commit only my files when done.

## Steps (tick, one line under each)
1. [x] EngineSci.swift: `struct Slot {im, matrix}` per stack level (sx sy sz st sLast), moved by every stack op; `Matrix` storage; new `SciAction`s (complexToggle, reIm, toComplex, matrixKey, dim, resultSel, solve, integrate); `Pending.matrix(String)`. Check: old tests still pass.
2. [x] `SN16C/Sci/ComplexMatrixSci.swift`: `extendedAction(_:) -> Bool?` (complex ops, matrix ops: + − × ÷ 1/x, determinant, transpose, norms, DIM/RESULT/STO/RCL by letter), descriptor display. Check: tests `complex*`, `matrix*`.
3. [x] `SN16C/Sci/ProgramSci.swift`: `evalLine(_ line: Int, at: Double) -> Double?`; SOLVE (secant/bisection) and ∫xy (Romberg) via line-number subroutines. Check: tests `solve*`, `integrate*`.
4. [x] `LayoutSci.swift` legends (f ÷ SOLVE, f × ∫xy, f CHS MATRIX, f SIN DIM, f COS RESULT, f EEX CMPLX, f swap Re≷Im, f ENTER →C); `SciVariant.lacks` hides them on 10C/11C. Check: build.
5. [x] Full tests, commit.

## Test command
cd /Users/kladams/projects/SN16C-12c && xcodebuild -project SN16C.xcodeproj -scheme SN16C -derivedDataPath build-15c CODE_SIGN_IDENTITY="-" CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM="" test 2>&1 | tail -30
Done = `** TEST SUCCEEDED **`.

## Status log
- All 5 steps done; 130 tests pass (complex, matrix det/inverse, SOLVE x²−2, ∫x² 0..3).
