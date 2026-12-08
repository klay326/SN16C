// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

typealias ModuleFunction41 = (inout Calculator41, Operand?) throws -> Void

/// A plug-in module: a named set of extra functions, reached by name (XEQ ALPHA name ALPHA, or in
/// program lines). Modules are written from scratch here; none contains HP firmware.
struct Module41 {
    let name: String
    let functions: [String: ModuleFunction41]
}

/// The modules this app knows. A calculator keeps only the names of the ones plugged in.
enum Modules41 {
    static let all: [Module41] = [extended, math]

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
