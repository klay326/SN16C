// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

/// Programming for the 10C, 11C and 15C: one line per keystroke (a shift and its key share
/// a line), GTO and GSB by line number, RTN, and TEST n. Line numbering follows the 12C
/// engine: GTO nn leaves the pointer at line nn and the next line run is nn + 1.
extension CalculatorSci {
    private static let rs = "2-0", sst = "1-0", gto = "1-1", gsb = "2-1", swapKey = "2-3", rollDownKey = "2-2"

    private static func digit(_ id: String) -> Int? {
        if case .digit(let d)? = LayoutSci.keys.first(where: { $0.id == id })?.plain { return d }
        return nil
    }

    private static func isDot(_ id: String) -> Bool { LayoutSci.keys.first { $0.id == id }?.plain == .dot }

    /// Presses a key by id: any key stops a running program, otherwise the key is recorded
    /// (program mode) or performed.
    @discardableResult
    mutating func pressKey(id: String) -> Bool {
        if running {
            running = false
            pausing = false
            return true
        }
        return dispatchKey(id)
    }

    private mutating func dispatchKey(_ id: String) -> Bool {
        guard let spec = LayoutSci.keys.first(where: { $0.id == id }) else { return false }
        if spec.plain == .on { return perform(.on) }
        guard isOn else { return true }
        if error != nil || pending != nil { return perform(spec.plain) }
        if gotoDigits != nil { return keyLineNumber(id) }
        if testDigits != nil { return keyTest(id) }

        let p = prefix
        let isShift = spec.plain == .shiftF || spec.plain == .shiftG
        if programMode {
            if isShift { return perform(spec.plain) }
            prefix = .none
            switch (p, id) {
            case (.f, Self.rs): programMode = false; return true
            case (.f, Self.rollDownKey): program = []; pc = 0; return true
            case (.none, Self.sst): pc = min(pc + 1, program.count); return true
            case (.g, Self.sst): pc = max(pc - 1, 0); return true
            default:
                guard program.count < 99 else { fail(4); return false }
                program.insert(SciStep(prefix: p, id: id), at: pc)
                pc += 1
                return true
            }
        }
        switch (p, id) {
        case (.f, Self.rs):
            prefix = .none
            endEntryForProgram()
            programMode = true
            return true
        case (.none, Self.rs):
            endEntryForProgram()
            guard !program.isEmpty else { return false }
            running = true
            return true
        case (.none, Self.sst):
            endEntryForProgram()
            executeNext()
            return error == nil
        case (.g, Self.sst):
            prefix = .none
            pc = max(pc - 1, 0)
            return true
        case (.none, Self.gto), (.none, Self.gsb):
            gotoDigits = ""
            gotoIsCall = id == Self.gsb
            return true
        case (.g, Self.gsb):  // RTN in run mode: back to line 0
            prefix = .none
            pc = 0
            returns = []
            return true
        case (.g, Self.swapKey):
            prefix = .none
            testDigits = ""
            return true
        default:
            break
        }
        var action = spec.plain
        if !isShift {
            switch p {
            case .f: action = spec.f?.action ?? .none
            case .g: action = spec.g?.action ?? .none
            case .none: break
            }
            prefix = .none
        }
        return perform(action)
    }

    private mutating func endEntryForProgram() {
        if let e = entry {
            x = e.value
            entry = nil
        }
    }

    private mutating func keyLineNumber(_ id: String) -> Bool {
        if let d = Self.digit(id) {
            gotoDigits = (gotoDigits ?? "") + String(d)
            if let text = gotoDigits, text.count == 2 {
                gotoDigits = nil
                let n = Int(text) ?? 0
                guard n <= program.count else { fail(4); return false }
                if gotoIsCall { returns.append(pc) }
                pc = n
            }
            return true
        }
        if Self.isDot(id), gotoDigits == "" { return true }
        gotoDigits = nil
        return false
    }

    private mutating func keyTest(_ id: String) -> Bool {
        if Self.isDot(id), testDigits == "" {
            testDigits = "."
            return true
        }
        guard let d = Self.digit(id) else { testDigits = nil; return false }
        let code = testDigits == "." ? 10 + d : d
        testDigits = nil
        guard code <= 11 else { return false }
        endEntryForProgram()
        return true  // in run mode the test has no visible effect
    }

