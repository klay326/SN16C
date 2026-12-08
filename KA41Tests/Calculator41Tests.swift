// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import XCTest
@testable import KA41

/// Expected values here are worked out by hand or from well-known constants. None is checked against
/// real HP-41 hardware or the HP handbook yet.
final class Calculator41Tests: XCTestCase {
    /// Presses keys by their plain name, then by their shifted name (pressing SHIFT first).
    /// Numbers like "12.5" type digit by digit; "A:" followed by letters presses alpha keys.
    private func keys(_ c: inout Calculator41, _ names: String...) {
        for n in names { press(&c, n) }
    }

    private func press(_ c: inout Calculator41, _ n: String) {
        if n == "alpha" || n == "user" || n == "prgm" {
            c.pressKey(id: n)
        } else if n.hasPrefix("@"), let id = Layout41.id(forAlpha: String(n.dropFirst())) {
            c.pressKey(id: id)
        } else if let id = Layout41.id(forPlain: n) {
            c.pressKey(id: id)
        } else if let spec = Layout41.keys.first(where: { $0.shifted == n }) {
            c.pressKey(id: Layout41.id(forPlain: "SHIFT")!)
            c.pressKey(id: spec.id)
        } else {
            for ch in n {
                c.pressKey(id: Layout41.id(forPlain: ch == "." ? "·" : String(ch))!)
            }
        }
    }

    private func calc(_ model: Model41 = .cv41) -> Calculator41 { Calculator41(model: model) }

    // MARK: Stack and arithmetic

    func testAddAndDisplay() {
        var c = calc()
        keys(&c, "2", "ENTER↑", "3", "+")
        XCTAssertEqual(c.x, 5)
        XCTAssertEqual(c.displayText, "5.0000")
    }

    func testDivideAndLastX() {
        var c = calc()
        keys(&c, "1", "ENTER↑", "3", "÷")
        XCTAssertEqual(c.displayText, "0.3333")
        keys(&c, "LASTX")
        XCTAssertEqual(c.x, 3)
        XCTAssertEqual(c.y, Calculator41.r10(1.0 / 3))
    }

    func testStackLiftAndRoll() {
        var c = calc()
        keys(&c, "1", "ENTER↑", "2", "ENTER↑", "3", "ENTER↑", "4")
        XCTAssertEqual([c.x, c.y, c.z, c.t], [4, 3, 2, 1])
        keys(&c, "RDN")
        XCTAssertEqual([c.x, c.y, c.z, c.t], [3, 2, 1, 4])
        keys(&c, "X<>Y")
        XCTAssertEqual([c.x, c.y], [2, 3])
    }

    func testEnterDisablesLiftAndClxToo() {
        var c = calc()
        keys(&c, "5", "ENTER↑", "7")
        XCTAssertEqual([c.x, c.y], [7, 5])
        keys(&c, "ENTER↑", "9")
        XCTAssertEqual([c.x, c.y, c.z], [9, 7, 5])
    }

    func testChsAndEex() {
        var c = calc()
        keys(&c, "1", "2", "CHS")
        XCTAssertEqual(c.x, -12)
        keys(&c, "ENTER↑", "1.5", "EEX", "3")
        XCTAssertEqual(c.x, 1500)
        keys(&c, "CHS")
        XCTAssertEqual(c.x, 1.5e-3)
    }

    func testBackspaceWhileTyping() {
        var c = calc()
        keys(&c, "1", "2", "3", "←")
        XCTAssertEqual(c.x, 12)
        keys(&c, "←", "←")
        XCTAssertEqual(c.x, 0)
    }

    func testPercentKeepsY() {
        var c = calc()
        keys(&c, "200", "ENTER↑", "15", "%")
        XCTAssertEqual(c.x, 30)
        XCTAssertEqual(c.y, 200)
        keys(&c, "RDN")
        keys(&c, "100", "ENTER↑", "125", "%CH")
        XCTAssertEqual(c.x, 25)
    }

    func testPowerRootsAndLogs() {
        var c = calc()
        keys(&c, "2", "ENTER↑", "10", "Y^X")
        XCTAssertEqual(c.x, 1024)
        keys(&c, "SQRT")
        XCTAssertEqual(c.x, 32)
        keys(&c, "LOG")
        XCTAssertEqual(c.x, Calculator41.r10(log10(32)))
        keys(&c, "1", "E^X")
        XCTAssertEqual(c.x, 2.718281828)
    }

    func testFactorialAndMod() throws {
        var c = calc()
        c.x = 10
        try c.execute("FACT")
        XCTAssertEqual(c.x, 3628800)
        c.y = 17; c.x = 5
        try c.execute("MOD")
        XCTAssertEqual(c.x, 2)
        c.y = -7; c.x = 3
        try c.execute("MOD")
        XCTAssertEqual(c.x, 2)
    }

