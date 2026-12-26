// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

/// One case per key on the HP-12C keyboard, named by its primary function.
enum Key12: String, Codable, CaseIterable {
    case n, i, pv, pmt, fv, chs, d7, d8, d9, divide
    case yx, recip, pctT, deltaPct, pct, eex, d4, d5, d6, multiply
    case rs, sst, rollDown, swap, clx, enter, d1, d2, d3, subtract
    case on, shiftF, shiftG, sto, rcl, d0, dot, sigma, add

    var digit: Int? {
        switch self {
        case .d0: 0
        case .d1: 1
        case .d2: 2
        case .d3: 3
        case .d4: 4
        case .d5: 5
        case .d6: 6
        case .d7: 7
        case .d8: 8
        case .d9: 9
        default: nil
        }
    }

    static func digit(_ d: Int) -> Key12 {
        [.d0, .d1, .d2, .d3, .d4, .d5, .d6, .d7, .d8, .d9][d]
    }
}

/// One program line: a key with the shift that was active when it was recorded.
struct Step12: Codable, Equatable {
    var prefix: Calculator12C.Prefix
    var key: Key12
}

/// HP-12C engine: four-level RPN stack with LSTx, twenty storage registers, the
/// financial registers, statistics, cash flows and FIX display.
///
/// Written from the HP-12C Owner's Handbook's descriptions; no HP code is used.
/// Programming (up to 99 lines), dates, bonds and INT are not implemented.
struct Calculator12C: Codable, Equatable {
    enum Prefix: String, Codable { case none, f, g }

    struct Flow: Codable, Equatable {
        var amount: Double
        var count: Int
    }

    /// STO or RCL waiting for its register number, with an optional arithmetic modifier.
    struct Memory: Codable, Equatable {
        var store: Bool
        var op: String?
        var dot = false
    }

    /// A number being keyed in.
    struct Entry: Codable, Equatable {
        var mantissa = ""
        var negative = false
        /// Exponent digits once EEX is pressed ("" means EEX with none keyed yet).
        var exponent: String?
        var exponentNegative = false

        var digitCount: Int { mantissa.filter { $0 != "." }.count }

        var value: Double {
            var m = mantissa.isEmpty ? "0" : mantissa
            if m.hasSuffix(".") { m.removeLast() }
            let e = exponent.map { $0.isEmpty ? "0" : $0 } ?? "0"
            let text = (negative ? "-" : "") + m + "e" + (exponentNegative ? "-" : "") + e
            return Num12.round10(Double(text) ?? 0)
        }
    }

    // Stack and registers
    var x = 0.0, y = 0.0, z = 0.0, t = 0.0, lastX = 0.0
    var registers = [Double](repeating: 0, count: 20)

    // Financial registers
    var n = 0.0, i = 0.0, pv = 0.0, pmt = 0.0, fv = 0.0
    var begin = false
    var cashFlow0 = 0.0
    var flows: [Flow] = []
    /// Payments already amortized in the current schedule (needed for BEGIN mode).
    var amortized = 0
    /// Optional so that states saved by earlier versions still load.
    var finStored: Bool?
    var compoundOdd: Bool?

    // Keyboard state
    var fix = 2
    var prefix: Prefix = .none
    var memory: Memory?
    var entry: Entry?
    var liftEnabled = true
    var error: Int?
    var isOn = true
    /// True in D.MY mode (dates keyed day first).
    var dayFirst = false
    /// Weekday (1 = Monday) shown beside a date result, until the next key.
    var dateWeekday: Int?

    // Programming: one line per keystroke (a shift and its key share a line).
    var program: [Step12] = []
    /// The current line: lines at or before it have run; the next to run is line `pc + 1`.
    var pc = 0
    var programMode = false
    var running = false
    /// Set by a running PSE; the model shows X for a moment, then resumes.
    var pausing = false
    /// Digits of a GTO line number being keyed in run mode.
    var gotoDigits: String?

    /// X as the display shows it, including a number still being keyed in.
    var liveX: Double { entry?.value ?? x }

