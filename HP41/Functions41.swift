// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

/// What a function asks for after its name: a register, flag number, digit, and so on.
enum ArgKind: String, Codable {
    case none, reg, flag, digit, size, label, lines

    /// How many digit keys the argument takes.
    var digitCount: Int {
        switch self {
        case .reg, .flag, .label: 2
        case .digit: 1
        case .size, .lines: 3
        default: 0
        }
    }

    static func of(_ name: String) -> ArgKind {
        switch name {
        case "STO", "RCL", "ST+", "ST-", "ST*", "ST/", "X<>", "ISG", "DSE", "VIEW", "ASTO", "ARCL", "ΣREG":
            .reg
        case "SF", "CF", "FS?", "FS?C", "FC?", "FC?C": .flag
        case "FIX", "SCI", "ENG", "TONE", "CATALOG": .digit
        case "SIZE": .size
        case "DEL": .lines
        case "LBL", "GTO", "XEQ", "CLP", "ASN": .label
        default: .none
        }
    }
}

extension Calculator41 {
    /// Names the machine knows without a module.
    static let coreFunctions: Set<String> = [
        "+", "-", "×", "÷", "1/X", "SQRT", "X^2", "Y^X", "LOG", "10^X", "LN", "E^X", "E^X-1", "LN1+X",
        "ABS", "INT", "FRC", "SIGN", "MOD", "%", "%CH", "CHS", "PI", "SIN", "COS", "TAN", "ASIN", "ACOS",
        "ATAN", "P-R", "R-P", "HMS", "HR", "HMS+", "HMS-", "D-R", "R-D", "OCT", "DEC", "FACT", "RND",
        "STO", "RCL", "ST+", "ST-", "ST*", "ST/", "X<>Y", "X<>", "RDN", "R^", "ENTER↑", "CLX", "CLST",
        "CLRG", "CLΣ", "Σ+", "Σ-", "MEAN", "SDEV", "ΣREG", "LASTX", "DEG", "RAD", "GRAD", "FIX", "SCI",
        "ENG", "SF", "CF", "FS?", "FS?C", "FC?", "FC?C", "X=Y?", "X≠Y?", "X<Y?", "X≤Y?", "X>Y?", "X≥Y?",
        "X=0?", "X≠0?", "X<0?", "X≤0?", "X>0?", "X≥0?", "ISG", "DSE", "LBL", "GTO", "XEQ", "RTN", "STOP",
        "END", "PSE", "BEEP", "TONE", "SIZE", "VIEW", "AVIEW", "PROMPT", "ASTO", "ARCL", "AON", "AOFF",
        "CLA", "CLD", "DEL", "CLP", "#", "\"", "NOP",
    ]

    /// True when a program line using this function can be keyed in on this machine.
    func knows(_ name: String) -> Bool {
        Self.coreFunctions.contains(name) || Modules41.function(named: name, in: modules) != nil
    }

