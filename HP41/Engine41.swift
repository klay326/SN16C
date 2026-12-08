// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

/// The three HP-41 models. The 41C holds 64 registers, the CV and CX 319.
/// The CX has the Extended Functions (and, later, Time) built in.
enum Model41: String, Codable, CaseIterable {
    case c41, cv41, cx41

    var totalRegisters: Int { self == .c41 ? 64 : 319 }
    var badge: String {
        switch self {
        case .c41: "41C"
        case .cv41: "41CV"
        case .cx41: "41CX"
        }
    }
    var builtInModules: [String] { self == .cx41 ? ["Extended Functions", "Time"] : [] }
}

/// What the display says when a function can't run.
enum Err41: Error, Equatable {
    case data, alphaData, nonexistent, outOfRange, noRoom

    var text: String {
        switch self {
        case .data: "DATA ERROR"
        case .alphaData: "ALPHA DATA"
        case .nonexistent: "NONEXISTENT"
        case .outOfRange: "OUT OF RANGE"
        case .noRoom: "NO ROOM"
        }
    }
}

/// The argument of a function: a register, an indirect register, a stack register, or a label.
enum Operand: Codable, Equatable {
    case reg(Int)
    case ind(Int)
    case st(String)
    case indSt(String)
    case label(String)

    var text: String {
        switch self {
        case .reg(let n): String(format: "%02d", n)
        case .ind(let n): String(format: "IND %02d", n)
        case .st(let s): "ST " + s
        case .indSt(let s): "IND ST " + s
        case .label(let l): Self.labelText(l)
        }
    }

    /// Numeric labels print bare, single letters bare, names in quotes.
    static func labelText(_ l: String) -> String {
        if l.count == 1 || l.allSatisfy(\.isNumber) { return l }
        return "\"" + l + "\""
    }
}

/// A data register holds a number or up to six characters of alpha data.
struct Reg41: Codable, Equatable {
    var n: Double = 0
    var s: String?
}

/// The HP-41 engine: stack, registers, flags, display format, ALPHA register and program memory.
/// Numbers are Doubles rounded to ten significant digits after every operation. That is close to
/// the machine's ten-digit decimal arithmetic but not identical in the last digit.
struct Calculator41: Codable, Equatable {
    var model: Model41
    var x = 0.0, y = 0.0, z = 0.0, t = 0.0, lastX = 0.0
    var regs: [Reg41] = []
    var flags = [Bool](repeating: false, count: 56)
    var alpha = ""
    var format = DisplayFormat41.fix
    var digits = 4
    var angle = Angle41.deg
    var sigmaReg = 11
    var modules: [String]

    /// Where the next digit goes: nil when not typing a number.
    var entry: String?
    /// False after ENTER↑ and CLX: the next number replaces X instead of lifting the stack.
    var stackLift = true
    var shift = false
    var message: String?
    var prompt: Prompt41?

    // Modes and program memory (see Program41.swift).
    var prgm = false
    var alphaMode = false
    var program: [Instr41] = []
    var pc = 0
    var returns: [Int] = []
    var running = false
    var pausing = false
    /// A number being typed into a program line, or text being typed into one.
    var progEntry: String?
    var progText: String?
    /// Set by BEEP and TONE; the model plays the sound and clears it.
    var beep = false
    /// USER-mode key assignments: key id (with an `s` prefix for the shifted position) to a function or label.
    var assignments: [String: String] = [:]
    /// A name waiting for the key it is to be assigned to.
    var assigning: String?
    var catalog: Catalog41?
    /// The outcome of the last test function; a false one skips the next program line.
    var testResult: Bool?

    init(model: Model41 = .cv41) {
        self.model = model
        modules = model.builtInModules
        regs = [Reg41](repeating: Reg41(), count: 20)
        flags[28] = true
        flags[29] = true
    }

    // MARK: Flags that mirror settings

    var userMode: Bool {
        get { flags[27] }
        set { flags[27] = newValue }
    }

    // MARK: Numbers

