// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

/// Date arithmetic and bond pricing for the HP-12C. Dates are keyed as MM.DDYYYY, or
/// DD.MMYYYY in day-first mode, and are valid from 1582 to 4046.
enum Calendar12C {
    struct Date: Equatable {
        var year: Int, month: Int, day: Int
    }

    /// Days since 1970-01-01 in the proleptic Gregorian calendar.
    static func days(_ d: Date) -> Int {
        let y = d.year - (d.month <= 2 ? 1 : 0)
        let era = (y >= 0 ? y : y - 399) / 400
        let yoe = y - era * 400
        let doy = (153 * (d.month + (d.month > 2 ? -3 : 9)) + 2) / 5 + d.day - 1
        let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146_097 + doe - 719_468
    }

    static func date(fromDays n: Int) -> Date {
        let z = n + 719_468
        let era = (z >= 0 ? z : z - 146_096) / 146_097
        let doe = z - era * 146_097
        let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
        let mp = (5 * doy + 2) / 153
        let d = doy - (153 * mp + 2) / 5 + 1
        let m = mp < 10 ? mp + 3 : mp - 9
        return Date(year: yoe + era * 400 + (m <= 2 ? 1 : 0), month: m, day: d)
    }

    /// 1 for Monday through 7 for Sunday.
    static func weekday(_ n: Int) -> Int { (((n + 3) % 7) + 7) % 7 + 1 }

    static func daysInMonth(_ y: Int, _ m: Int) -> Int {
        let leap = (y % 4 == 0 && y % 100 != 0) || y % 400 == 0
        return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
    }

    static func parse(_ v: Double, dayFirst: Bool) -> Date? {
        guard v > 0 else { return nil }
        let text = String(format: "%.6f", v)
        let parts = text.split(separator: ".")
        guard parts.count == 2, let head = Int(parts[0]), let day2 = Int(parts[1].prefix(2)),
              let year = Int(parts[1].suffix(4)) else { return nil }
        let d = Date(year: year, month: dayFirst ? day2 : head, day: dayFirst ? head : day2)
        guard (1582...4046).contains(d.year), (1...12).contains(d.month),
              (1...daysInMonth(d.year, d.month)).contains(d.day) else { return nil }
        return d
    }

    static func encode(_ d: Date, dayFirst: Bool) -> Double {
        let head = dayFirst ? d.day : d.month
        let mid = dayFirst ? d.month : d.day
        return Double(head) + Double(mid) / 100 + Double(d.year) / 1_000_000
    }

    /// Days between dates on a 30-day-month, 360-day-year basis.
    static func days360(_ a: Date, _ b: Date) -> Int {
        let d1 = min(a.day, 30)
        let d2 = (b.day == 31 && d1 >= 30) ? 30 : b.day
        return 360 * (b.year - a.year) + 30 * (b.month - a.month) + (d2 - d1)
    }

    private static func addMonths(_ d: Date, _ months: Int) -> Date {
        let index = d.year * 12 + (d.month - 1) + months
        let y = index / 12, m = index % 12 + 1
        return Date(year: y, month: m, day: min(d.day, daysInMonth(y, m)))
    }

    // MARK: Bonds

    /// The coupon date `halves` half-years before maturity (month ends stay month ends).
    private static func couponDate(_ maturity: Date, _ halves: Int) -> Date {
        var d = addMonths(maturity, -6 * halves)
        if maturity.day == daysInMonth(maturity.year, maturity.month) { d.day = daysInMonth(d.year, d.month) }
        return d
    }

    /// Price per 100 of face (semi-annual coupons, actual/actual, redeemed at par) and accrued interest.
    static func price(settlement: Date, maturity: Date, yield: Double, coupon: Double) -> (price: Double, accrued: Double)? {
        guard days(settlement) < days(maturity) else { return nil }
        var n = 0
        var last = maturity
        while days(last) > days(settlement) {
            n += 1
            last = couponDate(maturity, n)
        }
        let e = Double(days(couponDate(maturity, n - 1)) - days(last))
        let accruedDays = Double(days(settlement) - days(last))
        let fraction = (e - accruedDays) / e
        let r = yield / 200
        let cp = coupon / 2
        let accrued = cp * accruedDays / e
        // In the last coupon period the discounting is simple.
        if n == 1 { return ((100 + cp) / (1 + fraction * r) - accrued, accrued) }
        var p = 100 / pow(1 + r, Double(n - 1) + fraction)
        for j in 1...n { p += cp / pow(1 + r, Double(j - 1) + fraction) }
        return (p - accrued, accrued)
    }

    /// Yield to maturity (percent) for a given clean price, by bisection.
    static func yield(settlement: Date, maturity: Date, price target: Double, coupon: Double) -> Double? {
        func f(_ y: Double) -> Double? {
            price(settlement: settlement, maturity: maturity, yield: y, coupon: coupon).map { $0.price - target }
        }
        var lo = -50.0, hi = 1000.0
        guard let flo = f(lo), let fhi = f(hi), flo.sign != fhi.sign else { return nil }
        var fl = flo
        for _ in 0..<200 {
            let mid = (lo + hi) / 2
            guard let fm = f(mid) else { return nil }
            if fm.sign == fl.sign { lo = mid; fl = fm } else { hi = mid }
        }
        return (lo + hi) / 2
    }
}