    func testErrorsShowMessages() {
        var c = calc()
        keys(&c, "1", "ENTER↑", "0", "÷")
        XCTAssertEqual(c.displayText, "DATA ERROR")
        keys(&c, "←")
        XCTAssertNil(c.message)
        keys(&c, "1", "CHS", "SQRT")
        XCTAssertEqual(c.displayText, "DATA ERROR")
    }

    func testRangeError() {
        var c = calc()
        keys(&c, "1", "EEX", "9", "9", "ENTER↑", "10", "×")
        XCTAssertEqual(c.displayText, "OUT OF RANGE")
    }

    // MARK: Trigonometry

    func testTrigInDegrees() {
        var c = calc()
        keys(&c, "30", "SIN")
        XCTAssertEqual(c.x, 0.5)
        keys(&c, "60", "COS")
        XCTAssertEqual(c.x, 0.5)
        keys(&c, "1", "ATAN")
        XCTAssertEqual(c.x, 45)
        keys(&c, "1", "ASIN")
        XCTAssertEqual(c.x, 90)
    }

    func testTrigInRadiansAndGrads() throws {
        var c = calc()
        try c.execute("RAD")
        c.x = Calculator41.r10(.pi / 2)
        try c.execute("SIN")
        XCTAssertEqual(c.x, 1)
        try c.execute("GRAD")
        c.x = 100
        try c.execute("SIN")
        XCTAssertEqual(c.x, 1)
        XCTAssertTrue(c.lcd.grad)
    }

    func testTan90IsAnError() throws {
        var c = calc()
        c.x = 90
        XCTAssertThrowsError(try c.execute("TAN"))
    }

    func testPolarRectangular() throws {
        var c = calc()
        c.y = 45; c.x = 10          // angle 45, radius 10
        try c.execute("P-R")
        XCTAssertEqual(c.x, 7.071067812)
        XCTAssertEqual(c.y, 7.071067812)
        try c.execute("R-P")
        XCTAssertEqual(c.x, 10)
        XCTAssertEqual(c.y, 45)
    }

    func testHoursMinutesSeconds() throws {
        var c = calc()
        c.x = 1.5
        try c.execute("HMS")
        XCTAssertEqual(c.x, 1.3)
        try c.execute("HR")
        XCTAssertEqual(c.x, 1.5)
        c.y = 1.45; c.x = 0.30      // 1h45m + 0h30m
        try c.execute("HMS+")
        XCTAssertEqual(c.x, 2.15)
    }

    // MARK: Display formats

    func testFixFormat() {
        XCTAssertEqual(Calculator41.format(1234567.891, .fix, 2), "1,234,567.89")
        XCTAssertEqual(Calculator41.format(0.00001, .fix, 4), "0.0000")
        XCTAssertEqual(Calculator41.format(-0.5, .fix, 4), "-0.5000")
        XCTAssertEqual(Calculator41.format(9.99999, .fix, 2), "10.00")
        XCTAssertEqual(Calculator41.format(0, .fix, 2), "0.00")
        XCTAssertEqual(Calculator41.format(0.5, .fix, 0), "1.")
        XCTAssertEqual(Calculator41.format(0.99996, .fix, 4), "1.0000")
        XCTAssertEqual(Calculator41.format(-0.00001, .fix, 4), "0.0000")
        XCTAssertEqual(Calculator41.format(1234.5, .fix, 4, grouping: false), "1234.5000")
    }

    func testFixFallsBackToScientific() {
        XCTAssertEqual(Calculator41.format(1.23456789e12, .fix, 4), "1.2346 12")
    }

    func testSciAndEngFormats() {
        XCTAssertEqual(Calculator41.format(12345, .sci, 4), "1.2345 04")
        XCTAssertEqual(Calculator41.format(0.000123456, .sci, 3), "1.235-04")
        XCTAssertEqual(Calculator41.format(12345, .eng, 2), "12.3 03")
        XCTAssertEqual(Calculator41.format(0.000123456, .eng, 3), "123.5-06")
        XCTAssertEqual(Calculator41.format(-5, .sci, 2), "-5.00 00")
        XCTAssertEqual(Calculator41.format(99999, .sci, 2), "1.00 05")
    }

    func testFormatKeysChangeDisplay() {
        var c = calc()
        keys(&c, "FIX", "2", "3.14159")
        XCTAssertEqual(c.displayText, "3.14159_")
        keys(&c, "ENTER↑")
        XCTAssertEqual(c.displayText, "3.14")
        keys(&c, "SCI", "3")
        XCTAssertEqual(c.displayText, "3.142 00")
        keys(&c, "ENG", "1")
        XCTAssertEqual(c.displayText, "3.1 00")
    }