    /// Runs one function. Typing a number ends here too: any function ends digit entry first.
    mutating func execute(_ name: String, _ arg: Operand? = nil) throws {
        if name != "#" { finishEntry() }
        testResult = nil
        let ang = angle, fmt = format, dg = digits
        switch name {
        // Arithmetic
        case "+": try binary { $0 + $1 }
        case "-": try binary { $0 - $1 }
        case "×": try binary { $0 * $1 }
        case "÷": try binary { a, b in
            if b == 0 { throw Err41.data }
            return a / b
        }
        case "Y^X": try binary { a, b in
            if a == 0, b <= 0 { throw Err41.data }
            if a < 0, b != b.rounded() { throw Err41.data }
            return pow(a, b)
        }
        case "1/X": try unary { v in
            if v == 0 { throw Err41.data }
            return 1 / v
        }
        case "SQRT": try unary { v in
            if v < 0 { throw Err41.data }
            return v.squareRoot()
        }
        case "X^2": try unary { $0 * $0 }
        case "LOG": try unary { v in
            if v <= 0 { throw Err41.data }
            return log10(v)
        }
        case "LN": try unary { v in
            if v <= 0 { throw Err41.data }
            return log(v)
        }
        case "10^X": try unary { pow(10, $0) }
        case "E^X": try unary { exp($0) }
        case "E^X-1": try unary { expm1($0) }
        case "LN1+X": try unary { v in
            if v <= -1 { throw Err41.data }
            return log1p(v)
        }
        case "ABS": try unary { abs($0) }
        case "INT": try unary { $0.rounded(.towardZero) }
        case "FRC": try unary { $0 - $0.rounded(.towardZero) }
        case "SIGN": try unary { $0 >= 0 ? 1 : -1 }
        case "MOD": try binary { a, b in
            if b == 0 { throw Err41.data }
            return a - b * (a / b).rounded(.down)
        }
        case "%":
            let r = try checked(y * x / 100)
            lastX = x
            x = r
            stackLift = true
        case "%CH":
            if y == 0 { throw Err41.data }
            let r = try checked((x - y) / y * 100)
            lastX = x
            x = r
            stackLift = true
        case "CHS": x = -x
        case "PI": push(Self.r10(.pi))
        case "FACT": try unary { v in
            guard v >= 0, v == v.rounded(), v <= 69 else { throw Err41.data }
            return (1...max(Int(v), 1)).reduce(1.0) { $0 * Double($1) }
        }
        case "RND": try unary { Self.roundDisplayed($0, fmt, dg) }
        // Trigonometry
        case "SIN": try unary { sin(Self.toRad(angle: ang, $0)) }
        case "COS": try unary { cos(Self.toRad(angle: ang, $0)) }
        case "TAN": try unary { v in
            if abs(cos(Self.toRad(angle: ang, v))) < 1e-14 { throw Err41.data }
            return sin(Self.toRad(angle: ang, v)) / cos(Self.toRad(angle: ang, v))
        }
        case "ASIN": try unary { v in
            if abs(v) > 1 { throw Err41.data }
            return Self.fromRad(angle: ang, asin(v))
        }
        case "ACOS": try unary { v in
            if abs(v) > 1 { throw Err41.data }
            return Self.fromRad(angle: ang, acos(v))
        }
        case "ATAN": try unary { Self.fromRad(angle: ang, atan($0)) }
        case "D-R": try unary { $0 * .pi / 180 }
        case "R-D": try unary { $0 * 180 / .pi }
        case "P-R":
            let r = x, a = Self.toRad(angle: ang, y)
            let nx = try checked(r * cos(a)), ny = try checked(r * sin(a))
            lastX = x
            x = nx; y = ny
            stackLift = true
        case "R-P":
            let nr = try checked(hypot(x, y)), na = try checked(Self.fromRad(angle: ang, atan2(y, x)))
            lastX = x
            x = nr; y = na
            stackLift = true
        case "HR": try unary { Self.hmsToHours($0) }
        case "HMS": try unary { Self.hoursToHMS($0) }
        case "HMS+": try binary { Self.hoursToHMS(Self.hmsToHours($0) + Self.hmsToHours($1)) }
        case "HMS-": try binary { Self.hoursToHMS(Self.hmsToHours($0) - Self.hmsToHours($1)) }
        case "OCT": try unary { v in
            guard v >= 0, v == v.rounded(), v < 1e9 else { throw Err41.data }
            return Double(String(Int(v), radix: 8)) ?? 0
        }
        case "DEC": try unary { v in
            guard v >= 0, v == v.rounded(), let n = Int(String(Int(v)), radix: 8) else { throw Err41.data }
            return Double(n)
        }
        // Stack
        case "ENTER↑":
            lift()
            stackLift = false
        case "X<>Y": swap(&x, &y); stackLift = true
        case "RDN": (x, y, z, t) = (y, z, t, x); stackLift = true
        case "R^": (x, y, z, t) = (t, x, y, z); stackLift = true
        case "CLX": x = 0; stackLift = false
        case "CLST": x = 0; y = 0; z = 0; t = 0; stackLift = false
        case "LASTX": push(lastX)
        // Registers
        case "STO": try writeRef(try resolve(arg), Reg41(n: x))
        case "RCL":
            let r = try readRef(try resolve(arg))
            if r.s != nil { throw Err41.alphaData }
            push(r.n)
        case "ST+", "ST-", "ST*", "ST/":
            let ref = try resolve(arg)
            let r = try readRef(ref)
            if r.s != nil { throw Err41.alphaData }
            let v: Double
            switch name {
            case "ST+": v = r.n + x
            case "ST-": v = r.n - x
            case "ST*": v = r.n * x
            default:
                if x == 0 { throw Err41.data }
                v = r.n / x
            }
            try writeRef(ref, Reg41(n: try checked(v)))
        case "X<>":
            let ref = try resolve(arg)
            let r = try readRef(ref)
            if r.s != nil { throw Err41.alphaData }
            try writeRef(ref, Reg41(n: x))
            x = r.n
            stackLift = true
        case "CLRG": regs = [Reg41](repeating: Reg41(), count: regs.count)
        case "SIZE":
            guard case .reg(let n)? = arg else { throw Err41.nonexistent }
            try resize(to: n)
        case "ISG", "DSE":
            let ref = try resolve(arg)
            let r = try readRef(ref)
            if r.s != nil { throw Err41.alphaData }
            let (nv, skip) = Self.stepControl(r.n, up: name == "ISG")
            try writeRef(ref, Reg41(n: nv))
            testResult = !skip
        // Statistics
        case "CLΣ": try clearSigma()
        case "Σ+": try sigma(sign: 1)
        case "Σ-": try sigma(sign: -1)
        case "ΣREG":
            guard case .reg(let n)? = arg, n + 5 < regs.count else { throw Err41.nonexistent }
            sigmaReg = n
        case "MEAN":
            let s = try sigmaSums()
            if s.n == 0 { throw Err41.data }
            let mx = try checked(s.sx / s.n), my = try checked(s.sy / s.n)
            stackLift = true
            push(my); push(mx)
        case "SDEV":
            let s = try sigmaSums()
            if s.n < 2 { throw Err41.data }
            let vx = (s.sxx - s.sx * s.sx / s.n) / (s.n - 1)
            let vy = (s.syy - s.sy * s.sy / s.n) / (s.n - 1)
            let sx = try checked(max(vx, 0).squareRoot()), sy = try checked(max(vy, 0).squareRoot())
            stackLift = true
            push(sy); push(sx)
        // Modes
        case "DEG": angle = .deg
        case "RAD": angle = .rad
        case "GRAD": angle = .grad
        case "FIX", "SCI", "ENG":
            guard case .reg(let n)? = arg, n <= 9 else { throw Err41.nonexistent }
            format = name == "FIX" ? .fix : name == "SCI" ? .sci : .eng
            digits = n
        case "SF", "CF", "FS?", "FS?C", "FC?", "FC?C":
            guard case .reg(let n)? = arg, n < 56 else { throw Err41.nonexistent }
            let was = flags[n]
            switch name {
            case "SF": flags[n] = true
            case "CF": flags[n] = false
            case "FS?": testResult = was
            case "FS?C": testResult = was; flags[n] = false
            case "FC?": testResult = !was
            default: testResult = !was; flags[n] = false
            }
        case "X=Y?": testResult = x == y
        case "X≠Y?": testResult = x != y
        case "X<Y?": testResult = x < y
        case "X≤Y?": testResult = x <= y
        case "X>Y?": testResult = x > y
        case "X≥Y?": testResult = x >= y
        case "X=0?": testResult = x == 0
        case "X≠0?": testResult = x != 0
        case "X<0?": testResult = x < 0
        case "X≤0?": testResult = x <= 0
        case "X>0?": testResult = x > 0
        case "X≥0?": testResult = x >= 0
        // Alpha
        case "CLA": alpha = ""
        case "AON": alphaMode = true
        case "AOFF": alphaMode = false
        case "ASTO":
            let ref = try resolve(arg)
            try writeRef(ref, Reg41(n: 0, s: String(alpha.prefix(6))))
        case "ARCL":
            let r = try readRef(try resolve(arg))
            appendAlpha(r.s ?? display(r.n).trimmingCharacters(in: .whitespaces))
        case "VIEW":
            let ref = try resolve(arg)
            let r = try readRef(ref)
            var label = "X"
            switch ref {
            case .data(let n): label = String(format: "R%02d", n)
            case .stack(let c): label = String(c)
            }
            message = label + "=" + (r.s ?? display(r.n))
        case "AVIEW": message = String(alpha.suffix(24))
        case "PROMPT":
            message = String(alpha.suffix(24))
            running = false
        case "CLD": message = nil
        case "PSE": pausing = true
        case "BEEP", "TONE": beep = true
        case "NOP", "LBL", "END", "STOP", "RTN", "GTO", "XEQ": break
        case "#": break
        default:
            guard let fn = Modules41.function(named: name, in: modules) else { throw Err41.nonexistent }
            try fn(&self, arg)
        }
    }