    // MARK: - Keys

    /// Presses a key. Returns false if nothing happened (a key the machine lacks or can't use here).
    @discardableResult
    mutating func press(_ key: Key12) -> Bool {
        // Any key stops a running program and does nothing else.
        if running {
            running = false
            pausing = false
            return true
        }
        return dispatch(key)
    }

    private mutating func dispatch(_ key: Key12) -> Bool {
        if key == .on {
            isOn.toggle()
            prefix = .none
            memory = nil
            return true
        }
        guard isOn else { return true }
        dateWeekday = nil
        if error != nil {
            // Any key clears the error display and is otherwise ignored.
            error = nil
            prefix = .none
            memory = nil
            return true
        }
        if gotoDigits != nil { return pressGoto(key) }
        if memory == nil, let handled = programKey(key) { return handled }
        if let memory { return pressMemory(memory, key) }
        switch key {
        case .shiftF: prefix = .f; return true
        case .shiftG: prefix = .g; return true
        default: break
        }
        let p = prefix
        prefix = .none
        // Whether a value was just stored in a financial register.
        let stored = finStored == true
        finStored = false
        switch p {
        case .none: return unshifted(key, stored: stored)
        case .f: return shiftedF(key)
        case .g: return shiftedG(key)
        }
    }

    private mutating func fail(_ code: Int) {
        error = code
        entry = nil
        finStored = false
    }

    // MARK: Stack helpers

    private mutating func endEntry() {
        guard let e = entry else { return }
        x = e.value
        entry = nil
    }

    /// Lifts the stack if lift is enabled, ready for a new value in X.
    private mutating func pushForNewValue() {
        if liftEnabled {
            t = z
            z = y
            y = x
        }
    }

    private mutating func setX(_ value: Double) -> Bool {
        guard !Num12.overflows(value) else { fail(0); return false }
        x = Num12.round10(value)
        liftEnabled = true
        return true
    }

    private mutating func unary(_ f: (Double) -> Double?) -> Bool {
        endEntry()
        guard let r = f(x) else { fail(0); return false }
        let old = x
        guard setX(r) else { return false }
        lastX = old
        return true
    }

    private mutating func binary(_ f: (Double, Double) -> Double?) -> Bool {
        endEntry()
        guard let r = f(y, x), !Num12.overflows(r) else { fail(0); return false }
        lastX = x
        x = Num12.round10(r)
        y = z
        z = t
        liftEnabled = true
        return true
    }

    // MARK: Unshifted

    private mutating func unshifted(_ key: Key12, stored: Bool) -> Bool {
        if let d = key.digit { keyDigit(d); return true }
        switch key {
        case .dot:
            keyPoint()
        case .eex:
            keyEEX()
        case .chs:
            if var e = entry {
                if e.exponent != nil { e.exponentNegative.toggle() } else { e.negative.toggle() }
                entry = e
            } else {
                x = -x
            }
        case .enter:
            endEntry()
            t = z; z = y; y = x
            liftEnabled = false
        case .clx:
            x = 0
            entry = nil
            liftEnabled = false
        case .swap:
            endEntry()
            swap(&x, &y)
            liftEnabled = true
        case .rollDown:
            endEntry()
            let bottom = x
            x = y; y = z; z = t; t = bottom
            liftEnabled = true
        case .add: return binary { $0 + $1 }
        case .subtract: return binary { $0 - $1 }
        case .multiply: return binary { $0 * $1 }
        case .divide: return binary { $1 == 0 ? nil : $0 / $1 }
        case .yx: return binary(Self.power)
        case .recip: return unary { $0 == 0 ? nil : 1 / $0 }
        case .pct:
            endEntry()
            let old = x
            guard setX(y * x / 100) else { return false }
            lastX = old
        case .pctT:
            endEntry()
            guard y != 0 else { fail(0); return false }
            let old = x
            guard setX(x / y * 100) else { return false }
            lastX = old
        case .deltaPct:
            endEntry()
            guard y != 0 else { fail(0); return false }
            let old = x
            guard setX((x - y) / y * 100) else { return false }
            lastX = old
        case .sto:
            endEntry()
            memory = Memory(store: true)
        case .rcl:
            endEntry()
            memory = Memory(store: false)
        case .n, .i, .pv, .pmt, .fv:
            return financial(key, stored: stored)
        case .sigma:
            return sigmaPlus(sign: 1)
        default:
            return false  // R/S and SST need programming, which isn't implemented
        }
        return true
    }

