// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation
import Testing
@testable import SN16C

/// Expected values are worked from the mathematical definitions, not read off a real
/// calculator.
struct CalculatorSciTests {
    private func num(_ s: String) -> [SciAction] {
        s.map { $0 == "." ? .dot : .digit(Int(String($0))!) }
    }

    /// Runs a script: words are numbers or action names.
    private func calc(_ script: String, _ variant: SciVariant = .c11) -> CalculatorSci {
        var c = CalculatorSci(variant: variant)
        let names: [String: SciAction] = [
            "ENTER": .enter, "CLX": .clx, "CHS": .chs, "EEX": .eex, "swap": .swap, "R": .rollDown,
            "+": .add, "-": .sub, "*": .mul, "/": .div, "yx": .pow, "sqrt": .sqrt, "sq": .square,
            "exp": .exp, "tenX": .tenX, "recip": .recip, "ln": .ln, "log": .log,
            "sin": .sin, "cos": .cos, "tan": .tan, "asin": .asin, "acos": .acos, "atan": .atan,
            "hyp": .hyp, "ahyp": .ahyp, "pi": .pi, "abs": .abs, "int": .intg, "frac": .frac,
            "rnd": .rnd, "fact": .fact, "perm": .perm, "comb": .comb, "pct": .pct, "dpct": .deltaPct,
            "rect": .toRect, "polar": .toPolar, "hms": .toHMS, "hours": .fromHMS,
            "deg": .deg, "rad": .rad, "grd": .grd, "fix": .fix, "sci": .sci, "eng": .eng,
            "sto": .sto, "rcl": .rcl, "S+": .sigmaPlus, "S-": .sigmaMinus, "mean": .mean,
            "sdev": .stdev, "lr": .regression, "clS": .clearSigma, "lstx": .lastX, "rup": .rollUp,
            "ON": .on,
        ]
        for w in script.split(separator: " ") {
            if let a = names[String(w)] { c.perform(a) } else { num(String(w)).forEach { c.perform($0) } }
        }
        return c
    }

    private func close(_ a: Double, _ b: Double, _ tol: Double = 1e-9) -> Bool {
        abs(a - b) <= tol * max(1, abs(b))
    }

    @Test func stackAndArithmetic() {
        let c = calc("1 ENTER 2 ENTER 3 ENTER 4")
        #expect([c.liveX, c.y, c.z, c.t] == [4, 3, 2, 1])
        #expect(calc("3 ENTER 4 + 5 ENTER 6 + *").x == 77)
        #expect(calc("10 ENTER 4 /").x == 2.5)
        #expect(calc("7 ENTER 3 - lstx").x == 3)
        let r = calc("1 ENTER 2 ENTER 3 ENTER 4 rup")
        #expect([r.x, r.y, r.z, r.t] == [1, 4, 3, 2])
        #expect(calc("1 ENTER 0 /").error == 0)
    }

    @Test func displayModes() {
        #expect(calc("pi").displayText == "3.1416")
        #expect(calc("pi", .c10).displayText == "3.14")
        #expect(calc("fix 0 2.6 ENTER").displayText == "3.")
        #expect(calc("sci 3 12345.678 ENTER").displayText == "1.235 04")
        #expect(calc("eng 2 12345.678 ENTER").displayText == "12.3 03")
        #expect(calc("sci 2 0.00123 ENTER").displayText == "1.23-03")
        #expect(calc("fix 9 123456 ENTER").displayText.hasSuffix("05"))  // too wide for FIX
        #expect(calc("12 CHS").displayText == "-12")
        #expect(calc("1 EEX 3 ENTER").x == 1000)
    }

    @Test func trigInDegrees() {
        #expect(calc("30 sin").x == 0.5)
        #expect(calc("60 cos").x == 0.5)
        #expect(calc("45 tan").x == 1)
        #expect(calc("90 sin").x == 1)
        #expect(calc("90 cos").x == 0)
        #expect(calc("180 sin").x == 0)
        #expect(calc("270 sin").x == -1)
        #expect(calc("90 tan").error == 0)
        #expect(calc("0.5 asin").x == 30)
        #expect(calc("1 atan").x == 45)
        #expect(calc("0 acos").x == 90)
        #expect(calc("2 asin").error == 0)
    }

    @Test func trigInOtherModes() {
        #expect(close(calc("rad pi 2 / sin").x, 1))  // 3.141592654 / 2 is close enough to π/2
        #expect(calc("grd 100 sin").x == 1)
        #expect(calc("grd 50 tan").x == 1)
        #expect(calc("rad 1 atan 4 *").x == 3.141592654)
    }