    /// Rounds to the ten significant digits the machine keeps; underflow becomes zero.
    static func r10(_ v: Double) -> Double {
        if v == 0 || !v.isFinite { return v }
        let r = Double(String(format: "%.9e", v)) ?? v
        return abs(r) < 1e-99 ? 0 : r
    }

    /// Checks a result for the machine's range and domain limits.
    func checked(_ v: Double) throws -> Double {
        if v.isNaN { throw Err41.data }
        if v.isInfinite || abs(v) >= 1e100 {
            if flags[24] { return v < 0 ? -9.999999999e99 : 9.999999999e99 }
            throw Err41.outOfRange
        }
        return Self.r10(v)
    }

    // MARK: Stack

    mutating func lift() {
        t = z; z = y; y = x
    }

    /// Puts a new number in X, lifting the stack unless lift is disabled.
    mutating func push(_ v: Double) {
        if stackLift { lift() }
        x = v
        stackLift = true
    }

    mutating func setX(_ v: Double) {
        x = v
        stackLift = true
    }

    mutating func binary(_ f: (Double, Double) throws -> Double) throws {
        let r = try checked(try f(y, x))
        lastX = x
        x = r; y = z; z = t
        stackLift = true
    }

    mutating func unary(_ f: (Double) throws -> Double) throws {
        let r = try checked(try f(x))
        lastX = x
        x = r
        stackLift = true
    }

    // MARK: Angles

    func toRadians(_ v: Double) -> Double {
        switch angle {
        case .deg: v * .pi / 180
        case .rad: v
        case .grad: v * .pi / 200
        }
    }

    func fromRadians(_ v: Double) -> Double {
        switch angle {
        case .deg: v * 180 / .pi
        case .rad: v
        case .grad: v * 200 / .pi
        }
    }

    // MARK: Registers

    /// Resolves an operand to a data register number or a stack letter.
    enum Ref { case data(Int), stack(Character) }

    func resolve(_ op: Operand?) throws -> Ref {
        switch op {
        case .reg(let n): return try dataRef(n)
        case .st(let s): return .stack(s.first ?? "X")
        case .ind(let n):
            let r = try readRef(try dataRef(n))
            if r.s != nil { throw Err41.alphaData }
            return try dataRef(Int(abs(r.n)))
        case .indSt(let s):
            let r = try readRef(.stack(s.first ?? "X"))
            return try dataRef(Int(abs(r.n)))
        default: throw Err41.nonexistent
        }
    }

    func dataRef(_ n: Int) throws -> Ref {
        guard n >= 0, n < regs.count else { throw Err41.nonexistent }
        return .data(n)
    }

    func readRef(_ ref: Ref) throws -> Reg41 {
        switch ref {
        case .data(let n): return regs[n]
        case .stack(let c):
            switch c {
            case "X": return Reg41(n: x)
            case "Y": return Reg41(n: y)
            case "Z": return Reg41(n: z)
            case "T": return Reg41(n: t)
            case "L": return Reg41(n: lastX)
            default: throw Err41.nonexistent
            }
        }
    }

    mutating func writeRef(_ ref: Ref, _ value: Reg41) throws {
        switch ref {
        case .data(let n): regs[n] = value
        case .stack(let c):
            if value.s != nil { throw Err41.alphaData }
            switch c {
            case "X": x = value.n
            case "Y": y = value.n
            case "Z": z = value.n
            case "T": t = value.n
            case "L": lastX = value.n
            default: throw Err41.nonexistent
            }
        }
    }

    mutating func resize(to size: Int) throws {
        guard size >= 0, size <= model.totalRegisters - programRegisters else { throw Err41.noRoom }
        if size > regs.count {
            regs += [Reg41](repeating: Reg41(), count: size - regs.count)
        } else {
            regs.removeLast(regs.count - size)
        }
    }

    /// Registers the program takes, at about seven bytes each.
    var programRegisters: Int {
        let bytes = program.reduce(0) { $0 + $1.bytes }
        return (bytes + 6) / 7
    }

    // MARK: Number entry

    /// Ends digit entry; X takes the typed value.
    mutating func finishEntry() {
        guard let e = entry else { return }
        entry = nil
        x = Self.r10(Self.parse(e))
        stackLift = true
    }