    func testRoundUsesDisplay() throws {
        var c = calc()
        try c.execute("FIX", .reg(2))
        c.x = 2.345678
        try c.execute("RND")
        XCTAssertEqual(c.x, 2.35)
    }

    func testEntryShowsCursorAndExponent() {
        var c = calc()
        keys(&c, "1", "2", "·", "5")
        XCTAssertEqual(c.displayText, "12.5_")
        keys(&c, "EEX", "3", "CHS")
        XCTAssertEqual(c.displayText, "12.5-03_")
    }

    // MARK: Registers, flags, statistics

    func testStoRclAndRegisterArithmetic() {
        var c = calc()
        keys(&c, "42", "STO", "05", "←", "←", "RCL", "05")
        XCTAssertEqual(c.x, 42)
        keys(&c, "8", "STO", "+", "05")
        XCTAssertEqual(c.regs[5].n, 50)
        keys(&c, "2", "STO", "÷", "05")
        XCTAssertEqual(c.regs[5].n, 25)
        keys(&c, "RCL", "99")
        XCTAssertEqual(c.displayText, "NONEXISTENT")
    }

    func testIndirectAndStackRegisters() {
        var c = calc()
        keys(&c, "7", "STO", "10")
        keys(&c, "3", "STO", "11")          // R11 = 3
        keys(&c, "RCL", "·", "11")          // RCL IND 11 → R03
        XCTAssertEqual(c.x, 0)
        keys(&c, "9", "STO", "03", "RCL", "·", "11")
        XCTAssertEqual(c.x, 9)
        keys(&c, "5", "ENTER↑", "6", "STO", "·", "·", "@Y")
        XCTAssertEqual(c.y, 6)
    }

    func testSizeAndNoRoom() throws {
        var c = calc(.c41)
        try c.execute("SIZE", .reg(30))
        XCTAssertEqual(c.regs.count, 30)
        XCTAssertThrowsError(try c.execute("SIZE", .reg(100))) { XCTAssertEqual($0 as? Err41, .noRoom) }
        var cv = calc(.cv41)
        XCTAssertNoThrow(try cv.execute("SIZE", .reg(300)))
    }

    func testFlags() {
        var c = calc()
        keys(&c, "SF", "03")
        XCTAssertTrue(c.flags[3])
        XCTAssertTrue(c.lcd.flags[3])
        keys(&c, "FS?", "03")
        XCTAssertEqual(c.displayText, "YES")
        keys(&c, "←", "CF", "03", "FS?", "03")
        XCTAssertEqual(c.displayText, "NO")
    }

    func testStatistics() throws {
        var c = calc()
        // Points (x, y): (1,2) (2,4) (3,5) (4,4) (5,5)
        for (px, py) in [(1.0, 2.0), (2, 4), (3, 5), (4, 4), (5, 5)] {
            c.y = py; c.x = px
            try c.execute("Σ+")
        }
        XCTAssertEqual(c.x, 5)                       // n
        try c.execute("MEAN")
        XCTAssertEqual(c.x, 3)
        XCTAssertEqual(c.y, 4)
        try c.execute("SDEV")
        XCTAssertEqual(c.x, 1.58113883)              // sqrt(2.5)
        XCTAssertEqual(c.y, 1.224744871)             // sqrt(1.5)
        c.y = 5; c.x = 5
        try c.execute("Σ-")
        XCTAssertEqual(c.regs[11 + 5].n, 4)
    }

    func testIsgAndDse() throws {
        var c = calc()
        c.regs[1] = Reg41(n: 1.003)                  // counter 1, final 3
        var skips: [Bool] = []
        for _ in 0..<3 {
            try c.execute("ISG", .reg(1))
            skips.append(c.testResult == false)
        }
        XCTAssertEqual(skips, [false, false, true])
        XCTAssertEqual(c.regs[1].n, 4.003)
        c.regs[2] = Reg41(n: 3.001)
        try c.execute("DSE", .reg(2))
        try c.execute("DSE", .reg(2))
        try c.execute("DSE", .reg(2))
        XCTAssertEqual(c.testResult, false)          // 0 <= 1: skip
    }

    func testTests() {
        var c = calc()
        keys(&c, "5", "ENTER↑", "5", "X=Y?")
        XCTAssertEqual(c.displayText, "YES")
        keys(&c, "←", "6", "X≤Y?")
        XCTAssertEqual(c.displayText, "NO")
    }

    // MARK: Alpha

