// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

extension Calculator41 {
    /// The clock the Time module reads; tests replace it.
    nonisolated(unsafe) static var now: () -> Date = { Date() }
}

typealias ModuleFunction41 = (inout Calculator41, Operand?) throws -> Void

/// A plug-in module: a named set of extra functions, reached by name (XEQ ALPHA name ALPHA, or in
/// program lines). Modules are written from scratch here; none contains HP firmware.
struct Module41 {
    let name: String
    let functions: [String: ModuleFunction41]
}

/// The modules this app knows. A calculator keeps only the names of the ones plugged in.
enum Modules41 {
    static let all: [Module41] = [extended, time, math]

    static func function(named name: String, in plugged: [String]) -> ModuleFunction41? {
        for module in all where plugged.contains(module.name) {
            if let f = module.functions[name] { return f }
        }
        return nil
    }

    /// The Extended Functions: ALPHA-register handling. Built into the 41CX.
    static let extended = Module41(
        name: "Extended Functions",
        functions: [
            "ALENG": { c, _ in c.finishEntry(); c.push(Double(c.alpha.count)) },
            "ATOX": { c, _ in
                c.finishEntry()
                guard let first = c.alpha.first else { c.push(0); return }
                c.alpha.removeFirst()
                c.push(Double(first.asciiValue ?? 0))
            },
            "XTOA": { c, _ in
                guard c.x >= 0, c.x < 256 else { throw Err41.data }
                c.appendAlpha(String(UnicodeScalar(UInt8(c.x))))
            },
            "POSA": { c, _ in
                let needle = String(UnicodeScalar(UInt8(max(0, min(255, c.x)))))
                if let i = c.alpha.firstIndex(of: Character(needle)) {
                    c.setX(Double(c.alpha.distance(from: c.alpha.startIndex, to: i)))
                } else {
                    c.setX(-1)
                }
            },
            "ASHF": { c, _ in c.alpha = String(c.alpha.dropFirst(6)) },
            "AROT": { c, _ in
                guard !c.alpha.isEmpty else { return }
                let n = ((Int(c.x) % c.alpha.count) + c.alpha.count) % c.alpha.count
                c.alpha = String(c.alpha.dropFirst(n)) + String(c.alpha.prefix(n))
            },
            "ANUM": { c, _ in
                let digits = c.alpha.filter { "0123456789.-E".contains($0) }
                guard let v = Double(digits) else { throw Err41.data }
                c.push(Calculator41.r10(v))
            },
        ])

    /// A small Math Pac: the hyperbolic functions.
    static let math = Module41(
        name: "Math",
        functions: [
            "SINH": { c, _ in try c.unary { sinh($0) } },
            "COSH": { c, _ in try c.unary { cosh($0) } },
            "TANH": { c, _ in try c.unary { tanh($0) } },
            "ASINH": { c, _ in try c.unary { asinh($0) } },
            "ACOSH": { c, _ in
                try c.unary { v in
                    if v < 1 { throw Err41.data }
                    return acosh(v)
                }
            },
            "ATANH": { c, _ in
                try c.unary { v in
                    if abs(v) >= 1 { throw Err41.data }
                    return atanh(v)
                }
            },
        ])
}

// MARK: - Time module

