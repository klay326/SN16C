// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

/// Which scientific Voyager the engine behaves as.
enum SciVariant: String, Codable, CaseIterable {
    case c10, c11, c15

    /// Functions the model's keyboard doesn't have.
    func lacks(_ action: SciAction) -> Bool {
        switch action {
        case .complexToggle, .reIm, .toComplex, .matrixKey, .dim, .resultSel, .solve, .integrate:
            return self != .c15
        default: break
        }
        guard self == .c10 else { return false }
        switch action {
        case .hyp, .ahyp, .perm, .comb, .toRect, .toPolar, .regression: return true
        default: return false
        }
    }

    var badge: String {
        switch self {
        case .c10: "10C"
        case .c11: "11C"
        case .c15: "15C"
        }
    }
}

/// Everything a key on the scientific Voyagers can do, named by function.
enum SciAction: Hashable {
    case none
    case digit(Int), dot, eex, chs, enter, clx, swap, rollDown, rollUp
    case add, sub, mul, div
    case sto, rcl, shiftF, shiftG, on
    case fix, sci, eng, deg, rad, grd
    case sqrt, square, exp, tenX, pow, recip, ln, log
    case sin, cos, tan, asin, acos, atan, hyp, ahyp
    case pi, abs, intg, frac, rnd, fact, perm, comb
    case pct, deltaPct
    case toRect, toPolar, toHMS, fromHMS, toRad, toDeg
    case sigmaPlus, sigmaMinus, mean, stdev, regression
    case clearSigma, clearReg, lastX
    case complexToggle, reIm, toComplex, matrixKey, dim, resultSel, solve, integrate
}

/// One program line: a key id with the shift active when it was recorded.
struct SciStep: Codable, Equatable {
    var prefix: CalculatorSci.Prefix
    var id: String
}

/// What a stack level holds besides its real part: an imaginary part, or a matrix descriptor.
struct Slot: Codable, Equatable {
    var im = 0.0
    var matrix: Int?
}

/// A 15C matrix, stored row by row.
struct Matrix: Codable, Equatable {
    var rows = 0
    var cols = 0
    var data: [Double] = []
}

/// Scientific RPN engine for the HP-10C, 11C and 15C: four-level stack with LSTx,
/// twenty storage registers, FIX/SCI/ENG display, trigonometry, statistics.
/// Programming, complex numbers, matrices, SOLVE and integration are not implemented.
struct CalculatorSci: Codable, Equatable {
    enum Prefix: String, Codable { case none, f, g }
    enum DisplayMode: Int, Codable { case fix, sci, eng }
    enum Angle: Int, Codable { case degrees, radians, gradians }

    enum Pending: Equatable, Codable {
        case store(op: String?, dot: Bool)
        case recall(op: String?, dot: Bool)
        case mode(DisplayMode)
        /// Waiting for a matrix letter (dim, result, sto, rcl) or a MATRIX command digit (cmd).
        case matrix(String)
    }

    var variant: SciVariant
    var x = 0.0, y = 0.0, z = 0.0, t = 0.0, lastXValue = 0.0
    var registers = [Double](repeating: 0, count: 20)
    /// n, Σx, Σx², Σy, Σy², Σxy
    var sums = [Double](repeating: 0, count: 6)
    var mode = DisplayMode.fix
    var digits = 4
    var angle = Angle.degrees
    var hyperbolic = false
    var hyperbolicInverse = false
    var prefix = Prefix.none
    var pending: Pending?
    var entry: Calculator12C.Entry?
    var liftEnabled = true
    var error: Int?
    var isOn = true

    // Programming: one line per keystroke, recorded as key ids (see `LayoutSci`).
    var program: [SciStep] = []
    var pc = 0
    var programMode = false
    var running = false
    var pausing = false
    var gotoDigits: String?
    /// True if the line number being keyed is for GSB rather than GTO.
    var gotoIsCall = false
    var testDigits: String?
    var returns: [Int] = []

    // 15C extras: per-level imaginary part or matrix descriptor, matrices A–E.
    var sx = Slot(), sy = Slot(), sz = Slot(), st = Slot(), sLast = Slot()
    var complexMode = false
    var matrices = [Matrix](repeating: Matrix(), count: 5)
    var pointers = [Int](repeating: 0, count: 5)
    var resultMatrix: Int?
    /// What the line number being keyed is for: 0 GTO, 1 GSB, 2 SOLVE, 3 integrate.
    var lineAction = 0