    private static func power(_ base: Double, _ exponent: Double) -> Double? {
        if base == 0 { return exponent > 0 ? 0 : nil }
        if base < 0, exponent != exponent.rounded() { return nil }
        let r = pow(base, exponent)
        return r.isFinite ? r : nil
    }

    // MARK: Number entry

    private mutating func beginEntry(_ e: Entry) {
        pushForNewValue()
        liftEnabled = true
        entry = e
    }

    private mutating func keyDigit(_ d: Int) {
        let c = Character(String(d))
        if var e = entry {
            if e.exponent != nil {
                let digits = (e.exponent ?? "") + String(c)
                e.exponent = String(digits.suffix(2))
            } else if e.digitCount < 10 {
                if e.mantissa == "0" { e.mantissa = String(c) } else { e.mantissa.append(c) }
            }
            entry = e
        } else {
            beginEntry(Entry(mantissa: String(c)))
        }
    }

    private mutating func keyPoint() {
        if var e = entry {
            if e.exponent == nil, !e.mantissa.contains(".") {
                e.mantissa.append(".")
                entry = e
            }
        } else {
            beginEntry(Entry(mantissa: "0."))
        }
    }

    private mutating func keyEEX() {
        if var e = entry {
            if e.exponent == nil { e.exponent = ""; entry = e }
        } else {
            beginEntry(Entry(mantissa: "1", exponent: ""))
        }
    }

    // MARK: Storage

    private mutating func pressMemory(_ m: Memory, _ key: Key12) -> Bool {
        var m = m
        if let d = key.digit {
            memory = nil
            let index = d + (m.dot ? 10 : 0)
            return m.store ? store(at: index, op: m.op) : recall(index)
        }
        switch key {
        case .dot where !m.dot:
            m.dot = true
            memory = m
        case .n, .i, .pv, .pmt, .fv where !m.store && m.op == nil && !m.dot:
            memory = nil
            pushForNewValue()
            x = [Key12.n: n, .i: i, .pv: pv, .pmt: pmt, .fv: fv][key]!
            liftEnabled = true
        case .add, .subtract, .multiply, .divide:
            guard m.store, m.op == nil, !m.dot else { memory = nil; return false }
            m.op = [Key12.add: "+", .subtract: "-", .multiply: "*", .divide: "/"][key]
            memory = m
        case .eex:
            guard m.store, m.op == nil, !m.dot else { memory = nil; return false }
            memory = nil
            compoundOdd = !(compoundOdd == true)
            return true
        default:
            memory = nil
            return false
        }
        return true
    }

    private mutating func store(at index: Int, op: String?) -> Bool {
        guard let op else {
            registers[index] = x
            return true
        }
        let r = registers[index]
        let value: Double
        switch op {
        case "+": value = r + x
        case "-": value = r - x
        case "*": value = r * x
        default:
            guard x != 0 else { fail(0); return false }
            value = r / x
        }
        guard !Num12.overflows(value) else { fail(0); return false }
        registers[index] = Num12.round10(value)
        return true
    }

    private mutating func recall(_ index: Int) -> Bool {
        pushForNewValue()
        x = registers[index]
        liftEnabled = true
        return true
    }

    // MARK: Financial

    private mutating func setRegister(_ key: Key12, _ value: Double) {
        switch key {
        case .n: n = value
        case .i: i = value
        case .pv: pv = value
        case .pmt: pmt = value
        default: fv = value
        }
    }

