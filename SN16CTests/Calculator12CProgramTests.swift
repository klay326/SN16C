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

struct Calculator12CProgramTests {
    /// Presses keys; words are key names, numbers are digit keys.
    private func keys(_ script: String, on c: inout Calculator12C) {
        let names: [String: Key12] = [
            "f": .shiftF, "g": .shiftG, "RS": .rs, "SST": .sst, "R": .rollDown, "ENTER": .enter,
            "STO": .sto, "RCL": .rcl, "+": .add, "*": .multiply, "-": .subtract, "swap": .swap,
            "CLX": .clx, "/": .divide, "n": .n, "i": .i, "PV": .pv, "PMT": .pmt, "FV": .fv,
        ]
        for w in script.split(separator: " ") {
            if let k = names[String(w)] { c.press(k) } else {
                for ch in w { c.press(ch == "." ? .dot : .digit(Int(String(ch))!)) }
            }
        }
    }

    private func runToEnd(_ c: inout Calculator12C) {
        var guardCount = 0
        while c.running, guardCount < 100_000 { c.step(); guardCount += 1 }
    }

    @Test func recordsLinesInProgramMode() {
        var c = Calculator12C()
        keys("f RS 2 * f RS", on: &c)  // P/R, two lines, P/R
        #expect(c.program == [Step12(prefix: .none, key: .d2), Step12(prefix: .none, key: .multiply)])
        #expect(!c.programMode)
        #expect(c.x == 0)  // nothing was executed while recording
    }

    @Test func runsASimpleProgram() {
        var c = Calculator12C()
        keys("f RS 2 * f RS g R 0 0 5 RS", on: &c)  // double X; GTO 00; 5; R/S
        runToEnd(&c)
        #expect(c.x == 10)
        #expect(c.pc == 0)
        #expect(!c.running)
    }

    @Test func loopSumsOneToTen() {
        var c = Calculator12C()
        // 0 STO 0; 1 STO 1; loop: RCL 1 STO+ 0; RCL 1 1 + STO 1; 10 ENTER RCL 1; x≤y; GTO 06; RCL 0
        keys("f RS 0 STO 0 1 STO 1 RCL 1 STO + 0 RCL 1 1 + STO 1 1 0 ENTER RCL 1 g swap g R 0 6 RCL 0 f RS", on: &c)
        #expect(c.program.count == 28)
        keys("g R 0 0 RS", on: &c)  // GTO 00, run
        runToEnd(&c)
        #expect(!c.running && c.error == nil)
        #expect(c.x == 55)
    }

    @Test func anyKeyStopsARunningProgram() {
        var c = Calculator12C()
        keys("f RS g R 0 0 f RS", on: &c)  // a program that is just GTO 00: loops forever
        keys("RS", on: &c)
        #expect(c.running)
        for _ in 0..<50 { c.step() }
        c.press(.d1)
        #expect(!c.running)
    }

    @Test func singleStepAndBackStep() {
        var c = Calculator12C()
        keys("f RS 3 ENTER 4 * f RS g R 0 0", on: &c)
        keys("SST", on: &c)  // runs line 1: 3
        #expect(c.pc == 1)
        keys("SST SST SST", on: &c)  // ENTER, 4, ×
        #expect(c.x == 12)
        keys("g SST", on: &c)
        #expect(c.pc == 3)
    }

    @Test func programModeShowsLineAndCode() {
        var c = Calculator12C()
        keys("f RS 7", on: &c)
        #expect(c.lcd.prgm)
        #expect(c.displayText.hasPrefix("001-"))
        keys("f PV", on: &c)  // f NPV: two codes on the line
        #expect(c.displayText.contains("42"))
    }

    @Test func tvmProgram() {
        var c = Calculator12C()
        // PMT for 360 n, i/12 from X: program is "12 / i 360 n 100000 PV PMT"-like using stored values.
        keys("f RS 3 6 0 n 0 . 7 5 i 1 0 0 0 0 0 PV PMT f RS g R 0 0", on: &c)
        keys("RS", on: &c)
        runToEnd(&c)
        #expect(abs(c.x - (-100_000 * 0.0075 / (1 - pow(1.0075, -360)))) < 1e-4)
    }

    @Test func programErrorsStop() {
        var c = Calculator12C()
        keys("f RS 1 ENTER 0 / 9 f RS g R 0 0", on: &c)
        keys("RS", on: &c)
        runToEnd(&c)
        #expect(c.error == 0)
        #expect(!c.running)
    }

    @Test func programPersists() throws {
        var c = Calculator12C()
        keys("f RS 2 * f RS", on: &c)
        let data = try JSONEncoder().encode(c)
        #expect(try JSONDecoder().decode(Calculator12C.self, from: data) == c)
    }
}