    init(variant: SciVariant) {
        self.variant = variant
        if variant == .c10 { digits = 2 }
    }

    var liveX: Double { entry?.value ?? x }

    // MARK: - Dispatch

    /// Performs an action chosen by the keyboard (the shift state is resolved by the caller).
    /// Returns false if nothing happened.
    @discardableResult
    mutating func perform(_ action: SciAction) -> Bool {
        if action == .on {
            isOn.toggle()
            prefix = .none
            pending = nil
            return true
        }
        guard isOn else { return true }
        if error != nil {
            error = nil
            prefix = .none
            pending = nil
            return true
        }
        if let pending { return performPending(pending, action) }
        switch action {
        case .shiftF: prefix = .f; return true
        case .shiftG: prefix = .g; return true
        case .none: return false
        default: break
        }
        if !allowed(action) { return false }
        let wasHyperbolic = hyperbolic
        let ok = run(action)
        if wasHyperbolic, hyperbolic, !isTrig(action), action != .hyp, action != .ahyp {
            hyperbolic = false
            hyperbolicInverse = false
        }
        return ok
    }

    private func allowed(_ action: SciAction) -> Bool { !variant.lacks(action) }

    private func isTrig(_ a: SciAction) -> Bool {
        [.sin, .cos, .tan, .asin, .acos, .atan].contains(a)
    }

    mutating func fail(_ code: Int) {
        error = code
        entry = nil
    }

    mutating func endEntry() {
        guard let e = entry else { return }
        x = e.value
        entry = nil
    }

    mutating func pushForNewValue() {
        if liftEnabled { t = z; z = y; y = x; st = sz; sz = sy; sy = sx }
        sx = Slot()
    }

    mutating func setX(_ value: Double) -> Bool {
        guard !Num12.overflows(value) else { fail(0); return false }
        x = Num12.round10(value)
        sx = Slot()
        liftEnabled = true
        return true
    }

    private mutating func unary(_ f: (Double) -> Double?) -> Bool {
        endEntry()
        guard let r = f(x) else { fail(0); return false }
        let old = x
        guard setX(r) else { return false }
        lastXValue = old
        return true
    }

    private mutating func binary(_ f: (Double, Double) -> Double?) -> Bool {
        endEntry()
        guard let r = f(y, x), !Num12.overflows(r) else { fail(0); return false }
        lastXValue = x
        sLast = Slot()
        x = Num12.round10(r)
        y = z
        z = t
        sx = Slot(); sy = sz; sz = st
        liftEnabled = true
        return true
    }

    /// Replaces X and Y with two results (polar/rectangular, statistics).
    private mutating func pair(x newX: Double, y newY: Double) -> Bool {
        guard !Num12.overflows(newX), !Num12.overflows(newY) else { fail(0); return false }
        lastXValue = x
        sLast = Slot()
        x = Num12.round10(newX)
        y = Num12.round10(newY)
        sx = Slot(); sy = Slot()
        liftEnabled = true
        return true
    }

    // MARK: - Actions