    static func parse(_ e: String) -> Double {
        var s = e
        if s.hasSuffix("E") { s.removeLast() }
        if s.hasSuffix("E-") { s.removeLast(2) }
        if s.hasPrefix(".") { s = "0" + s }
        if s.hasPrefix("-.") { s = "-0" + s.dropFirst() }
        return Double(s) ?? 0
    }

    enum EntryKey { case digit(Character), point, eex }

    /// Applies one key to a number being typed. Returns the new text, or the old if the key does nothing.
    static func editEntry(_ old: String?, _ key: EntryKey) -> String {
        var e = old ?? ""
        let hasE = e.contains("E")
        switch key {
        case .digit(let d):
            if hasE {
                // Exponent: two digits at most; a third pushes the first out.
                let parts = e.split(separator: "E", omittingEmptySubsequences: false)
                var exp = String(parts[1])
                let sign = exp.hasPrefix("-") ? "-" : ""
                exp = String(exp.drop { $0 == "-" })
                exp.append(d)
                if exp.count > 2 { exp.removeFirst() }
                return parts[0] + "E" + sign + exp
            }
            guard e.filter(\.isNumber).count < 10 else { return e }
            if e == "0" || e == "-0" { e.removeLast() }
            e.append(d)
        case .point:
            guard !e.contains("."), !hasE else { return e }
            if e.isEmpty || e == "-" { e += "0" }
            e.append(".")
        case .eex:
            guard !hasE else { return e }
            if e.isEmpty { e = "1" }
            e.append("E")
        }
        return e
    }

    static func flipSign(_ e: String) -> String {
        if let i = e.firstIndex(of: "E") {
            let mant = e[..<i]
            let exp = String(e[e.index(after: i)...])
            return mant + "E" + (exp.hasPrefix("-") ? String(exp.dropFirst()) : "-" + exp)
        }
        return e.hasPrefix("-") ? String(e.dropFirst()) : "-" + e
    }

    mutating func typeKey(_ key: EntryKey) {
        if entry == nil {
            if stackLift { lift() }
            x = 0
        }
        entry = Self.editEntry(entry, key)
        x = Self.parse(entry ?? "0")
    }

    mutating func typeChs() {
        guard let e = entry else {
            x = -x
            return
        }
        entry = Self.flipSign(e)
        x = Self.parse(entry ?? "0")
    }

    /// ← while typing deletes one character; otherwise it clears X.
    mutating func backspace() {
        if var e = entry {
            e.removeLast()
            if e.isEmpty || e == "-" {
                entry = nil
                x = 0
                stackLift = false
            } else {
                entry = e
                x = Self.parse(e)
            }
        } else {
            x = 0
            stackLift = false
        }
    }
}

enum DisplayFormat41: String, Codable { case fix, sci, eng }
enum Angle41: String, Codable { case deg, rad, grad }

// MARK: - Display formatting

extension Calculator41 {
    /// The decimal digits (ten, no dot) and decimal exponent of |v|, as rounded to ten places.
    private static func decompose(_ v: Double) -> (digits: [Int], exp: Int) {
        guard v != 0 else { return ([Int](repeating: 0, count: 10), 0) }
        let s = String(format: "%.9e", abs(v))
        let parts = s.split(separator: "e")
        let ds = parts[0].filter(\.isNumber).map { Int(String($0))! }
        return (ds, Int(parts[1])!)
    }

    /// Rounds a digit string half-up to `count` digits; may carry into a new leading digit.
    private static func round(_ ds: [Int], to count: Int) -> (digits: [Int], carried: Bool) {
        if count >= ds.count { return (ds + [Int](repeating: 0, count: count - ds.count), false) }
        var out = Array(ds.prefix(max(count, 0)))
        let up = ds[count] >= 5
        if up {
            var i = out.count - 1
            while i >= 0 {
                if out[i] == 9 { out[i] = 0; i -= 1 } else { out[i] += 1; break }
            }
            if i < 0 { return ([1] + out.dropLast(0), true) }
        }
        return (out, false)
    }