    private func condition(_ code: Int) -> Bool {
        switch code {
        case 0: x != 0
        case 1: x > 0
        case 2: x < 0
        case 3: x >= 0
        case 4: x <= 0
        case 5: x == 0
        case 6: x != y
        case 7: x > y
        case 8: x < y
        case 9: x >= y
        case 10: x <= y
        default: x == y
        }
    }

    /// Skips the next line, with any lines holding its operands (register number, line number, digits).
    private mutating func skipLine() {
        guard pc < program.count else { return }
        let line = program[pc]
        pc += 1
        let plain = LayoutSci.keys.first { $0.id == line.id }?.plain
        switch (line.prefix, plain) {
        case (.none, .sto?), (.none, .rcl?):
            var j = pc
            if j < program.count, [SciAction.add, .sub, .mul, .div].contains(LayoutSci.keys.first { $0.id == program[j].id }?.plain) { j += 1 }
            if j < program.count, Self.isDot(program[j].id) { j += 1 }
            pc = min(j + 1, program.count)
        case (.none, _) where line.id == Self.gto || line.id == Self.gsb:
            pc = min(pc + 2, program.count)
        case (.f, .digit(let d)?) where d >= 7:  // FIX, SCI, ENG take a digit
            pc = min(pc + 1, program.count)
        default:
            break
        }
    }

    /// Runs one line of the program (called repeatedly while \`running\`).
    mutating func step() {
        guard running else { return }
        executeNext()
    }

    private mutating func executeNext() {
        guard pc < program.count else {
            running = false
            pc = 0
            return
        }
        let line = program[pc]
        pc += 1
        switch (line.prefix, line.id) {
        case (.none, Self.rs):
            running = false
        case (.none, Self.gto), (.none, Self.gsb):
            guard pc + 1 < program.count, let a = Self.digit(program[pc].id), let b = Self.digit(program[pc + 1].id),
                  a * 10 + b <= program.count
            else { running = false; fail(4); return }
            if line.id == Self.gsb { returns.append(pc + 2) }
            pc = a * 10 + b
        case (.g, Self.gsb):  // RTN
            if let back = returns.popLast() { pc = back } else { running = false; pc = 0 }
        case (.g, Self.swapKey):  // TEST: skip the next line if false
            guard pc < program.count else { running = false; return }
            var code: Int
            var used = 1
            if Self.isDot(program[pc].id) {
                guard pc + 1 < program.count, let d = Self.digit(program[pc + 1].id) else { running = false; fail(4); return }
                code = 10 + d
                used = 2
            } else if let d = Self.digit(program[pc].id) {
                code = d
            } else {
                running = false
                fail(4)
                return
            }
            pc += used
            endEntryForProgram()
            if code > 11 || !condition(code) { skipLine() }
        case (_, Self.sst), (.f, Self.rs), (.g, Self.sst):
            break
        default:
            prefix = line.prefix
            if !dispatchKey(line.id) { running = false }
            if error != nil { running = false }
        }
    }

    // MARK: Display

    func programLine(base: LCD) -> LCD {
        var lcd = base
        func put(_ text: String, at start: Int) {
            for (k, c) in text.enumerated() where start + k < lcd.cells.count { lcd.cells[start + k].char = c }
        }
        put(String(format: "%03d", pc), at: 1)
        lcd.cells[4].char = "-"
        guard pc > 0, pc <= program.count else { return lcd }
        let line = program[pc - 1]
        var codes: [String] = []
        if line.prefix == .f { codes.append("42") }
        if line.prefix == .g { codes.append("43") }
        codes.append(Self.keyCode(line.id))
        put(codes.joined(separator: " "), at: codes.count == 2 ? 6 : 9)
        return lcd
    }

    static func keyCode(_ id: String) -> String {
        if let d = digit(id) { return String(format: "%02d", d) }
        guard let spec = LayoutSci.keys.first(where: { $0.id == id }) else { return "--" }
        return "\(spec.row + 1)\(spec.col == 9 ? 0 : spec.col + 1)"
    }
}