    @Test func hyperbolic() {
        let s = calc("1 hyp sin")
        #expect(close(s.x, 1.175201194))
        #expect(close(calc("1.175201194 ahyp sin").x, 1, 1e-8))
        #expect(close(calc("1 hyp cos").x, 1.543080635))
        #expect(close(calc("1 hyp sin", .c10).x, 0.01745240644))  // 10C has no HYP: plain sin of 1°
    }

    @Test func powersAndLogs() {
        #expect(calc("2 ENTER 10 yx").x == 1024)
        #expect(calc("16 sqrt").x == 4)
        #expect(calc("3 sq").x == 9)
        #expect(calc("1 exp").x == 2.718281828)
        #expect(calc("2 tenX").x == 100)
        #expect(calc("1000 log").x == 3)
        #expect(close(calc("10 ln").x, 2.302585093))
        #expect(calc("4 recip").x == 0.25)
        #expect(calc("0 ln").error == 0)
        #expect(calc("1 CHS sqrt").error == 0)
        #expect(calc("5 fact").x == 120)
        #expect(close(calc("0.5 fact").x, 0.8862269255))
    }

    @Test func roundingAndParts() {
        #expect(calc("12.75 CHS int").x == -12)
        #expect(calc("12.75 CHS frac").x == -0.75)
        #expect(calc("12.75 CHS abs").x == 12.75)
        #expect(calc("fix 2 2.675 rnd").x == 2.68)
    }

    @Test func percent() {
        let c = calc("200 ENTER 15 pct")
        #expect(c.x == 30 && c.y == 200)
        #expect(calc("40 ENTER 50 dpct").x == 25)
    }

    @Test func combinationsAndPermutations() {
        #expect(calc("5 ENTER 2 comb").x == 10)
        #expect(calc("5 ENTER 2 perm").x == 20)
        #expect(calc("2 ENTER 5 comb").error == 0)
    }

    @Test func polarAndRectangular() {
        let p = calc("4 ENTER 3 polar")  // y = 4, x = 3
        #expect(p.x == 5)
        #expect(close(p.y, 53.13010235))
        let r = calc("53.13010235 ENTER 5 rect")
        #expect(close(r.x, 3, 1e-8))
        #expect(close(r.y, 4, 1e-8))
        #expect(calc("90 ENTER 2 rect").y == 2)
    }

    @Test func hoursAndHMS() {
        #expect(calc("3.5 hms").x == 3.3)
        #expect(calc("1.5 hms").x == 1.3)
        #expect(close(calc("2.3045 hours").x, 2.5125))
        #expect(calc("0.75 hms").x == 0.45)
    }

    @Test func storageRegisters() {
        var c = calc("42 sto 5 CLX rcl 5")
        #expect(c.x == 42)
        c = calc("10 sto 1 5 sto + 1 3 sto * 1 rcl 1")
        #expect(c.x == 45)
        c = calc("2 sto 2 20 rcl / 2")
        #expect(c.x == 10)
        c.perform(.sto); c.perform(.dot); c.perform(.digit(4))
        #expect(c.registers[14] == 10)
        #expect(calc("1 sto 3 0 sto / 3").error == 0)
    }

    @Test func statistics() {
        var c = calc("2 ENTER 1 S+ 4 ENTER 2 S+ 5 ENTER 3 S+ 9 ENTER 4 S+")
        #expect(c.x == 4)
        c.perform(.mean)
        #expect(c.x == 2.5 && c.y == 5)
        c.perform(.stdev)
        #expect(close(c.x, 1.2909944487))
        #expect(close(c.y, 2.943920289))
        let l = calc("2 ENTER 1 S+ 4 ENTER 2 S+ 6 ENTER 3 S+ 5 lr")
        #expect(close(l.x, 10) && close(l.y, 1))
        #expect(calc("mean").error == 2)
    }

    @Test func variantsDifferInWhatTheyAllow() {
        var c = CalculatorSci(variant: .c10)
        let noHyp = c.perform(.hyp)
        let noComb = c.perform(.comb)
        #expect(!noHyp && !noComb)
        var d = CalculatorSci(variant: .c15)
        let hyp = d.perform(.hyp)
        #expect(hyp)
    }

    @Test func prefixAndPower() {
        var c = CalculatorSci(variant: .c11)
        c.perform(.shiftG)
        #expect(c.lcd.g)
        c.perform(.on)
        #expect(c.lcd == LCD())
        c.perform(.on)
        #expect(c.isOn)
    }