    private mutating func run(_ action: SciAction) -> Bool {
        if let handled = extendedAction(action) { return handled }
        switch action {
        case .digit(let d): keyDigit(d)
        case .dot: keyPoint()
        case .eex: keyEEX()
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
            st = sz; sz = sy; sy = sx
            liftEnabled = false
        case .clx:
            x = 0
            sx = Slot()
            entry = nil
            liftEnabled = false
        case .swap:
            endEntry()
            swap(&x, &y)
            swap(&sx, &sy)
            liftEnabled = true
        case .rollDown:
            endEntry()
            let bottom = x
            x = y; y = z; z = t; t = bottom
            let slotBottom = sx
            sx = sy; sy = sz; sz = st; st = slotBottom
            liftEnabled = true
        case .rollUp:
            endEntry()
            let top = t
            t = z; z = y; y = x; x = top
            let slotTop = st
            st = sz; sz = sy; sy = sx; sx = slotTop
            liftEnabled = true
        case .lastX:
            endEntry()
            pushForNewValue()
            x = lastXValue
            sx = sLast
            liftEnabled = true
        case .add: return binary { $0 + $1 }
        case .sub: return binary { $0 - $1 }
        case .mul: return binary { $0 * $1 }
        case .div: return binary { $1 == 0 ? nil : $0 / $1 }
        case .pow: return binary(Self.power)
        case .sto:
            endEntry()
            pending = .store(op: nil, dot: false)
        case .rcl:
            endEntry()
            pending = .recall(op: nil, dot: false)
        case .fix: endEntry(); pending = .mode(.fix)
        case .sci: endEntry(); pending = .mode(.sci)
        case .eng: endEntry(); pending = .mode(.eng)
        case .deg: angle = .degrees
        case .rad: angle = .radians
        case .grd: angle = .gradians
        case .sqrt: return unary { $0 < 0 ? nil : $0.squareRoot() }
        case .square: return unary { $0 * $0 }
        case .exp: return unary { let r = Foundation.exp($0); return r.isFinite ? r : nil }
        case .tenX: return unary { let r = Foundation.pow(10, $0); return r.isFinite ? r : nil }
        case .recip: return unary { $0 == 0 ? nil : 1 / $0 }
        case .ln: return unary { $0 > 0 ? Foundation.log($0) : nil }
        case .log: return unary { $0 > 0 ? Foundation.log10($0) : nil }
        case .abs: return unary { Swift.abs($0) }
        case .intg: return unary { $0.rounded(.towardZero) }
        case .frac: return unary { $0 - $0.rounded(.towardZero) }
        case .rnd:
            let me = self
            return unary { me.rounded($0) }
        case .fact: return unary(Self.factorial)
        case .perm: return binary(Self.permutations)
        case .comb: return binary(Self.combinations)
        case .pi:
            endEntry()
            pushForNewValue()
            x = 3.141592654
            liftEnabled = true
        case .pct:
            endEntry()
            let old = x
            guard setX(y * x / 100) else { return false }
            lastXValue = old
        case .deltaPct:
            endEntry()
            guard y != 0 else { fail(0); return false }
            let old = x
            guard setX((x - y) / y * 100) else { return false }
            lastXValue = old
        case .sin, .cos, .tan, .asin, .acos, .atan: return trig(action)
        case .hyp: hyperbolic = true; hyperbolicInverse = false
        case .ahyp: hyperbolic = true; hyperbolicInverse = true
        case .toRad: return unary { $0 * .pi / 180 }
        case .toDeg: return unary { $0 * 180 / .pi }
        case .toHMS: return unary(Self.hoursToHMS)
        case .fromHMS: return unary(Self.hmsToHours)
        case .toRect:
            endEntry()
            let r = x, theta = toRadians(y)
            return pair(x: r * cosExact(y, theta), y: r * sinExact(y, theta))
        case .toPolar:
            endEntry()
            return pair(x: (x * x + y * y).squareRoot(), y: fromRadians(atan2(y, x)))
        case .sigmaPlus: return sigma(sign: 1)
        case .sigmaMinus: return sigma(sign: -1)
        case .mean: return mean()
        case .stdev: return deviation()
        case .regression: return regress()
        case .clearSigma:
            sums = [Double](repeating: 0, count: 6)
            x = 0; y = 0; z = 0; t = 0
            sx = Slot(); sy = Slot(); sz = Slot(); st = Slot()
            liftEnabled = false
        case .clearReg:
            registers = [Double](repeating: 0, count: 20)
        default:
            return false
        }
        return true
    }

    // MARK: Number entry

    private mutating func beginEntry(_ e: Calculator12C.Entry) {
        pushForNewValue()
        sx = Slot()
        liftEnabled = true
        entry = e
    }

    private mutating func keyDigit(_ d: Int) {
        let c = Character(String(d))
        if var e = entry {
            if e.exponent != nil {
                e.exponent = String(((e.exponent ?? "") + String(c)).suffix(2))
            } else if e.digitCount < 10 {
                if e.mantissa == "0" { e.mantissa = String(c) } else { e.mantissa.append(c) }
            }
            entry = e
        } else {
            beginEntry(Calculator12C.Entry(mantissa: String(c)))
        }
    }

    private mutating func keyPoint() {
        if var e = entry {
            if e.exponent == nil, !e.mantissa.contains(".") { e.mantissa.append("."); entry = e }
        } else {
            beginEntry(Calculator12C.Entry(mantissa: "0."))
        }
    }

    private mutating func keyEEX() {
        if var e = entry {
            if e.exponent == nil { e.exponent = ""; entry = e }
        } else {
            beginEntry(Calculator12C.Entry(mantissa: "1", exponent: ""))
        }
    }