    static func group(_ intDigits: String, _ on: Bool, comma: Bool) -> String {
        guard on, intDigits.count > 3 else { return intDigits }
        let sep: Character = comma ? "." : ","
        var out = ""
        for (i, c) in intDigits.enumerated() {
            if i > 0, (intDigits.count - i) % 3 == 0 { out.append(sep) }
            out.append(c)
        }
        return out
    }

    /// The display text for a number: the 41's FIX, SCI and ENG formats. Fixed format gives way to
    /// scientific when the number won't fit.
    static func format(
        _ v: Double, _ fmt: DisplayFormat41, _ n: Int, grouping: Bool = true, commaRadix: Bool = false
    ) -> String {
        let point: Character = commaRadix ? "," : "."
        let sign = v < 0 ? "-" : ""
        if fmt == .fix {
            if v == 0 { return "0" + (n > 0 ? String(point) + String(repeating: "0", count: n) : String(point)) }
            let (ds, e0) = decompose(v)
            if e0 >= 10 { return sci(v, min(n, 7), eng: false, point: point) }
            // Ten digits is all the display holds, so fewer decimals show beside a big integer part.
            let decimals = min(n, max(10 - max(e0 + 1, 1), 0))
            let k = e0 + 1 + decimals
            var e = e0
            var digs: [Int] = []
            if k == 0 {
                if ds[0] >= 5 { digs = [1]; e = -decimals }
            } else if k > 0 {
                let r = round(ds, to: k)
                digs = r.digits
                if r.carried { e += 1 }
            }
            if e >= 10 { return sci(v, min(n, 7), eng: false, point: point) }
            var intPart = "0"
            var frac = ""
            if !digs.isEmpty {
                if e >= 0 {
                    intPart = digs.prefix(e + 1).map(String.init).joined()
                    frac = digs.dropFirst(e + 1).map(String.init).joined()
                } else {
                    frac = String(repeating: "0", count: -e - 1) + digs.map(String.init).joined()
                }
            }
            while frac.count < decimals { frac += "0" }
            frac = String(frac.prefix(decimals))
            var out = (digs.isEmpty ? "" : sign) + group(intPart, grouping, comma: commaRadix)
            if decimals > 0 { out += String(point) + frac } else if n == 0 { out += String(point) }
            return out
        }
        return sci(v, min(n, 7), eng: fmt == .eng, point: point)
    }

    /// Mantissa and a three-cell exponent: "1.2346 05", "1.2346-05". At most seven decimals fit.
    private static func sci(_ v: Double, _ n: Int, eng: Bool, point: Character) -> String {
        let sign = v < 0 ? "-" : ""
        if v == 0 {
            return "0" + (n > 0 ? String(point) + String(repeating: "0", count: n) : "") + " 00"
        }
        var (ds, exp) = decompose(v)
        let r = round(ds, to: n + 1)
        ds = r.digits
        if r.carried { exp += 1; ds = Array(ds.prefix(n + 1)) }
        var lead = 1
        if eng {
            let e3 = Int((Double(exp) / 3).rounded(.down)) * 3
            lead = exp - e3 + 1
            exp = e3
            // ENG n shows n+1 significant digits; re-round is already done at n+1.
        }
        var digitsText = ds.map(String.init).joined()
        while digitsText.count < lead { digitsText += "0" }
        let intPart = String(digitsText.prefix(lead))
        let frac = String(digitsText.dropFirst(lead))
        var mant = sign + intPart
        if !frac.isEmpty { mant += String(point) + frac } else if n == 0 && !eng { mant += String(point) }
        let es = exp < 0 ? "-" : " "
        return mant + es + String(format: "%02d", abs(exp))
    }

    func display(_ v: Double) -> String {
        Self.format(v, format, digits, grouping: flags[29], commaRadix: !flags[28])
    }
}

/// A CATALOG being browsed: 1 your labels, 2 module functions, 3 built-in functions.
struct Catalog41: Codable, Equatable {
    var kind: Int
    var index = 0
}
