// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

/// One program line: a function, its operand if it takes one, and the text of a number or alpha line.
struct Instr41: Codable, Equatable {
    var name: String
    var arg: Operand?
    var text: String?

    init(_ name: String, _ arg: Operand? = nil, text: String? = nil) {
        self.name = name
        self.arg = arg
        self.text = text
    }

    /// How the line reads in PRGM mode.
    var listing: String {
        switch name {
        case "#": return text ?? ""
        case "\"": return "\"" + (text ?? "")
        default: break
        }
        guard let arg else { return name }
        if case .reg(let n) = arg {
            switch ArgKind.of(name) {
            case .digit: return "\(name) \(n)"
            case .size, .lines: return "\(name) " + String(format: "%03d", n)
            default: break
            }
        }
        return name + " " + arg.text
    }

    /// Program memory the line takes, in bytes.
    var bytes: Int {
        switch name {
        case "#", "\"": return (text?.count ?? 0) + 1
        default: break
        }
        if case .label(let l)? = arg { return l.count == 1 || l.allSatisfy(\.isNumber) ? 2 : l.count + 3 }
        return arg == nil ? 1 : 2
    }
}

/// A function waiting for its operand: digits, IND, ST, or a label name.
struct Prompt41: Codable, Equatable {
    var name: String
    var kind: ArgKind
    var digits = ""
    /// 0 plain, 1 IND, 2 ST, 3 IND ST: each ‧ key press steps through them.
    var mode = 0
    /// Typing a label name (after the ALPHA key).
    var naming: String?
    /// GTO ‧ nnn: a line number.
    var lineMode = false

    var text: String {
        if let naming { return name + " \"" + naming + "_" }
        let pad = String(repeating: "_", count: max(kind.digitCount - digits.count, 0))
        if lineMode { return name + " ." + digits + String(repeating: "_", count: 3 - digits.count) }
        switch mode {
        case 1: return name + " IND " + digits + pad
        case 2: return name + " ST _"
        case 3: return name + " IND ST _"
        default: return name + " " + digits + pad
        }
    }
}

// MARK: - Program memory and running

extension Calculator41 {
    /// The program lines belonging to the program that line `index` is in: from after the
    /// previous END up to and including the next one.
    func segment(around index: Int) -> Range<Int> {
        var start = 0
        var i = min(index, program.count) - 1
        while i >= 0 {
            if program[i].name == "END" { start = i + 1; break }
            i -= 1
        }
        var end = program.count
        i = max(start, min(index, program.count - 1))
        while i < program.count {
            if program[i].name == "END" { end = i + 1; break }
            i += 1
        }
        return start..<max(end, start)
    }

    /// Local labels (numbers and single letters) are found in the current program; names anywhere.
    func findLabel(_ label: String) -> Int? {
        let local = label.count == 1 || label.allSatisfy(\.isNumber)
        let range = local ? segment(around: max(pc - 1, 0)) : 0..<program.count
        return range.first { program[$0].name == "LBL" && program[$0].arg == .label(label) }
    }

    func labelName(for arg: Operand?) throws -> String {
        switch arg {
        case .label(let l)?: return l
        case .ind?, .indSt?:
            let r = try readRef(try resolve(arg))
            if let s = r.s { return s }
            return String(format: "%02d", Int(abs(r.n)))
        default: throw Err41.nonexistent
        }
    }

    mutating func insert(_ line: Instr41) {
        program.insert(line, at: min(pc, program.count))
        pc += 1
        if programRegisters > model.totalRegisters - regs.count {
            pc -= 1
            program.remove(at: pc)
            message = Err41.noRoom.text
        }
    }

    /// Runs one program line. The caller has decided whether the program is running.
    mutating func executeNext() {
        guard pc < program.count else {
            // Past the last line: acts like END.
            endRun()
            return
        }
        let line = program[pc]
        pc += 1
        do {
            try perform(line)
            if testResult == false { pc = min(pc + 1, program.count) }
        } catch let error as Err41 {
            if flags[25] {
                flags[25] = false
            } else {
                running = false
                message = error.text
            }
        } catch {
            running = false
        }
    }

    /// Stops, or returns to the caller of a subroutine.
    mutating func endRun() {
        if let back = returns.popLast() {
            pc = back
        } else {
            running = false
            pc = 0
        }
    }

    /// Runs one instruction with the flow functions that need program memory.
    mutating func perform(_ line: Instr41) throws {
        switch line.name {
        case "#":
            push(Self.r10(Self.parse(line.text ?? "0")))
        case "\"":
            alpha = String((line.text ?? "").prefix(24))
        case "GTO":
            guard let i = findLabel(try labelName(for: line.arg)) else { throw Err41.nonexistent }
            pc = i + 1
        case "XEQ":
            guard let i = findLabel(try labelName(for: line.arg)) else { throw Err41.nonexistent }
            if returns.count < 6 { returns.append(pc) } else { returns.removeFirst(); returns.append(pc) }
            pc = i + 1
        case "RTN", "END": endRun()
        case "STOP": running = false
        case "DEL":
            guard case .reg(let n)? = line.arg else { throw Err41.nonexistent }
            program.removeSubrange(min(pc, program.count)..<min(pc + n, program.count))
        case "CLP":
            guard case .label(let l)? = line.arg, let i = findLabel(l) else { throw Err41.nonexistent }
            let seg = segment(around: i)
            program.removeSubrange(seg)
            pc = min(seg.lowerBound, program.count)
        default:
            try execute(line.name, line.arg)
        }
    }

    /// Starts or stops the program (R/S).
    mutating func runStop() {
        if running {
            running = false
            return
        }
        guard !program.isEmpty else { return }
        if pc >= program.count { pc = 0 }
        running = true
    }

    /// Steps a running program by one line.
    mutating func step() {
        if running { executeNext() }
    }

    /// Runs to the end, up to a line limit: for tests and bulk runs.
    mutating func runToEnd(limit: Int = 100_000) {
        var n = 0
        while running, n < limit {
            executeNext()
            n += 1
            if pausing { pausing = false }
        }
    }
}