    // MARK: STO, RCL and display mode

    private mutating func performPending(_ p: Pending, _ action: SciAction) -> Bool {
        if case .matrix(let kind) = p { return performMatrixPending(kind, action) }
        if let handled = matrixElementPending(p, action) { return handled }
        switch (p, action) {
        case (.mode(let m), .digit(let d)):
            pending = nil
            mode = m
            digits = d
            return true
        case (.store(let op, let dot), .digit(let d)), (.recall(let op, let dot), .digit(let d)):
            pending = nil
            if dot && variant == .c10 { return false }
            let index = d + (dot ? 10 : 0)
            if case .store = p { return store(index, op: op) }
            return recall(index, op: op)
        case (.store(let op, false), .dot) where variant != .c10:
            pending = .store(op: op, dot: true)
        case (.recall(let op, false), .dot) where variant != .c10:
            pending = .recall(op: op, dot: true)
        case (.store(nil, let dot), .add), (.store(nil, let dot), .sub),
             (.store(nil, let dot), .mul), (.store(nil, let dot), .div):
            pending = .store(op: Self.opName(action), dot: dot)
        case (.recall(nil, let dot), .add), (.recall(nil, let dot), .sub),
             (.recall(nil, let dot), .mul), (.recall(nil, let dot), .div):
            pending = .recall(op: Self.opName(action), dot: dot)
        default:
            pending = nil
            return false
        }
        return true
    }

    private static func opName(_ a: SciAction) -> String {
        switch a {
        case .add: "+"
        case .sub: "-"
        case .mul: "*"
        default: "/"
        }
    }

    private static func apply(_ op: String, _ a: Double, _ b: Double) -> Double? {
        switch op {
        case "+": return a + b
        case "-": return a - b
        case "*": return a * b
        default: return b == 0 ? nil : a / b
        }
    }

    private mutating func store(_ index: Int, op: String?) -> Bool {
        guard let op else { registers[index] = x; return true }
        guard let r = Self.apply(op, registers[index], x), !Num12.overflows(r) else { fail(0); return false }
        registers[index] = Num12.round10(r)
        return true
    }

    private mutating func recall(_ index: Int, op: String?) -> Bool {
        guard let op else {
            pushForNewValue()
            x = registers[index]
            liftEnabled = true
            return true
        }
        guard let r = Self.apply(op, x, registers[index]) else { fail(0); return false }
        return setX(r)
    }

    private func rounded(_ v: Double) -> Double {
        switch mode {
        case .fix: return Num12.roundToDecimals(v, digits)
        case .sci, .eng:
            guard v != 0 else { return 0 }
            return Double(String(format: "%.\(digits)e", v)) ?? v
        }
    }

    // MARK: Mathematics

    private static func power(_ base: Double, _ exponent: Double) -> Double? {
        if base == 0 { return exponent > 0 ? 0 : nil }
        if base < 0, exponent != exponent.rounded() { return nil }
        let r = Foundation.pow(base, exponent)
        return r.isFinite ? r : nil
    }

    private static func factorial(_ v: Double) -> Double? {
        guard v >= 0, v <= 69 else { return nil }
        if v == v.rounded() { return v < 2 ? 1 : (2...Int(v)).reduce(1.0) { $0 * Double($1) } }
        let r = tgamma(v + 1)
        return r.isFinite ? r : nil
    }

    private static func isCount(_ v: Double) -> Bool { v >= 0 && v == v.rounded() && v <= 69 }

    private static func permutations(_ n: Double, _ r: Double) -> Double? {
        guard isCount(n), isCount(r), r <= n else { return nil }
        var result = 1.0
        for k in 0..<Int(r) { result *= n - Double(k) }
        return result
    }

    private static func combinations(_ n: Double, _ r: Double) -> Double? {
        guard let p = permutations(n, r), let f = factorial(r) else { return nil }
        return (p / f).rounded()
    }

    private static func hoursToHMS(_ h: Double) -> Double? {
        let sign: Double = h < 0 ? -1 : 1
        let a = Swift.abs(h)
        let hours = a.rounded(.down)
        let minutesFull = (a - hours) * 60
        let minutes = minutesFull.rounded(.down)
        var seconds = Num12.round10((minutesFull - minutes) * 60)
        var m = minutes
        var hh = hours
        if seconds >= 60 { seconds -= 60; m += 1 }
        if m >= 60 { m -= 60; hh += 1 }
        return sign * (hh + m / 100 + seconds / 10000)
    }