    /// A financial key computes its register if a value was just stored, and otherwise stores X.
    private mutating func financial(_ key: Key12, stored: Bool) -> Bool {
        if entry != nil || !stored {
            endEntry()
            setRegister(key, x)
            liftEnabled = true
            amortized = 0
            finStored = true
            return true
        }
        let target: Finance12C.Target = [Key12.n: .n, .i: .i, .pv: .pv, .pmt: .pmt, .fv: .fv][key]!
        guard var result = Finance12C.solve(
            target, n: n, i: i, pv: pv, pmt: pmt, fv: fv, begin: begin,
            compoundOdd: compoundOdd == true)
        else { fail(5); return false }
        result = Num12.round10(result)
        if target == .n {
            // Periods are rounded up to a whole number, or down if the fraction is under 0.005.
            result = result - result.rounded(.down) < 0.005 ? result.rounded(.down) : result.rounded(.up)
        }
        guard setX(result) else { return false }
        setRegister(key, x)
        finStored = true
        return true
    }

    // MARK: Statistics (registers R1–R6)

    private mutating func sigmaPlus(sign: Double) -> Bool {
        endEntry()
        let add = [1, x, x * x, y, y * y, x * y]
        for k in 0..<6 { registers[k + 1] = Num12.round10(registers[k + 1] + sign * add[k]) }
        lastX = x
        x = registers[1]
        liftEnabled = false
        return true
    }

    private var statN: Double { registers[1] }

    /// Puts a pair of results in X and Y, lifting the stack twice.
    private mutating func setPair(x newX: Double, y newY: Double) {
        lastX = x
        t = y
        z = x
        y = Num12.round10(newY)
        x = Num12.round10(newX)
        liftEnabled = true
    }

    private mutating func mean() -> Bool {
        guard statN > 0 else { fail(2); return false }
        setPair(x: registers[2] / statN, y: registers[4] / statN)
        return true
    }

    private mutating func standardDeviation() -> Bool {
        let c = statN
        guard c >= 2 else { fail(2); return false }
        let sx = ((c * registers[3] - registers[2] * registers[2]) / (c * (c - 1))).squareRoot()
        let sy = ((c * registers[5] - registers[4] * registers[4]) / (c * (c - 1))).squareRoot()
        guard sx.isFinite, sy.isFinite else { fail(2); return false }
        setPair(x: sx, y: sy)
        return true
    }

    private mutating func linearEstimate(ofX: Bool = false) -> Bool {
        endEntry()
        let c = statN
        let sxx = c * registers[3] - registers[2] * registers[2]
        let syy = c * registers[5] - registers[4] * registers[4]
        let sxy = c * registers[6] - registers[2] * registers[4]
        guard c >= 2, sxx != 0, !(ofX && sxy == 0) else { fail(2); return false }
        let slope = sxy / sxx
        let intercept = (registers[4] - slope * registers[2]) / c
        let r = syy == 0 ? 0 : sxy / (sxx * syy).squareRoot()
        setPair(x: ofX ? (x - intercept) / slope : intercept + slope * x, y: r)
        return true
    }

    private mutating func weightedMean() -> Bool {
        guard registers[2] != 0 else { fail(2); return false }
        let old = x
        guard setX(registers[6] / registers[2]) else { return false }
        lastX = old
        return true
    }

    // MARK: Shifted keys

    private var flowPairs: [(amount: Double, count: Int)] { flows.map { ($0.amount, $0.count) } }

