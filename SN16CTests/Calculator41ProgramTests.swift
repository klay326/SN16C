// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import XCTest
@testable import SN16C

/// Programming tests. Expected results are worked out by hand; none is checked against a real 41.
final class Calculator41ProgramTests: XCTestCase {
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
            for ch in n { c.pressKey(id: Layout41.id(forPlain: ch == "." ? "·" : String(ch))!) }
        }
    }

    private func keys(_ c: inout Calculator41, _ names: String...) { for n in names { press(&c, n) } }

    private func run(_ lines: [Instr41], from label: String? = nil) -> Calculator41 {
        var c = Calculator41(model: .cv41)
        c.program = lines
        if let label {
            c.returns = []
            c.pc = c.findLabel(label)! + 1
        }
        c.running = true
        c.runToEnd()
        return c
    }

    // MARK: Keystroke programming

    func testKeyedProgramComputesPowerOfTwo() {
        var c = Calculator41(model: .cv41)
        keys(&c, "prgm")
        keys(&c, "LBL", "alpha", "@P", "@O", "@W", "alpha")
        keys(&c, "1.010", "STO", "00", "1", "STO", "01")
        keys(&c, "LBL", "01", "2", "STO", "×", "01", "ISG", "00", "GTO", "01", "RCL", "01", "RTN")
        keys(&c, "prgm")
        XCTAssertEqual(c.program.count, 12)
        XCTAssertEqual(c.program[0], Instr41("LBL", .label("POW")))
        XCTAssertEqual(c.program[1], Instr41("#", text: "1.010"))
        XCTAssertEqual(c.program[7], Instr41("ST*", .reg(1)))
        keys(&c, "XEQ", "alpha", "@P", "@O", "@W", "alpha")
        XCTAssertTrue(c.running)
        c.runToEnd()
        XCTAssertFalse(c.running)
        XCTAssertEqual(c.x, 1024)
    }

    func testProgramListingInPrgmMode() {
        var c = Calculator41(model: .cv41)
        keys(&c, "prgm")
        XCTAssertTrue(c.displayText.hasPrefix("00 REG"))
        keys(&c, "7", "ENTER↑", "FIX", "2", "STO", "·", "12")
        XCTAssertEqual(c.displayText, "04 STO IND 12")
        keys(&c, "BST")
        XCTAssertEqual(c.displayText, "03 FIX 2")
        keys(&c, "BST")
        XCTAssertEqual(c.displayText, "02 ENTER↑")
        keys(&c, "SST")
        XCTAssertEqual(c.displayText, "03 FIX 2")
        keys(&c, "←")                                  // deletes the line shown
        XCTAssertEqual(c.program.count, 3)
        XCTAssertEqual(c.displayText, "02 ENTER↑")
    }

    func testNumberLineIsTypedUntilAnotherKey() {
        var c = Calculator41(model: .cv41)
        keys(&c, "prgm", "1", "2", "·", "5")
        XCTAssertEqual(c.displayText, "12.5_")
        XCTAssertTrue(c.program.isEmpty)
        keys(&c, "ENTER↑")
        XCTAssertEqual(c.program, [Instr41("#", text: "12.5"), Instr41("ENTER↑")])
    }

    func testAlphaTextLine() {
        var c = Calculator41(model: .cv41)
        keys(&c, "prgm", "alpha", "@H", "@I", "alpha")
        XCTAssertEqual(c.program, [Instr41("\"", text: "HI")])
        XCTAssertFalse(c.alphaMode)
        XCTAssertEqual(c.displayText, "01 \"HI")
    }

    func testGotoLineNumber() {
        var c = Calculator41(model: .cv41)
        c.program = [Instr41("#", text: "1"), Instr41("#", text: "2"), Instr41("#", text: "3"), Instr41("RTN")]
        keys(&c, "GTO", "·", "0", "0", "2")
        XCTAssertEqual(c.pc, 2)
        keys(&c, "GTO", "·", "·")
        XCTAssertEqual(c.pc, 4)
    }

    func testMissingLabelIsNonexistent() {
        var c = Calculator41(model: .cv41)
        keys(&c, "XEQ", "07")
        XCTAssertEqual(c.displayText, "NONEXISTENT")
        XCTAssertFalse(c.running)
    }

    // MARK: Execution

    func testSumOfOneToTenWithIsg() {
        let c = run(
            [
                Instr41("LBL", .label("A")),
                Instr41("#", text: "1.010"), Instr41("STO", .reg(0)),
                Instr41("#", text: "0"), Instr41("STO", .reg(1)),
                Instr41("LBL", .label("01")),
                Instr41("RCL", .reg(0)), Instr41("INT"), Instr41("ST+", .reg(1)),
                Instr41("ISG", .reg(0)), Instr41("GTO", .label("01")),
                Instr41("RCL", .reg(1)), Instr41("RTN"),
            ], from: "A")
        XCTAssertEqual(c.x, 55)
        XCTAssertFalse(c.running)
        XCTAssertEqual(c.pc, 0)
    }

    func testSubroutineReturns() {
        let c = run(
            [
                Instr41("LBL", .label("01")), Instr41("#", text: "3"), Instr41("XEQ", .label("02")),
                Instr41("#", text: "1"), Instr41("+"), Instr41("STOP"),
                Instr41("LBL", .label("02")), Instr41("X^2"), Instr41("RTN"),
            ], from: "01")
        XCTAssertEqual(c.x, 10)
        XCTAssertFalse(c.running)
        XCTAssertTrue(c.returns.isEmpty)
    }

    func testFalseTestSkipsNextLine() {
        let c = run(
            [
                Instr41("LBL", .label("A")), Instr41("#", text: "5"), Instr41("ENTER↑"), Instr41("#", text: "5"),
                Instr41("X≠Y?"), Instr41("#", text: "111"), Instr41("#", text: "222"), Instr41("STOP"),
            ], from: "A")
        XCTAssertEqual(c.x, 222)
        XCTAssertEqual(c.y, 5)
    }

    func testFlagTestInProgram() {
        let c = run(
            [
                Instr41("SF", .reg(5)), Instr41("FS?C", .reg(5)), Instr41("#", text: "1"),
                Instr41("FS?", .reg(5)), Instr41("#", text: "2"), Instr41("#", text: "3"), Instr41("STOP"),
            ])
        // FS?C is true (runs "1"), flag is now clear so FS? is false (skips "2"); "3" runs.
        XCTAssertEqual([c.x, c.y], [3, 1])
        XCTAssertFalse(c.flags[5])
    }

    func testErrorStopsProgramAndShowsMessage() {
        let c = run([Instr41("#", text: "1"), Instr41("#", text: "0"), Instr41("÷"), Instr41("#", text: "9")])
        XCTAssertFalse(c.running)
        XCTAssertEqual(c.displayText, "DATA ERROR")
        XCTAssertEqual(c.x, 0)
    }

    func testFlag25IgnoresTheError() {
        var c = Calculator41(model: .cv41)
        c.flags[25] = true
        c.program = [Instr41("#", text: "1"), Instr41("#", text: "0"), Instr41("÷"), Instr41("#", text: "7")]
        c.running = true
        c.runToEnd()
        XCTAssertEqual(c.x, 7)
        XCTAssertFalse(c.flags[25])
    }

    func testRunStopResumes() {
        var c = Calculator41(model: .cv41)
        c.program = [Instr41("#", text: "1"), Instr41("STOP"), Instr41("#", text: "2"), Instr41("RTN")]
        c.runStop()
        c.runToEnd()
        XCTAssertEqual(c.x, 1)
        XCTAssertEqual(c.pc, 2)
        c.runStop()
        c.runToEnd()
        XCTAssertEqual(c.x, 2)
        XCTAssertEqual(c.y, 1)
    }

    func testAnyKeyStopsARunningProgram() {
        var c = Calculator41(model: .cv41)
        c.program = [Instr41("LBL", .label("01")), Instr41("GTO", .label("01"))]
        c.running = true
        for _ in 0..<50 { c.step() }
        XCTAssertTrue(c.running)
        c.pressKey(id: Layout41.id(forPlain: "5")!)
        XCTAssertFalse(c.running)
        XCTAssertEqual(c.entry, nil)
    }

    func testAvewAndPromptShowAlpha() {
        let c = run([Instr41("\"", text: "ENTER N"), Instr41("PROMPT"), Instr41("#", text: "5")])
        XCTAssertEqual(c.displayText, "ENTER N")
        XCTAssertFalse(c.running)
        XCTAssertEqual(c.x, 0)
        var d = Calculator41(model: .cv41)
        d.program = [Instr41("\"", text: "HELLO"), Instr41("AVIEW")]
        d.running = true
        d.runToEnd()
        XCTAssertEqual(d.displayText, "HELLO")
    }

    func testPseRaisesPausing() {
        var c = Calculator41(model: .cv41)
        c.program = [Instr41("PSE"), Instr41("#", text: "4")]
        c.running = true
        c.executeNext()
        XCTAssertTrue(c.pausing)
    }

    // MARK: Labels and memory

    func testLocalLabelsStayInTheirProgram() {
        var c = Calculator41(model: .cv41)
        c.program = [
            Instr41("LBL", .label("01")), Instr41("RTN"), Instr41("END"),
            Instr41("LBL", .label("01")), Instr41("RTN"), Instr41("END"),
        ]
        c.pc = 1
        XCTAssertEqual(c.findLabel("01"), 0)
        c.pc = 5
        XCTAssertEqual(c.findLabel("01"), 3)
    }

    func testGlobalLabelsAreFoundAnywhere() {
        var c = Calculator41(model: .cv41)
        c.program = [
            Instr41("LBL", .label("ONE")), Instr41("END"),
            Instr41("LBL", .label("TWO")), Instr41("END"),
        ]
        c.pc = 1
        XCTAssertEqual(c.findLabel("TWO"), 2)
    }

    func testClpAndDel() throws {
        var c = Calculator41(model: .cv41)
        c.program = [
            Instr41("LBL", .label("AA")), Instr41("#", text: "1"), Instr41("END"),
            Instr41("LBL", .label("BB")), Instr41("#", text: "2"), Instr41("END"),
        ]
        try c.perform(Instr41("CLP", .label("AA")))
        XCTAssertEqual(c.program.count, 3)
        XCTAssertEqual(c.program[0], Instr41("LBL", .label("BB")))
        c.pc = 1
        try c.perform(Instr41("DEL", .reg(1)))
        XCTAssertEqual(c.program, [Instr41("LBL", .label("BB")), Instr41("END")])
    }

    func testProgramTakesRegisters() {
        var c = Calculator41(model: .c41)
        c.program = Array(repeating: Instr41("+"), count: 70)    // 70 bytes = 10 registers
        XCTAssertEqual(c.programRegisters, 10)
        XCTAssertThrowsError(try c.execute("SIZE", .reg(60))) { XCTAssertEqual($0 as? Err41, .noRoom) }
        XCTAssertNoThrow(try c.execute("SIZE", .reg(54)))
    }

    func testProgramMemoryFullRefusesInsert() {
        var c = Calculator41(model: .c41)
        c.regs = [Reg41](repeating: Reg41(), count: 63)         // one register left: seven bytes
        c.prgm = true
        for _ in 0..<7 { c.pressKey(id: Layout41.id(forPlain: "+")!) }
        XCTAssertEqual(c.program.count, 7)
        c.pressKey(id: Layout41.id(forPlain: "+")!)
        XCTAssertEqual(c.program.count, 7)
        XCTAssertEqual(c.message, "NO ROOM")
    }

    // MARK: USER mode

    func testUserModeKeysRunLocalLabels() {
        var c = Calculator41(model: .cv41)
        c.program = [Instr41("LBL", .label("A")), Instr41("#", text: "42"), Instr41("RTN")]
        keys(&c, "user")
        XCTAssertTrue(c.lcd.user)
        c.pressKey(id: "0-0")                       // key A
        XCTAssertTrue(c.running)
        c.runToEnd()
        XCTAssertEqual(c.x, 42)
        c.x = 4
        c.pressKey(id: "0-1")                       // no LBL B: the key's own function, 1/x
        XCTAssertEqual(c.x, 0.25)
    }

    func testShiftedUserKeyRunsLowercaseLabel() {
        var c = Calculator41(model: .cv41)
        c.program = [Instr41("LBL", .label("a")), Instr41("#", text: "8"), Instr41("RTN")]
        keys(&c, "user")
        c.pressKey(id: Layout41.id(forPlain: "SHIFT")!)
        c.pressKey(id: "0-0")
        c.runToEnd()
        XCTAssertEqual(c.x, 8)
    }
}