    @Test func codableRoundTrip() throws {
        let c = calc("pi sto 3 sci 4 5 ENTER 6 S+")
        let data = try JSONEncoder().encode(c)
        #expect(try JSONDecoder().decode(CalculatorSci.self, from: data) == c)
    }
}

/// Programming on the scientific models.
struct CalculatorSciProgramTests {
    private func id(_ a: SciAction) -> String { CalculatorSciModel.id(for: a)! }

    /// Words: numbers, action names, "PR" (f P/R), "RS", "GTO", "GSB", "RTN", "TEST".
    private func keys(_ script: String, on c: inout CalculatorSci) {
        let names: [String: SciAction] = [
            "ENTER": .enter, "+": .add, "-": .sub, "*": .mul, "/": .div, "sto": .sto, "rcl": .rcl,
            "f": .shiftF, "g": .shiftG, "sqrt": .sqrt, "swap": .swap, "sin": .sin, "CLX": .clx,
        ]
        for w in script.split(separator: " ") {
            switch w {
            case "PR": c.pressKey(id: id(.shiftF)); c.pressKey(id: "2-0")
            case "RS": c.pressKey(id: "2-0")
            case "sq": c.pressKey(id: id(.shiftG)); c.pressKey(id: "0-0")  // x²
            case "GTO": c.pressKey(id: "1-1")
            case "GSB": c.pressKey(id: "2-1")
            case "RTN": c.pressKey(id: id(.shiftG)); c.pressKey(id: "2-1")
            case "TEST": c.pressKey(id: id(.shiftG)); c.pressKey(id: "2-3")
            default:
                if let a = names[String(w)] { c.pressKey(id: id(a)) } else {
                    for ch in w { c.pressKey(id: id(ch == "." ? .dot : .digit(Int(String(ch))!))) }
                }
            }
        }
    }

    private func runToEnd(_ c: inout CalculatorSci) {
        var n = 0
        while c.running, n < 100_000 { c.step(); n += 1 }
    }

    @Test func recordsAndRuns() {
        var c = CalculatorSci(variant: .c11)
        keys("PR 2 * PR GTO 0 0 5 RS", on: &c)
        #expect(c.program.count == 2)
        runToEnd(&c)
        #expect(c.x == 10)
    }

    @Test func loopWithTestSumsOneToTen() {
        var c = CalculatorSci(variant: .c15)
        // 0 STO 0; 1 STO 1; loop: RCL 1 STO+ 0; RCL 1 1 + STO 1; 10 ENTER RCL 1; TEST x≤y; GTO 06; RCL 0
        keys("PR 0 sto 0 1 sto 1 rcl 1 sto + 0 rcl 1 1 + sto 1 1 0 ENTER rcl 1 TEST . 0 GTO 0 6 rcl 0 PR", on: &c)
        keys("GTO 0 0 RS", on: &c)
        runToEnd(&c)
        #expect(c.error == nil)
        #expect(c.x == 55)
    }

    @Test func subroutineReturns() {
        var c = CalculatorSci(variant: .c11)
        // main: 3 GSB 05 ... ; sub at line 5: sq RTN
        keys("PR 3 GSB 0 5 RS sq RTN PR", on: &c)  // lines: 3 | GSB 0 5 (3 lines) | R/S | sq | RTN
        #expect(c.program.count == 7)
        keys("GTO 0 0 RS", on: &c)
        runToEnd(&c)
        #expect(c.x == 9)
    }

    @Test func programModeDisplayAndClear() {
        var c = CalculatorSci(variant: .c10)
        keys("PR 7", on: &c)
        #expect(c.lcd.prgm)
        #expect(c.displayText.hasPrefix("001-"))
        keys("f", on: &c)
        c.pressKey(id: "2-2")  // f CL PRGM
        #expect(c.program.isEmpty)
    }

    @Test func anyKeyStops() {
        var c = CalculatorSci(variant: .c11)
        keys("PR GTO 0 0 PR RS", on: &c)
        #expect(c.running)
        for _ in 0..<20 { c.step() }
        c.pressKey(id: id(.digit(1)))
        #expect(!c.running)
    }
}

/// 15C extras: complex numbers, matrices, SOLVE and integration.
struct CalculatorSci15Tests {
    private func id(_ a: SciAction) -> String { CalculatorSciModel.id(for: a)! }
    private func close(_ a: Double, _ b: Double, _ tol: Double = 1e-8) -> Bool { abs(a - b) <= tol * max(1, abs(b)) }