    // MARK: Helpers

    static func toRad(angle: Angle41, _ v: Double) -> Double {
        switch angle {
        case .deg: v * .pi / 180
        case .rad: v
        case .grad: v * .pi / 200
        }
    }

    static func fromRad(angle: Angle41, _ v: Double) -> Double {
        switch angle {
        case .deg: v * 180 / .pi
        case .rad: v
        case .grad: v * 200 / .pi
        }
    }

    mutating func appendAlpha(_ text: String) {
        alpha = String((alpha + text).suffix(24))
    }

    /// RND: the value as the display shows it.
    static func roundDisplayed(_ v: Double, _ fmt: DisplayFormat41, _ n: Int) -> Double {
        let text = format(v, fmt, n, grouping: false)
        if fmt == .fix, abs(v) < 1e10 { return Double(text) ?? v }
        // Scientific text: mantissa, then a space or minus and two exponent digits.
        let mant = String(text.dropLast(3))
        let expText = String(text.suffix(3)).replacingOccurrences(of: " ", with: "")
        return Double(mant + "E" + expText) ?? v
    }

    static func hmsToHours(_ v: Double) -> Double {
        let sign: Double = v < 0 ? -1 : 1
        let a = abs(v)
        let h = a.rounded(.towardZero)
        let rest = Self.r10((a - h) * 100)
        let m = rest.rounded(.towardZero)
        let s = Self.r10((rest - m) * 100)
        return sign * (h + m / 60 + s / 3600)
    }