    func testAlphaTypingAndRegisters() {
        var c = calc()
        keys(&c, "alpha", "@H", "@I")
        XCTAssertEqual(c.alpha, "HI")
        XCTAssertEqual(c.displayText, "HI_")
        keys(&c, "alpha")
        XCTAssertFalse(c.alphaMode)
    }

    func testAstoArclThroughFunctions() throws {
        var c = calc()
        c.alpha = "ABCDEFGHI"
        try c.execute("ASTO", .reg(4))
        XCTAssertEqual(c.regs[4].s, "ABCDEF")
        try c.execute("CLA")
        try c.execute("ARCL", .reg(4))
        XCTAssertEqual(c.alpha, "ABCDEF")
        c.x = 2.5
        try c.execute("ARCL", .st("X"))
        XCTAssertEqual(c.alpha, "ABCDEF2.5000")
        XCTAssertThrowsError(try c.execute("RCL", .reg(4))) { XCTAssertEqual($0 as? Err41, .alphaData) }
    }

    func testShiftedStoRclInAlphaGiveAstoArcl() {
        var c = calc()
        c.alpha = "XYZ"
        c.alphaMode = true
        keys(&c, "LBL", "07")        // shifted STO in ALPHA mode is ASTO
        XCTAssertEqual(c.regs[7].s, "XYZ")
        c.alpha = ""
        keys(&c, "GTO", "07")
        XCTAssertEqual(c.alpha, "XYZ")
    }

    // MARK: Layout

    func testLayoutHas35UniqueKeys() {
        XCTAssertEqual(Layout41.keys.count, 35)
        XCTAssertEqual(Set(Layout41.keys.map(\.id)).count, 35)
        XCTAssertEqual(Layout41.keys.filter { $0.col < 0 || $0.col > 4 || $0.row > 7 }.count, 0)
    }

    func testEveryKeyFunctionIsKnown() {
        let c = calc()
        let special: Set<String> = ["SHIFT", "ENTER↑", "ASN", "CATALOG", "CHS", "EEX", "←", "R/S", "SST", "BST", "·", "RTN"]
        for key in Layout41.keys {
            for name in [key.plain, key.shifted].compactMap({ $0 }) {
                let isDigit = name.count == 1 && name.first!.isNumber
                XCTAssertTrue(
                    isDigit || special.contains(name) || c.knows(name), "\(name) on \(key.id) is not a function")
            }
        }
    }

    // MARK: Display cells

    func testCellsAttachPunctuation() {
        let cells = Lcd41.cells(from: "1,234.5000")
        XCTAssertEqual(cells.count, 8)
        XCTAssertEqual(cells[0].tail, ",")
        XCTAssertEqual(cells[3].tail, ".")
        XCTAssertEqual(Lcd41.cells(from: "DATA ERROR").count, 10)
        XCTAssertEqual(Lcd41(cells: Lcd41.cells(from: "1,234.5000")).text, "1,234.5000")
    }

    func testLongMessageIsCutToTwelve() {
        XCTAssertEqual(Lcd41.cells(from: "THIS IS A VERY LONG LINE").count, 12)
    }

    // MARK: Modules

    func testMathModuleNeedsPluggingIn() throws {
        var c = calc()
        c.x = 1
        XCTAssertThrowsError(try c.execute("SINH")) { XCTAssertEqual($0 as? Err41, .nonexistent) }
        c.modules.append("Math")
        try c.execute("SINH")
        XCTAssertEqual(c.x, 1.175201194)
        try c.execute("ASINH")
        XCTAssertEqual(c.x, 1)
    }

    func testExtendedFunctionsAreBuiltIntoTheCXOnly() throws {
        var cx = calc(.cx41)
        cx.alpha = "ABC"
        try cx.execute("ALENG")
        XCTAssertEqual(cx.x, 3)
        try cx.execute("ATOX")
        XCTAssertEqual(cx.x, 65)
        XCTAssertEqual(cx.alpha, "BC")
        var cv = calc(.cv41)
        XCTAssertThrowsError(try cv.execute("ALENG"))
    }

    func testModelsHaveRightMemory() {
        XCTAssertEqual(Model41.c41.totalRegisters, 64)
        XCTAssertEqual(Model41.cv41.totalRegisters, 319)
        XCTAssertEqual(Model41.cx41.totalRegisters, 319)
        XCTAssertEqual(calc(.cx41).modules, ["Extended Functions", "Time"])
    }

    func testStateSurvivesEncoding() throws {
        var c = calc()
        keys(&c, "5", "ENTER↑", "6", "STO", "03")
        c.program = [Instr41("LBL", .label("A")), Instr41("#", text: "1.5"), Instr41("RTN")]
        let back = try JSONDecoder().decode(Calculator41.self, from: try JSONEncoder().encode(c))
        XCTAssertEqual(back, c)
    }
}
