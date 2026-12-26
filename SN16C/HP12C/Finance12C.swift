// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

/// Time-value-of-money and cash-flow mathematics, written from the HP-12C Owner's
/// Handbook equations. Rates are percentages per period, as keyed into the i register.
enum Finance12C {
    enum Target { case n, i, pv, pmt, fv }

    /// Solves for one TVM register given the other four. `nil` means no solution
    /// (the machine's "Error 5").
    static func solve(
        _ target: Target, n: Double, i: Double, pv: Double, pmt: Double, fv: Double, begin: Bool,
        compoundOdd: Bool = false
    ) -> Double? {
        let s = begin ? 1.0 : 0.0
        let r = i / 100
        // A fractional n is an odd period before the first payment period.
        let whole = n.rounded(.towardZero)
        let odd = oddFactor(r, n - whole, compound: compoundOdd)
        switch target {
        case .i:
            return solveRate(n: n, pv: pv, pmt: pmt, fv: fv, s: s, compoundOdd: compoundOdd)
        case .n:
            if r == 0 {
                guard pmt != 0 else { return nil }
                return finite(-(pv + fv) / pmt)
            }
            let c = pmt * (1 + r * s) / r
            let ratio = (c - fv) / (c + pv)
            guard ratio > 0, 1 + r > 0, 1 + r != 1 else { return nil }
            return finite(log(ratio) / log(1 + r))
        case .pv:
            if r == 0 { return finite(-(fv + pmt * whole)) }
            let g = pow(1 + r, -whole)
            return finite(-(fv * g + pmt * (1 + r * s) * (1 - g) / r) / odd)
        case .fv:
            if r == 0 { return finite(-(pv + pmt * whole)) }
            let g = pow(1 + r, -whole)
            return finite(-(pv * odd + pmt * (1 + r * s) * (1 - g) / r) / g)
        case .pmt:
            if r == 0 {
                guard whole != 0 else { return nil }
                return finite(-(pv + fv) / whole)
            }
            let g = pow(1 + r, -whole)
            let annuity = (1 + r * s) * (1 - g) / r
            guard annuity != 0 else { return nil }
            return finite(-(pv * odd + fv * g) / annuity)
        }
    }

    private static func finite(_ x: Double) -> Double? { x.isFinite ? x : nil }

    /// The equation of value as a function of the rate (a fraction), zero at the answer.
    private static func balance(
        _ r: Double, n: Double, pv: Double, pmt: Double, fv: Double, s: Double, compoundOdd: Bool
    ) -> Double {
        let whole = n.rounded(.towardZero)
        if abs(r) < 1e-12 { return pv + pmt * whole + fv }
        let g = pow(1 + r, -whole)
        return pv * oddFactor(r, n - whole, compound: compoundOdd) + pmt * (1 + r * s) * (1 - g) / r + fv * g
    }

    /// How PV grows over an odd period of `frac` of a payment period.
    private static func oddFactor(_ r: Double, _ frac: Double, compound: Bool) -> Double {
        if frac == 0 { return 1 }
        return compound ? pow(1 + r, frac) : 1 + r * frac
    }

    /// Finds the root nearest zero: scan outwards for a sign change, then bisect.
    private static func solveRate(n: Double, pv: Double, pmt: Double, fv: Double, s: Double, compoundOdd: Bool) -> Double? {
        guard n > 0 else { return nil }
        func f(_ r: Double) -> Double { balance(r, n: n, pv: pv, pmt: pmt, fv: fv, s: s, compoundOdd: compoundOdd) }
        // Candidate rates in order of distance from zero: ±1e-9 … 1000 (geometric), plus -0.999.
        var grid: [Double] = [0]
        var step = 1e-7
        while step < 1000 {
            grid.append(step)
            grid.append(-step)
            step *= 1.12
        }
        var bestBracket: (lo: Double, hi: Double)?
        var points = grid.filter { $0 > -1 }.sorted()
        points.append(-0.9999)
        points.sort()
        var previous: (r: Double, v: Double)?
        var bestDistance = Double.infinity
        for r in points {
            let v = f(r)
            guard v.isFinite else { previous = nil; continue }
            if let p = previous {
                if v == 0 {
                    if abs(r) < bestDistance { bestDistance = abs(r); bestBracket = (r, r) }
                } else if p.v.sign != v.sign, p.v != 0 {
                    let distance = min(abs(p.r), abs(r))
                    if distance < bestDistance { bestDistance = distance; bestBracket = (p.r, r) }
                }
            }
            previous = (r, v)
        }
        guard var (lo, hi) = bestBracket else { return nil }
        if lo == hi { return lo * 100 }
        var flo = f(lo)
        for _ in 0..<200 {
            let mid = (lo + hi) / 2
            let fm = f(mid)
            if fm == 0 { lo = mid; hi = mid; break }
            if fm.sign == flo.sign { lo = mid; flo = fm } else { hi = mid }
        }
        return (lo + hi) / 2 * 100
    }

