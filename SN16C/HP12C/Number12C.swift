// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

/// Numbers on the HP-12C: ten significant digits and a two-digit exponent.
///
/// Values are held as `Double` and rounded to ten significant digits after every
/// operation. That reproduces what the display and storage registers keep, but not the
/// real machine's longer internal working precision, so the last digit of a long
/// calculation can differ.
enum Num12 {
    /// Largest magnitude the machine holds (9.999999999 × 10⁹⁹).
    static let largest = 9.999999999e99

    static func round10(_ x: Double) -> Double {
        guard x.isFinite else { return x }
        if x == 0 || abs(x) < 1e-99 { return 0 }
        return Double(String(format: "%.9e", x)) ?? x
    }

    /// True if the value can't be held (overflow or not a number).
    static func overflows(_ x: Double) -> Bool { !x.isFinite || abs(x) > largest }
}

extension Num12 {
    /// Rounds half away from zero to `places` decimal places, the way the display rounds.
    static func roundToDecimals(_ x: Double, _ places: Int) -> Double {
        guard x.isFinite, x != 0 else { return x }
        guard var d = decimal(x) else { return x }
        var r = Decimal()
        NSDecimalRound(&r, &d, places, .plain)
        return NSDecimalNumber(decimal: r).doubleValue
    }

    /// The ten-digit value as an exact decimal, free of binary representation error.
    static func decimal(_ x: Double) -> Decimal? {
        Decimal(string: String(format: "%.9e", x), locale: Locale(identifier: "en_US_POSIX"))
    }

    /// Plain digits of |x| rounded half away from zero to `places` decimals,
    /// as `(integer digits, fraction digits)`.
    static func fixedDigits(_ x: Double, places: Int) -> (integer: String, fraction: String) {
        guard var d = decimal(abs(x)) else { return ("0", String(repeating: "0", count: places)) }
        var r = Decimal()
        NSDecimalRound(&r, &d, places, .plain)
        let text = NSDecimalNumber(decimal: r).description(withLocale: Locale(identifier: "en_US_POSIX"))
        let parts = text.split(separator: ".", omittingEmptySubsequences: false)
        let integer = String(parts[0])
        var fraction = parts.count > 1 ? String(parts[1]) : ""
        while fraction.count < places { fraction += "0" }
        return (integer.isEmpty ? "0" : integer, fraction)
    }
}