    private mutating func shiftedF(_ key: Key12) -> Bool {
        endEntry()
        if let d = key.digit { fix = d; return true }
        switch key {
        case .n: return amortize()
        case .pv:
            guard setX(Finance12C.npv(cf0: cashFlow0, flows: flowPairs, i: i)) else { return false }
            pv = x
        case .pmt:
            guard setX(Num12.roundToDecimals(x, fix)) else { return false }
        case .fv:
            guard let r = Finance12C.irr(cf0: cashFlow0, flows: flowPairs) else { fail(7); return false }
            guard setX(r) else { return false }
            i = x
        case .i: return simpleInterest()
        case .yx: return bond(price: true)
        case .recip: return bond(price: false)
        case .pctT: return depreciate(0)
        case .deltaPct: return depreciate(1)
        case .pct: return depreciate(2)
        case .sst:  // CLEAR Σ
            for k in 1...6 { registers[k] = 0 }
            x = 0; y = 0; z = 0; t = 0
            liftEnabled = false
        case .rollDown:  // CLEAR PRGM: there is no program memory yet
            break
        case .swap:  // CLEAR FIN
            n = 0; i = 0; pv = 0; pmt = 0; fv = 0
            amortized = 0
        case .clx:  // CLEAR REG
            registers = [Double](repeating: 0, count: 20)
            n = 0; i = 0; pv = 0; pmt = 0; fv = 0
            cashFlow0 = 0
            flows = []
            amortized = 0
            x = 0; y = 0; z = 0; t = 0; lastX = 0
            liftEnabled = false
        case .enter:  // PREFIX
            break
        default:
            return false
        }
        return true
    }

    private mutating func shiftedG(_ key: Key12) -> Bool {
        endEntry()
        switch key {
        case .n:  // 12×
            n = Num12.round10(x * 12)
            guard setX(n) else { return false }
            finStored = true
        case .i:  // 12÷
            i = Num12.round10(x / 12)
            guard setX(i) else { return false }
            finStored = true
        case .pv:  // CF0
            cashFlow0 = x
            flows = []
            n = 0
            liftEnabled = true
        case .pmt:  // CFj
            flows.append(Flow(amount: x, count: 1))
            n = Double(flows.count)
            liftEnabled = true
        case .fv:  // Nj
            guard !flows.isEmpty, x >= 1, x == x.rounded(), x < 1000 else { fail(7); return false }
            flows[flows.count - 1].count = Int(x)
            liftEnabled = true
        case .chs: return addDays()
        case .eex: return daysBetween()
        case .d4: dayFirst = true
        case .d5: dayFirst = false
        case .d7: begin = true
        case .d8: begin = false
        case .yx: return unary { $0 < 0 ? nil : $0.squareRoot() }
        case .recip: return unary { let r = exp($0); return r.isFinite ? r : nil }
        case .pctT: return unary { $0 > 0 ? log($0) : nil }
        case .deltaPct: return unary { $0 - $0.rounded(.towardZero) }
        case .pct: return unary { $0.rounded(.towardZero) }
        case .d3:  // n!
            return unary { v in
                guard v >= 0, v == v.rounded(), v <= 69 else { return nil }
                return v < 2 ? 1 : (2...Int(v)).reduce(1.0) { $0 * Double($1) }
            }
        case .d0: return mean()
        case .dot: return standardDeviation()
        case .d1: return linearEstimate(ofX: true)
        case .d2: return linearEstimate()
        case .d6: return weightedMean()
        case .sigma: return sigmaPlus(sign: -1)
        case .enter:  // LSTx
            pushForNewValue()
            x = lastX
            liftEnabled = true
        default:
            return false
        }
        return true
    }

    // MARK: Amortization and depreciation

    /// f AMORT: amortizes x payments from the current balance. X gets the interest and Y
    /// the principal (both with the payment's sign), Z the number of payments; PV is
    /// reduced to the new balance.
    private mutating func amortize() -> Bool {
        guard x >= 0, x == x.rounded(), x < 10_000 else { fail(5); return false }
        let count = Int(x)
        let r = i / 100
        let payment = Num12.roundToDecimals(pmt, fix)
        var balance = pv
        var interest = 0.0
        var principal = 0.0
        for k in 0..<count {
            let first = begin && amortized + k == 0
            let period = first ? 0 : Num12.roundToDecimals(-balance * r, fix)
            let part = payment - period
            interest += period
            principal += part
            balance += part
        }
        amortized += count
        n = Num12.round10(n + Double(count))
        pv = Num12.round10(balance)
        t = z
        z = Double(count)
        y = Num12.round10(principal)
        x = Num12.round10(interest)
        liftEnabled = true
        return true
    }

    // MARK: Programming