    private func press(_ words: String, on c: inout CalculatorSci) {
        let names: [String: SciAction] = [
            "ENTER": .enter, "CHS": .chs, "+": .add, "-": .sub, "*": .mul, "/": .div, "sqrt": .sqrt,
            "swap": .swap, "sto": .sto, "rcl": .rcl,
            "CMPLX": .eex, "REIM": .swap, "TOC": .enter,
            "MATRIX": .chs, "DIM": .sin, "RESULT": .cos, "recip": .recip,
            "A": .sqrt, "B": .exp, "C": .tenX,
        ]
        let shifted: Set<String> = ["CMPLX", "REIM", "TOC", "MATRIX", "DIM", "RESULT"]
        for w in words.split(separator: " ") {
            let s = String(w)
            switch s {
            case "PR": c.pressKey(id: id(.shiftF)); c.pressKey(id: "2-0")
            case "RS": c.pressKey(id: "2-0")
            case "RTN": c.pressKey(id: id(.shiftG)); c.pressKey(id: "2-1")
            case "sq": c.pressKey(id: id(.shiftG)); c.pressKey(id: id(.sqrt))
            case "abs": c.pressKey(id: id(.shiftG)); c.pressKey(id: id(.chs))
            case "SOLVE": c.pressKey(id: id(.shiftF)); c.pressKey(id: id(.div))
            case "INTEG": c.pressKey(id: id(.shiftF)); c.pressKey(id: id(.mul))
            default:
                if let a = names[s] {
                    if shifted.contains(s) { c.pressKey(id: id(.shiftF)) }
                    c.pressKey(id: id(a))
                } else {
                    for ch in s { c.pressKey(id: id(ch == "." ? .dot : .digit(Int(String(ch))!))) }
                }
            }
        }
    }

    @Test func complexMultiply() {
        var c = CalculatorSci(variant: .c15)
        // (3+4i)(1-2i) = 11 - 2i
        press("CMPLX 3 ENTER 4 TOC", on: &c)           // Re in Y, Im in X -> 3+4i
        press("1 ENTER 2 CHS TOC *", on: &c)
        #expect(close(c.x, 11))
        #expect(close(c.sx.im, -2))
    }

    @Test func complexAbsAndSqrt() {
        var c = CalculatorSci(variant: .c15)
        press("CMPLX 3 ENTER 4 TOC abs", on: &c)
        #expect(close(c.x, 5))
        var d = CalculatorSci(variant: .c15)
        press("CMPLX 4 CHS ENTER 0 TOC sqrt", on: &d)
        #expect(close(d.x, 0, 1e-9))
        #expect(close(d.sx.im, 2))
    }

    @Test func matrixDeterminantAndInverse() {
        var c = CalculatorSci(variant: .c15)
        press("2 ENTER 2 DIM A", on: &c)
        press("1 sto A 2 sto A 3 sto A 4 sto A", on: &c)
        #expect(c.matrices[0].data == [1, 2, 3, 4])
        press("MATRIX 1 rcl CHS A", on: &c)
        #expect(c.sx.matrix == 0)
        // determinant of [[1,2],[3,4]] is -2
        press("MATRIX 9", on: &c)
        #expect(close(c.x, -2))
        // inverse is [[-2,1],[1.5,-0.5]], put in the RESULT matrix
        var d = CalculatorSci(variant: .c15)
        press("2 ENTER 2 DIM A 1 sto A 2 sto A 3 sto A 4 sto A RESULT B MATRIX 1 rcl CHS A recip", on: &d)
        let inv = d.matrices[1].data
        let want = [-2, 1, 1.5, -0.5]
        #expect(inv.count == 4 && zip(inv, want).allSatisfy { close($0, $1) })
    }

    @Test func solveRoot() {
        var c = CalculatorSci(variant: .c15)
        press("PR sq 2 - RTN PR", on: &c)          // f(x) = x² − 2
        press("1 ENTER 2 SOLVE 0 0", on: &c)
        #expect(c.error == nil)
        #expect(close(c.x, 2.0.squareRoot(), 1e-9))
    }

    @Test func integrateParabola() {
        var c = CalculatorSci(variant: .c15)
        press("PR sq RTN PR", on: &c)              // f(x) = x²
        press("0 ENTER 3 INTEG 0 0", on: &c)
        #expect(c.error == nil)
        #expect(close(c.x, 9, 1e-9))
    }

    @Test func tenAndElevenLackExtras() {
        var c = CalculatorSci(variant: .c11)
        press("CMPLX", on: &c)
        #expect(!c.complexMode)
    }
}