    // MARK: - Cash flows

    /// Net present value at `i` percent per period of `cf0` followed by flows, each
    /// repeated `count` times.
    static func npv(cf0: Double, flows: [(amount: Double, count: Int)], i: Double) -> Double {
        let r = i / 100
        var total = cf0
        var t = 0
        for flow in flows {
            for _ in 0..<flow.count {
                t += 1
                total += flow.amount / pow(1 + r, Double(t))
            }
        }
        // Binary rounding can leave a trace where the ten-digit machine gets exactly zero.
        let largest = flows.reduce(abs(cf0)) { max($0, abs($1.amount)) }
        return abs(total) <= largest * 1e-12 ? 0 : total
    }

    /// Internal rate of return in percent, or `nil` if there is none.
    static func irr(cf0: Double, flows: [(amount: Double, count: Int)]) -> Double? {
        func f(_ r: Double) -> Double { npv(cf0: cf0, flows: flows, i: r * 100) }
        var points: [Double] = [-0.9999]
        var r = -0.99
        while r < 10 { points.append(r); r += r < 0.5 ? 0.01 : 0.25 }
        var best: (lo: Double, hi: Double)?
        var bestDistance = Double.infinity
        for (a, b) in zip(points, points.dropFirst()) {
            let fa = f(a), fb = f(b)
            guard fa.isFinite, fb.isFinite else { continue }
            if fa == 0 { if abs(a) < bestDistance { bestDistance = abs(a); best = (a, a) } }
            else if fa.sign != fb.sign {
                let d = min(abs(a), abs(b))
                if d < bestDistance { bestDistance = d; best = (a, b) }
            }
        }
        guard var (lo, hi) = best else { return nil }
        if lo == hi { return lo * 100 }
        var flo = f(lo)
        for _ in 0..<200 {
            let mid = (lo + hi) / 2
            let fm = f(mid)
            if fm.sign == flo.sign { lo = mid; flo = fm } else { hi = mid }
        }
        return (lo + hi) / 2 * 100
    }

    // MARK: - Depreciation

    /// Straight line, sum-of-the-years'-digits and declining balance for year `year`.
    /// Returns depreciation and remaining depreciable value.
    static func depreciation(
        method: Int, cost: Double, salvage: Double, life: Double, year: Double, factor: Double
    ) -> (amount: Double, remaining: Double)? {
        guard life > 0, year >= 1 else { return nil }
        let base = cost - salvage
        switch method {
        case 0:  // SL
            let d = base / life
            return (d, base - d * year)
        case 1:  // SOYD
            let sum = life * (life + 1) / 2
            let d = base * (life - year + 1) / sum
            let before = year - 1
            let cumulative = base * (before * life - before * (before - 1) / 2) / sum
            return (d, base - cumulative - d)
        default:  // DB, factor is a percentage
            let rate = factor / 100 / life
            let before = cost * pow(1 - rate, year - 1)
            var d = before * rate
            // Depreciation stops at the salvage value.
            let floorValue = salvage
            if before - d < floorValue { d = max(0, before - floorValue) }
            return (d, before - d - salvage)
        }
    }
}