    /// Keys with a programming meaning: everything in program mode, and R/S, SST, BST, GTO and P/R in run mode.
    private mutating func programKey(_ key: Key12) -> Bool? {
        let p = prefix
        if programMode {
            switch key {
            case .shiftF: prefix = .f; return true
            case .shiftG: prefix = .g; return true
            default: break
            }
            prefix = .none
            switch (p, key) {
            case (.f, .rs): programMode = false; return true
            case (.f, .rollDown): program = []; pc = 0; return true  // CLEAR PRGM
            case (.none, .sst): pc = min(pc + 1, program.count); return true
            case (.g, .sst): pc = max(pc - 1, 0); return true
            default:
                guard program.count < 99 else { fail(4); return false }
                program.insert(Step12(prefix: p, key: key), at: pc)
                pc += 1
                return true
            }
        }
        switch (p, key) {
        case (.f, .rs):
            prefix = .none
            endEntry()
            programMode = true
            return true
        case (.none, .rs):
            endEntry()
            guard !program.isEmpty else { return false }
            running = true
            return true
        case (.none, .sst):
            endEntry()
            executeNext()
            return error == nil
        case (.g, .sst):
            prefix = .none
            pc = max(pc - 1, 0)
            return true
        case (.g, .rollDown):  // GTO
            prefix = .none
            gotoDigits = ""
            return true
        default:
            return nil
        }
    }

    private mutating func pressGoto(_ key: Key12) -> Bool {
        if let d = key.digit {
            gotoDigits = (gotoDigits ?? "") + String(d)
            if let text = gotoDigits, text.count == 2 {
                gotoDigits = nil
                let n = Int(text) ?? 0
                guard n <= program.count else { fail(4); return false }
                pc = n
            }
            return true
        }
        if key == .dot, gotoDigits == "" { return true }  // GTO . nn is the same as GTO nn
        gotoDigits = nil
        return false
    }

    /// Skips the next line, with any lines holding its operands (a register number, a GTO line number).
    private mutating func skipLine() {
        guard pc < program.count else { return }
        let line = program[pc]
        pc += 1
        switch (line.prefix, line.key) {
        case (.none, .sto), (.none, .rcl):
            var j = pc
            if j < program.count, [.add, .subtract, .multiply, .divide].contains(program[j].key) { j += 1 }
            if j < program.count, program[j].key == .dot { j += 1 }
            pc = min(j + 1, program.count)
        case (.g, .rollDown):
            pc = min(pc + 2, program.count)
        default:
            break
        }
    }