    private static func hmsToHours(_ v: Double) -> Double? {
        let sign: Double = v < 0 ? -1 : 1
        let a = Swift.abs(v)
        let hours = a.rounded(.down)
        let rest = Num12.round10((a - hours) * 100)
        let minutes = rest.rounded(.down)
        let seconds = Num12.round10((rest - minutes) * 100)
        return sign * (hours + minutes / 60 + seconds / 3600)
    }

    // MARK: Trigonometry

    private var quarterTurn: Double {
        switch angle {
        case .degrees: 90
        case .gradians: 100
        case .radians: .infinity
        }
    }

    private func toRadians(_ v: Double) -> Double {
        switch angle {
        case .degrees: v * .pi / 180
        case .gradians: v * .pi / 200
        case .radians: v
        }
    }

    private func fromRadians(_ v: Double) -> Double {
        switch angle {
        case .degrees: v * 180 / .pi
        case .gradians: v * 200 / .pi
        case .radians: v
        }
    }

    /// Quarter-turn count if `v` is an exact multiple of a quarter turn in degree or grad mode.
    private func quarters(_ v: Double) -> Int? {
        let q = quarterTurn
        guard q.isFinite, v.truncatingRemainder(dividingBy: q) == 0 else { return nil }
        let k = Int((v / q).rounded()) % 4
        return k < 0 ? k + 4 : k
    }

    private func sinExact(_ v: Double, _ r: Double) -> Double {
        if let k = quarters(v) { return [0, 1, 0, -1][k] }
        return Foundation.sin(r)
    }

    private func cosExact(_ v: Double, _ r: Double) -> Double {
        if let k = quarters(v) { return [1, 0, -1, 0][k] }
        return Foundation.cos(r)
    }

    private mutating func trig(_ action: SciAction) -> Bool {
        let inverse = [.asin, .acos, .atan].contains(action) || (hyperbolic && hyperbolicInverse)
        let hyp = hyperbolic
        hyperbolic = false
        hyperbolicInverse = false
        let me = self
        return unary { v in
            if hyp {
                switch action {
                case .sin, .asin: return inverse ? asinh(v) : sinh(v)
                case .cos, .acos:
                    if inverse { return v >= 1 ? acosh(v) : nil }
                    return cosh(v)
                default:
                    if inverse { return Swift.abs(v) < 1 ? atanh(v) : nil }
                    return tanh(v)
                }
            }
            if !inverse {
                let r = me.toRadians(v)
                switch action {
                case .sin: return me.sinExact(v, r)
                case .cos: return me.cosExact(v, r)
                default:
                    if let k = me.quarters(v) { return k % 2 == 1 ? nil : 0 }
                    return Foundation.tan(r)
                }
            }
            switch action {
            case .sin, .asin: return Swift.abs(v) <= 1 ? me.fromRadians(Foundation.asin(v)) : nil
            case .cos, .acos: return Swift.abs(v) <= 1 ? me.fromRadians(Foundation.acos(v)) : nil
            default: return me.fromRadians(Foundation.atan(v))
            }
        }
    }

    // MARK: Statistics

    private mutating func sigma(sign: Double) -> Bool {
        endEntry()
        let add = [1, x, x * x, y, y * y, x * y]
        for k in 0..<6 { sums[k] = Num12.round10(sums[k] + sign * add[k]) }
        lastXValue = x
        x = sums[0]
        liftEnabled = false
        return true
    }

    private mutating func mean() -> Bool {
        guard sums[0] > 0 else { fail(2); return false }
        endEntry()
        t = y; z = x
        st = sy; sz = sx
        return pair(x: sums[1] / sums[0], y: sums[3] / sums[0])
    }

    private mutating func deviation() -> Bool {
        let c = sums[0]
        guard c >= 2 else { fail(2); return false }
        endEntry()
        let sdx = ((c * sums[2] - sums[1] * sums[1]) / (c * (c - 1))).squareRoot()
        let sdy = ((c * sums[4] - sums[3] * sums[3]) / (c * (c - 1))).squareRoot()
        guard sdx.isFinite, sdy.isFinite else { fail(2); return false }
        t = y; z = x
        st = sy; sz = sx
        return pair(x: sdx, y: sdy)
    }