    static func hoursToHMS(_ v: Double) -> Double {
        let sign: Double = v < 0 ? -1 : 1
        let a = abs(v)
        var h = a.rounded(.towardZero)
        let mFull = (a - h) * 60
        var m = Self.r10(mFull).rounded(.towardZero)
        var s = Self.r10((mFull - m) * 60)
        if s >= 60 - 1e-9 { s = 0; m += 1 }
        if m >= 60 { m -= 60; h += 1 }
        return sign * Self.r10(h + m / 100 + s / 10000)
    }

    /// Steps an ISG/DSE control number ccccccc.fffii; returns the new value and whether to skip.
    static func stepControl(_ v: Double, up: Bool) -> (Double, Bool) {
        let c = Int(v.rounded(.towardZero))
        let frac = abs(v - Double(c))
        let packed = Int((frac * 100000).rounded())
        let final = packed / 100
        var inc = packed % 100
        if inc == 0 { inc = 1 }
        let nc = up ? c + inc : c - inc
        let nv = (nc >= 0 && !(v < 0 && nc == 0)) ? Double(nc) + frac : Double(nc) - frac
        let skip = up ? nc > final : nc <= final
        return (r10(nv), skip)
    }

    // MARK: Statistics registers

    struct Sums { var sx = 0.0, sxx = 0.0, sy = 0.0, syy = 0.0, sxy = 0.0, n = 0.0 }

    func sigmaSums() throws -> Sums {
        guard sigmaReg + 5 < regs.count else { throw Err41.nonexistent }
        let r = regs[sigmaReg...].prefix(6).map(\.n)
        return Sums(sx: r[0], sxx: r[1], sy: r[2], syy: r[3], sxy: r[4], n: r[5])
    }

    mutating func clearSigma() throws {
        guard sigmaReg + 5 < regs.count else { throw Err41.nonexistent }
        for i in 0..<6 { regs[sigmaReg + i] = Reg41() }
    }

    mutating func sigma(sign: Double) throws {
        var s = try sigmaSums()
        s.sx += sign * x; s.sxx += sign * x * x
        s.sy += sign * y; s.syy += sign * y * y
        s.sxy += sign * x * y; s.n += sign
        let vals = [s.sx, s.sxx, s.sy, s.syy, s.sxy, s.n]
        for (i, v) in vals.enumerated() { regs[sigmaReg + i] = Reg41(n: try checked(v)) }
        lastX = x
        x = s.n
        stackLift = false
    }
}