    /// Runs one line of the program (called repeatedly while `running`).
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
        switch (line.prefix, line.key) {
        case (.none, .rs):
            running = false
        case (.g, .rollDown):  // GTO nn: the two digit lines that follow
            guard pc + 1 < program.count + 0, let a = program[pc].key.digit, let b = program[pc + 1].key.digit,
                  a * 10 + b <= program.count
            else { running = false; fail(4); return }
            pc = a * 10 + b
        case (.g, .rs):
            pausing = true
        case (.g, .swap):  // x≤y: skip the next line if false
            endEntry()
            if !(x <= y) { skipLine() }
        case (.g, .clx):  // x=0
            endEntry()
            if x != 0 { skipLine() }
        case (_, .sst), (.f, .rs), (.g, .sst):
            break
        default:
            prefix = line.prefix
            if !dispatch(line.key) { running = false }
            if error != nil { running = false }
        }
    }

    // MARK: Dates, bonds and simple interest

    /// g DATE: Y is a date and X a number of days; X becomes the new date.
    private mutating func addDays() -> Bool {
        guard let d = Calendar12C.parse(y, dayFirst: dayFirst), x == x.rounded() else { fail(8); return false }
        let n = Calendar12C.days(d) + Int(x)
        let result = Calendar12C.date(fromDays: n)
        guard (1582...4046).contains(result.year) else { fail(8); return false }
        lastX = x
        x = Calendar12C.encode(result, dayFirst: dayFirst)
        y = z; z = t
        liftEnabled = true
        dateWeekday = Calendar12C.weekday(n)
        return true
    }

    /// g ΔDYS: X gets the actual days from the date in Y to the date in X, and Y the days on a 30/360 basis.
    private mutating func daysBetween() -> Bool {
        guard let from = Calendar12C.parse(y, dayFirst: dayFirst),
              let to = Calendar12C.parse(x, dayFirst: dayFirst) else { fail(8); return false }
        lastX = x
        let actual = Calendar12C.days(to) - Calendar12C.days(from)
        let thirty = Calendar12C.days360(from, to)
        x = Double(actual)
        y = Double(thirty)
        liftEnabled = true
        return true
    }

    /// f PRICE (settlement in Y, maturity in X; yield in i, coupon rate in PMT) and
    /// f YTM (price in PV). The result goes to X and accrued interest to Y.
    private mutating func bond(price: Bool) -> Bool {
        guard let settle = Calendar12C.parse(y, dayFirst: dayFirst),
              let maturity = Calendar12C.parse(x, dayFirst: dayFirst) else { fail(8); return false }
        if price {
            guard let r = Calendar12C.price(settlement: settle, maturity: maturity, yield: i, coupon: pmt)
            else { fail(5); return false }
            lastX = x
            y = Num12.round10(r.accrued)
            x = Num12.round10(r.price)
            pv = x
        } else {
            guard let ytm = Calendar12C.yield(settlement: settle, maturity: maturity, price: pv, coupon: pmt),
                  let accrued = Calendar12C.price(settlement: settle, maturity: maturity, yield: ytm, coupon: pmt)
            else { fail(5); return false }
            lastX = x
            y = Num12.round10(accrued.accrued)
            x = Num12.round10(ytm)
            i = x
        }
        liftEnabled = true
        return true
    }

    /// f INT: simple interest on PV for n days at i percent.
    private mutating func simpleInterest() -> Bool {
        let i360 = -pv * i * n / 36_000
        let i365 = -pv * i * n / 36_500
        guard !Num12.overflows(i360) else { fail(0); return false }
        // X: 360-day interest; Y: the principal, so + gives the total; Z: 365-day interest.
        t = y
        z = Num12.round10(i365)
        y = -pv
        x = Num12.round10(i360)
        liftEnabled = true
        return true
    }

    private mutating func depreciate(_ method: Int) -> Bool {
        guard let result = Finance12C.depreciation(
            method: method, cost: pv, salvage: fv, life: n, year: x, factor: i)
        else { fail(5); return false }
        lastX = x
        t = z
        z = y
        y = Num12.round10(result.remaining)
        x = Num12.round10(result.amount)
        liftEnabled = true
        return true
    }
}

// MARK: - Display

extension Calculator12C {
    /// What the LCD shows.
    var lcd: LCD {
        var lcd = LCD()
        guard isOn else { return lcd }
        lcd.f = prefix == .f
        lcd.g = prefix == .g
        lcd.prgm = programMode
        lcd.carry = compoundOdd == true  // the "C" indicator
        if let error {
            for (k, c) in Array("Error ").enumerated() { lcd.cells[2 + k].char = c }
            lcd.cells[8].char = Character(String(error))
            return lcd
        }
        if running {
            for (k, c) in Array("Running").enumerated() { lcd.cells[2 + k].char = c == "R" ? "R" : c }
            return lcd
        }
        if programMode { return programLine(base: lcd) }
        if let entry { return Self.layout(entry: entry, base: lcd) }
        if let day = dateWeekday {
            if x < 0 { lcd.cells[0].char = "-" }
            let (integer, fraction) = Num12.fixedDigits(x, places: 6)
            Self.place(integer: integer, fraction: fraction, last: 8, into: &lcd)
            lcd.cells[10].char = Character(String(day))
            return lcd
        }
        return Self.layout(number: x, fix: fix, base: lcd)
    }

    /// Program mode: the line number, then the key codes of the current line.
    private func programLine(base: LCD) -> LCD {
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
        codes.append(Self.keyCode(line.key))
        put(codes.joined(separator: " "), at: codes.count == 2 ? 6 : 9)
        return lcd
    }