extension Modules41 {
    private static let utc: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "UTC")!
        return c
    }()

    /// Day number of a calendar date (days since 1970-01-01).
    private static func dayNumber(_ y: Int, _ m: Int, _ d: Int) throws -> Int {
        guard let date = utc.date(from: DateComponents(year: y, month: m, day: d)) else { throw Err41.data }
        let comps = utc.dateComponents([.year, .month, .day], from: date)
        guard comps.year == y, comps.month == m, comps.day == d else { throw Err41.data }
        return Int((date.timeIntervalSince1970 / 86400).rounded(.down))
    }

    private static func date(fromDay n: Int) -> (y: Int, m: Int, d: Int) {
        let c = utc.dateComponents([.year, .month, .day], from: Date(timeIntervalSince1970: Double(n) * 86400))
        return (c.year ?? 1970, c.month ?? 1, c.day ?? 1)
    }

    /// MM.DDYYYY, or DD.MMYYYY when flag 31 is set.
    private static func encode(_ t: (y: Int, m: Int, d: Int), dmy: Bool) -> Double {
        let (a, b) = dmy ? (t.d, t.m) : (t.m, t.d)
        return Calculator41.r10(Double(a) + Double(b) / 100 + Double(t.y) / 1_000_000)
    }

    private static func decode(_ v: Double, dmy: Bool) throws -> (y: Int, m: Int, d: Int) {
        let a = Int(v.rounded(.towardZero))
        let rest = Calculator41.r10((v - Double(a)) * 100)
        let b = Int(rest.rounded(.towardZero))
        let y = Int(((rest - Double(b)) * 10000).rounded())
        return dmy ? (y, b, a) : (y, a, b)
    }

    private static func clock(_ x: Double) -> (h: Int, m: Int, s: Int) {
        let h = Int(x.rounded(.towardZero))
        let r = Calculator41.r10((x - Double(h)) * 100)
        let m = Int(r.rounded(.towardZero))
        let s = Int(((r - Double(m)) * 100).rounded())
        return (h, m, s)
    }

    /// The clock and calendar functions of the 41CX. Alarms and the stopwatch are not built.
    static let time = Module41(
        name: "Time",
        functions: [
            "TIME": { c, _ in
                let t = Calendar.current.dateComponents([.hour, .minute, .second], from: Calculator41.now())
                c.finishEntry()
                c.push(Calculator41.r10(
                    Double(t.hour ?? 0) + Double(t.minute ?? 0) / 100 + Double(t.second ?? 0) / 10000))
            },
            "DATE": { c, _ in
                let t = Calendar.current.dateComponents([.year, .month, .day], from: Calculator41.now())
                c.finishEntry()
                c.push(encode((t.year ?? 1970, t.month ?? 1, t.day ?? 1), dmy: c.flags[31]))
            },
            "MDY": { c, _ in c.flags[31] = false },
            "DMY": { c, _ in c.flags[31] = true },
            "DOW": { c, _ in
                let dmy = c.flags[31]
                try c.unary { v in
                    let t = try decode(v, dmy: dmy)
                    let n = try dayNumber(t.y, t.m, t.d)
                    return Double(((n + 4) % 7 + 7) % 7)     // 1970-01-01 was a Thursday; Sunday is 0
                }
            },
            "DATE+": { c, _ in
                let dmy = c.flags[31]
                try c.binary { a, b in
                    let t = try decode(a, dmy: dmy)
                    return encode(date(fromDay: try dayNumber(t.y, t.m, t.d) + Int(b.rounded(.towardZero))), dmy: dmy)
                }
            },
            "DDAYS": { c, _ in
                let dmy = c.flags[31]
                try c.binary { a, b in
                    let ta = try decode(a, dmy: dmy), tb = try decode(b, dmy: dmy)
                    return Double(try dayNumber(tb.y, tb.m, tb.d) - dayNumber(ta.y, ta.m, ta.d))
                }
            },
            "ADATE": { c, _ in
                let t = try decode(c.x, dmy: c.flags[31])
                c.appendAlpha(c.flags[31]
                    ? String(format: "%d/%02d/%04d", t.d, t.m, t.y)
                    : String(format: "%d/%02d/%04d", t.m, t.d, t.y))
            },
            "ATIME": { c, _ in
                let t = clock(c.x)
                let h12 = t.h % 12 == 0 ? 12 : t.h % 12
                c.appendAlpha(String(format: "%d:%02d:%02d %@", h12, t.m, t.s, t.h >= 12 ? "PM" : "AM"))
            },
            "ATIME24": { c, _ in
                let t = clock(c.x)
                c.appendAlpha(String(format: "%02d:%02d:%02d", t.h, t.m, t.s))
            },
        ])
}