    private mutating func regress() -> Bool {
        endEntry()
        let c = sums[0]
        let sxx = c * sums[2] - sums[1] * sums[1]
        let syy = c * sums[4] - sums[3] * sums[3]
        let sxy = c * sums[5] - sums[1] * sums[3]
        guard c >= 2, sxx != 0 else { fail(2); return false }
        let slope = sxy / sxx
        let intercept = (sums[3] - slope * sums[1]) / c
        let r = syy == 0 ? 0 : sxy / (sxx * syy).squareRoot()
        t = y; z = x
        st = sy; sz = sx
        return pair(x: intercept + slope * x, y: r)
    }
}

// MARK: - Display

extension CalculatorSci {
    var lcd: LCD {
        var lcd = LCD()
        guard isOn else { return lcd }
        lcd.f = prefix == .f
        lcd.g = prefix == .g
        lcd.prgm = programMode
        if running {
            for (k, c) in Array("Running").enumerated() { lcd.cells[2 + k].char = c }
            return lcd
        }
        if programMode { return programLine(base: lcd) }
        if let error {
            for (k, c) in Array("Error \(error)").enumerated() where 2 + k < 11 { lcd.cells[2 + k].char = c }
            return lcd
        }
        lcd.carry = complexMode
        if let entry { return Self.layout(entry: entry, base: lcd) }
        if let m = sx.matrix { return matrixDescriptorLCD(m, base: lcd) }
        return Self.layout(number: x, mode: mode, digits: digits, base: lcd)
    }

    /// Plain-text rendering of the display, for tests.
    var displayText: String {
        guard isOn else { return "" }
        if let error { return "Error \(error)" }
        var s = ""
        let cells = lcd.cells
        for (index, cell) in cells.enumerated() {
            if cell.char == " " {
                if index == 8, cells[7].char != " ", cells[9].char != " " { s += " " }
                continue
            }
            s.append(cell.char)
            if cell.dot { s += "." }
        }
        return s
    }

    private static func place(integer: String, fraction: String?, last: Int, into lcd: inout LCD) {
        let all = Array(integer) + Array(fraction ?? "")
        let start = last - all.count + 1
        for (k, c) in all.enumerated() {
            let index = start + k
            guard index >= 1 else { continue }
            lcd.cells[index].char = c
            if k == integer.count - 1, fraction != nil { lcd.cells[index].dot = true }
        }
    }

    private static func layout(entry: Calculator12C.Entry, base: LCD) -> LCD {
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

    private static func layout(number v: Double, mode: DisplayMode, digits: Int, base: LCD) -> LCD {
        var lcd = base
        if v < 0 { lcd.cells[0].char = "-" }
        if mode == .fix {
            let (integer, fraction) = Num12.fixedDigits(v, places: digits)
            if integer.count + fraction.count <= 10 {
                place(integer: integer, fraction: fraction, last: 10, into: &lcd)
                if digits == 0 { lcd.cells[10].dot = true }
                return lcd
            }
        }
        // Scientific or engineering: mantissa up to seven digits, then sign and two-digit exponent.
        let a = Swift.abs(v)
        let places = min(digits, 6)
        var exponent = 0
        var mantissa = 0.0
        if a != 0 {
            let text = String(format: "%.\(mode == .fix ? 6 : places)e", a)
            let pieces = text.split(separator: "e")
            mantissa = Double(pieces[0]) ?? 0
            exponent = Int(pieces[1]) ?? 0
        }
        var decimals = mode == .fix ? 6 : places
        if mode == .eng, a != 0 {
            let shift = ((exponent % 3) + 3) % 3
            exponent -= shift
            mantissa *= Foundation.pow(10, Double(shift))
            decimals = max(0, places - shift)
        }
        let body = String(format: "%.\(decimals)f", mantissa)
        let parts = body.split(separator: ".", omittingEmptySubsequences: false)
        place(
            integer: String(parts[0]), fraction: parts.count > 1 ? String(parts[1]) : nil,
            last: 7, into: &lcd)
        if exponent < 0 { lcd.cells[8].char = "-" }
        let e = String(format: "%02d", Swift.abs(exponent))
        lcd.cells[9].char = e.first!
        lcd.cells[10].char = e.last!
        return lcd
    }
}