    /// Two-digit row/column code of a key, as the real machine shows (column 10 is 0).
    static func keyCode(_ key: Key12) -> String {
        if let d = key.digit { return String(format: "%02d", d) }
        guard let spec = Layout12C.keys.first(where: { $0.key == key }) else { return "--" }
        return "\(spec.row + 1)\(spec.col == 9 ? 0 : spec.col + 1)"
    }

    /// Plain-text rendering of the display, e.g. `-1,234.56`, for tests.
    var displayText: String {
        guard isOn else { return "" }
        if let error { return "Error \(error)" }
        var s = ""
        let cells = lcd.cells
        for (index, cell) in cells.enumerated() {
            if cell.char == " " {
                // The gap between a scientific mantissa and its exponent.
                if index == 8, cells[7].char != " ", cells[9].char != " " { s += " " }
                continue
            }
            s.append(cell.char)
            if cell.dot { s += "." }
            if cell.comma { s += "," }
        }
        return s.trimmingCharacters(in: .whitespaces)
    }

    /// Places digits right-justified with the last at cell `last`: a point after the
    /// integer part if there is a fraction, and commas between thousands.
    private static func place(integer: String, fraction: String?, last: Int, into lcd: inout LCD) {
        let digits = Array(integer) + Array(fraction ?? "")
        let start = last - digits.count + 1
        for (k, c) in digits.enumerated() {
            let index = start + k
            guard index >= 1 else { continue }
            lcd.cells[index].char = c
            if k < integer.count {
                let remaining = integer.count - 1 - k
                if remaining > 0, remaining % 3 == 0 { lcd.cells[index].comma = true }
                if remaining == 0, fraction != nil { lcd.cells[index].dot = true }
            }
        }
    }

    private static func layout(entry: Entry, base: LCD) -> LCD {
        var lcd = base
        let parts = entry.mantissa.split(separator: ".", omittingEmptySubsequences: false)
        let integer = String(parts.first ?? "0")
        let fraction: String? = entry.mantissa.contains(".") ? String(parts.count > 1 ? parts[1] : "") : nil
        if let exponent = entry.exponent {
            place(integer: integer, fraction: fraction, last: 7, into: &lcd)
            if entry.exponentNegative { lcd.cells[8].char = "-" }
            let padded = String(repeating: "0", count: 2 - exponent.count) + exponent
            lcd.cells[9].char = padded.first!
            lcd.cells[10].char = padded.last!
        } else {
            place(integer: integer, fraction: fraction, last: 10, into: &lcd)
        }
        if entry.negative { lcd.cells[0].char = "-" }
        return lcd
    }

    private static func layout(number v: Double, fix: Int, base: LCD) -> LCD {
        var lcd = base
        if v < 0 { lcd.cells[0].char = "-" }
        let (integer, fraction) = Num12.fixedDigits(v, places: fix)
        let vanishes = v != 0 && !(integer + fraction).contains { $0 != "0" }
        if !vanishes && integer.count + fraction.count <= 10 {
            place(integer: integer, fraction: fix > 0 ? fraction : "", last: 10, into: &lcd)
            // FIX 0 still shows the decimal point.
            if fix == 0 { lcd.cells[10].dot = true }
            return lcd
        }
        // Too big for FIX: scientific notation, seven mantissa digits and a two-digit exponent.
        let text = String(format: "%.6e", abs(v))
        let pieces = text.split(separator: "e")
        let mantissa = pieces[0].split(separator: ".")
        let exponent = Int(pieces[1]) ?? 0
        place(
            integer: String(mantissa[0]), fraction: mantissa.count > 1 ? String(mantissa[1]) : "",
            last: 7, into: &lcd)
        if exponent < 0 { lcd.cells[8].char = "-" }
        let e = String(format: "%02d", abs(exponent))
        lcd.cells[9].char = e.first!
        lcd.cells[10].char = e.last!
        return lcd
    }
}
