// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation
import Testing
@testable import SN16C

/// Expected values come from closed-form arithmetic worked independently of the engine
/// (the formulas in the HP-12C Owner's Handbook), not from a real calculator or the
/// handbook's printed examples.
struct Calculator12CTests {
    private static let names: [String: Key12] = [
        "n": .n, "i": .i, "PV": .pv, "PMT": .pmt, "FV": .fv, "CHS": .chs, "EEX": .eex,
        "yx": .yx, "1/x": .recip, "%T": .pctT, "D%": .deltaPct, "%": .pct,
        "ENTER": .enter, "SST": .sst, "CLX": .clx, "x<>y": .swap, "R": .rollDown,
        "f": .shiftF, "g": .shiftG, "STO": .sto, "RCL": .rcl, "S+": .sigma,
        "+": .add, "-": .subtract, "*": .multiply, "/": .divide, "ON": .on,
    ]

    /// Presses keys written as a script: numbers are keyed digit by digit, other words are key names.
    private func run(_ script: String, on calc: inout Calculator12C) {
        for word in script.split(separator: " ") {
            if let key = Self.names[String(word)] {
                calc.press(key)
            } else {
                for ch in word {
                    calc.press(ch == "." ? .dot : .digit(Int(String(ch))!))
                }
            }
        }
    }

    private func calc(_ script: String) -> Calculator12C {
        var c = Calculator12C()
        run(script, on: &c)
        return c
    }

    private func close(_ a: Double, _ b: Double, _ tolerance: Double = 1e-9) -> Bool {
        abs(a - b) <= tolerance * max(1, abs(b))
    }

    // MARK: Numbers and display

    @Test func roundsToTenDigits() {
        #expect(Num12.round10(0.1 + 0.2) == 0.3)
        #expect(Num12.round10(1.0 / 3) == 0.3333333333)
        #expect(Num12.round10(2.0 / 3) == 0.6666666667)
        #expect(Num12.round10(1e-120) == 0)
    }

    @Test func displayFixesDecimalsWithCommas() {
        var c = calc("1234567.891 ENTER")
        #expect(c.displayText == "1,234,567.89")
        run("f 0", on: &c)
        #expect(c.displayText == "1,234,568.")
        run("f 3", on: &c)
        #expect(c.displayText == "1,234,567.891")
        run("f 9", on: &c)  // too many digits for FIX 9: shown in scientific notation
        #expect(c.displayText.hasSuffix("06"))
    }

    @Test func displayRoundsHalfUpInDecimal() {
        #expect(calc("2.675 ENTER").displayText == "2.68")
        #expect(calc("2.675 CHS ENTER").displayText == "-2.68")
        #expect(calc("0.001 ENTER").displayText == "1.000000-03")
    }

    @Test func entryShowsKeyedDigits() {
        #expect(calc("1234.5").displayText == "1,234.5")
        #expect(calc("0").displayText == "0")
        #expect(calc(".5").displayText == "0.5")
        #expect(calc("12 CHS").displayText == "-12")
        let e = calc("1 EEX 3 ENTER")
        #expect(e.x == 1000)
        #expect(calc("2.5 EEX 2 CHS ENTER").x == 0.025)
    }

    @Test func largeNumbersUseScientificNotation() {
        let c = calc("1 EEX 12 ENTER")
        #expect(c.displayText == "1.000000 12")
        #expect(calc("1 EEX 5 CHS ENTER").displayText == "1.000000-05")
    }

    // MARK: Stack

    @Test func fourLevelStackAndLift() {
        let c = calc("1 ENTER 2 ENTER 3 ENTER 4")
        #expect([c.liveX, c.y, c.z, c.t] == [4, 3, 2, 1])
        let d = calc("1 ENTER 2 ENTER 3 ENTER 4 ENTER 5")
        #expect([d.liveX, d.y, d.z, d.t] == [5, 4, 3, 2])  // 1 fell off the top
    }

    @Test func arithmeticDropsStackAndDuplicatesT() {
        let c = calc("1 ENTER 2 ENTER 3 ENTER 4 + ")
        #expect([c.x, c.y, c.z, c.t] == [7, 2, 1, 1])
        #expect(calc("10 ENTER 4 -").x == 6)
        #expect(calc("10 ENTER 4 /").x == 2.5)
        #expect(calc("6 ENTER 7 *").x == 42)
        #expect(calc("5 ENTER 6 +").x == 11)  // digit entry after ENTER overwrites X, not lifts
    }

    @Test func chainCalculation() {
        // (3 + 4) × (5 + 6) = 77
        #expect(calc("3 ENTER 4 + 5 ENTER 6 + *").x == 77)
        #expect(calc("0.1 ENTER 0.2 +").displayText == "0.30")
    }

    @Test func swapRollAndLastX() {
        let c = calc("1 ENTER 2 ENTER 3 ENTER 4 x<>y")
        #expect([c.x, c.y] == [3, 4])
        let r = calc("1 ENTER 2 ENTER 3 ENTER 4 R")
        #expect([r.x, r.y, r.z, r.t] == [3, 2, 1, 4])
        var l = calc("7 ENTER 3 -")
        #expect(l.lastX == 3)
        run("g ENTER", on: &l)  // LSTx
        #expect(l.x == 3)
        #expect(l.y == 4)
    }

    @Test func clearXDisablesLift() {
        let c = calc("5 ENTER 6 CLX 7 +")
        #expect(c.x == 12)
    }

    @Test func changeSign() {
        #expect(calc("5 ENTER CHS").x == -5)
        #expect(calc("5 CHS CHS ENTER").x == 5)
    }

    // MARK: Math functions

    @Test func mathFunctions() {
        #expect(calc("2 ENTER 10 yx").x == 1024)
        #expect(calc("4 1/x").x == 0.25)
        #expect(calc("16 g yx").x == 4)
        #expect(calc("1 g 1/x").x == 2.718281828)
        #expect(close(calc("2.718281828 g %T").x, 1, 1e-9))
        #expect(calc("5 g 3").x == 120)
        #expect(calc("0 g 3").x == 1)
        #expect(calc("12.75 CHS g %").x == -12)
        #expect(close(calc("12.75 CHS g D%").x, -0.75))
        #expect(calc("12.75 g D%").x == 0.75)
    }

    @Test func roundAndPowerEdgeCases() {
        #expect(calc("2.675 f PMT").x == 2.68)
        #expect(calc("2 CHS ENTER 0.5 yx").error == 0)
        #expect(calc("0 ENTER 0 yx").error == 0)
        #expect(calc("2 ENTER 3 CHS yx").x == 0.125)
    }

    @Test func errorsClearOnAnyKey() {
        var c = calc("1 ENTER 0 /")
        #expect(c.displayText == "Error 0")
        c.press(.d5)  // clears the error and does nothing else
        #expect(c.error == nil)
        #expect(c.displayText == "0.00")  // X is left as it was
        #expect(calc("0 1/x").error == 0)
        #expect(calc("1 CHS g yx").error == 0)
        #expect(calc("0 g %T").error == 0)
        #expect(calc("1 EEX 99 ENTER 10 *").error == 0)
        #expect(calc("70 g 3").error == 0)
    }

    // MARK: Percent

    @Test func percentKeepsY() {
        let c = calc("200 ENTER 15 %")
        #expect(c.x == 30)
        #expect(c.y == 200)
        #expect(c.lastX == 15)
        #expect(calc("200 ENTER 15 % +").x == 230)
        #expect(calc("200 ENTER 15 % -").x == 170)
    }

    @Test func percentDifferenceAndPercentOfTotal() {
        let c = calc("40 ENTER 50 D%")
        #expect(c.x == 25)
        #expect(c.y == 40)
        #expect(calc("50 ENTER 40 D%").x == -20)
        #expect(calc("50 ENTER 20 %T").x == 40)
        #expect(calc("0 ENTER 5 D%").error == 0)
    }

    // MARK: Storage

    @Test func storeAndRecall() {
        var c = calc("42 STO 5")
        run("CLX RCL 5", on: &c)
        #expect(c.x == 42)
        run("7 STO . 3 CLX RCL . 3", on: &c)
        #expect(c.x == 7)
        #expect(c.registers[13] == 7)
        run("RCL 5 RCL 5", on: &c)
        #expect(c.x == 42 && c.y == 42)
    }

    @Test func storeArithmetic() {
        var c = calc("10 STO 1 5 STO + 1 3 STO * 1 2 STO / 1 4 STO - 1")
        #expect(c.registers[1] == 18.5)  // ((10 + 5) × 3 ÷ 2) − 4
        run("RCL 1", on: &c)
        #expect(c.x == 18.5)
        #expect(calc("0 STO / 1").error == 0)
    }

    @Test func recallLiftsStack() {
        let c = calc("9 STO 0 1 ENTER 2 RCL 0")
        #expect([c.x, c.y, c.z] == [9, 2, 1])
    }

    // MARK: Time value of money

    @Test func tvmPaymentOfMortgage() {
        let c = calc("360 n 8.5 g i")  // 12÷ is on the i key's g legend
        #expect(close(c.i, 0.7083333333))
        var d = calc("360 n 8.5 g i 100000 PV")
        run("PMT", on: &d)
        #expect(d.displayText == "-768.91")
        #expect(close(d.x, -768.9134836, 1e-9))
        run("100000 CHS PV PMT", on: &d)
        #expect(close(d.x, 768.9134836, 1e-9))
    }

    @Test func tvmFutureValueOfSavings() {
        var c = calc("120 n 5 g i 100 CHS PMT")
        run("FV", on: &c)
        #expect(close(c.x, 15528.22794, 1e-9))
        #expect(c.displayText == "15,528.23")
    }

    @Test func tvmNRoundsUp() {
        var c = calc("1000 CHS PV 2000 FV 1 i")
        run("n", on: &c)
        #expect(c.x == 70)  // 69.66 periods rounds up to 70
    }

    @Test func tvmPresentValueAndInterestRate() {
        var c = calc("10 n 6 i 100 PMT")
        run("PV", on: &c)
        // PV of ten 100 payments at 6%: 100 × (1 − 1.06⁻¹⁰) / 0.06 = 736.0087
        #expect(close(c.x, -736.0087051, 1e-9))
        var d = calc("360 n 100000 PV 768.91 CHS PMT")
        run("i", on: &d)
        #expect(close(d.x, 0.7083, 1e-3))
        // Zero interest.
        var z = calc("12 n 0 i 1200 CHS PV")
        run("PMT", on: &z)
        #expect(z.x == 100)
    }

    @Test func tvmBeginMode() {
        var end = calc("12 n 1 i 1000 PV")
        run("PMT", on: &end)
        var begin = calc("g 7 12 n 1 i 1000 PV")
        run("PMT", on: &begin)
        #expect(begin.begin)
        #expect(close(begin.x, end.x / 1.01, 1e-9))
        run("g 8", on: &begin)
        #expect(!begin.begin)
    }

    @Test func tvmWithNoSolution() {
        #expect(calc("0 n 5 i 100 PV PMT").error == 5)
        #expect(calc("10 n 100 PV 100 PMT i").error == 5)  // all payments in one direction
    }

    @Test func twelveTimesAndDivide() {
        var c = calc("30 g n")
        #expect(c.n == 360)
        #expect(c.x == 360)
        run("9 g i", on: &c)
        #expect(c.i == 0.75)
    }

    @Test func clearFinancialRegisters() {
        var c = calc("360 n 5 i 100 PV")
        run("f x<>y", on: &c)
        #expect(c.n == 0 && c.i == 0 && c.pv == 0)
    }

    // MARK: Cash flows

    @Test func netPresentValueAndIRR() {
        var c = calc("1000 CHS g PV 300 g PMT 400 g PMT 500 g PMT 10 i")
        run("f PV", on: &c)
        #expect(close(c.x, -21.0368144, 1e-8))
        run("f FV", on: &c)
        #expect(close(c.x, 8.896339469, 1e-8))
    }

    @Test func repeatedCashFlows() {
        // 100 at the end of each of 3 periods, 5%.
        var c = calc("0 g PV 100 g PMT 3 g FV 5 i")
        run("f PV", on: &c)
        #expect(close(c.x, 272.3248, 1e-6))
        #expect(calc("100 g PMT f FV").error == 7)  // no negative flow: no IRR
    }

    // MARK: Statistics

    @Test func summationAndMean() {
        var c = calc("2 ENTER 1 S+")
        #expect(c.x == 1)  // count
        run("4 ENTER 2 S+ 5 ENTER 3 S+ 9 ENTER 4 S+", on: &c)
        #expect(c.x == 4)
        #expect(c.registers[2] == 10)  // Σx
        #expect(c.registers[4] == 20)  // Σy
        #expect(c.registers[6] == 61)  // Σxy = 2 + 8 + 15 + 36
        run("g 0", on: &c)  // x̄ in X, ȳ in Y
        #expect(c.x == 2.5 && c.y == 5)
        run("g .", on: &c)  // sample standard deviations
        #expect(close(c.x, 1.2909944487, 1e-9))
        #expect(close(c.y, 2.943920289, 1e-9))
    }

    @Test func linearEstimate() {
        // Points (1,2) (2,4) (3,6): y = 2x, r = 1.
        var c = calc("2 ENTER 1 S+ 4 ENTER 2 S+ 6 ENTER 3 S+")
        run("5 g 2", on: &c)
        #expect(close(c.x, 10, 1e-9))
        #expect(close(c.y, 1, 1e-9))
    }

    @Test func summationRemoval() {
        var c = calc("2 ENTER 1 S+ 4 ENTER 2 S+")
        run("4 ENTER 2 g S+", on: &c)
        #expect(c.registers[1] == 1)
        run("f SST", on: &c)  // CLEAR Σ
        #expect(c.registers[1...6].allSatisfy { $0 == 0 })
        #expect(calc("g 0").error == 2)
    }

    // MARK: Amortization and depreciation

    @Test func amortizationOfFirstPayment() {
        var c = calc("360 n 8.5 g i 100000 PV PMT")
        run("1 f n", on: &c)
        #expect(c.displayText == "-708.33")
        run("x<>y", on: &c)
        #expect(c.displayText == "-60.58")
        run("RCL PV", on: &c)
        #expect(c.displayText == "99,939.42")
    }

    @Test func amortizationOfSeveralPayments() {
        var c = calc("360 n 8.5 g i 100000 PV PMT")
        run("12 f n", on: &c)
        // The interest of a year is the sum of twelve rounded monthly amounts.
        #expect(c.x < -8000 && c.x > -8500)
        #expect(close(c.x + c.y, 12 * -768.91, 1e-6))
        #expect(c.z == 12)
    }

    @Test func depreciation() {
        // Cost 10,000, salvage 1,000, life 5 years, year 2.
        var sl = calc("5 n 10000 PV 1000 FV 2")
        run("f %T", on: &sl)
        #expect(sl.x == 1800 && sl.y == 5400)
        var soyd = calc("5 n 10000 PV 1000 FV 2")
        run("f D%", on: &soyd)
        #expect(soyd.x == 2400 && soyd.y == 3600)
        var db = calc("5 n 200 i 10000 PV 1000 FV 2")
        run("f %", on: &db)
        #expect(db.x == 2400 && db.y == 2600)
    }

    // MARK: Dates, bonds, simple interest

    @Test func daysBetweenDates() {
        let c = calc("1.012000 ENTER 1.012001 g EEX")
        #expect(c.x == 366)  // 2000 was a leap year
        #expect(c.y == 360)  // on a 30/360 basis
        #expect(calc("12.312000 ENTER 1.012001 g EEX").x == 1)
        #expect(calc("2.302000 ENTER 3.012000 g EEX").error == 8)  // no such date
    }

    @Test func dateArithmeticAndWeekday() {
        let c = calc("11.252004 ENTER 90 g CHS")
        #expect(close(c.x, 2.232005))
        #expect(c.dateWeekday == 3)  // Wednesday
        #expect(c.displayText.hasSuffix("3"))
        let d = calc("g 4 25.112004 ENTER 90 g CHS")  // day first
        #expect(close(d.x, 23.022005))
        #expect(d.dayFirst)
        var m = calc("g 4 g 5")
        #expect(!m.dayFirst)
        m.press(.d1)
        #expect(m.dateWeekday == nil)
    }

    @Test func calendarRoundTrip() {
        for n in stride(from: -100_000, through: 700_000, by: 9_973) {
            #expect(Calendar12C.days(Calendar12C.date(fromDays: n)) == n)
        }
        #expect(Calendar12C.weekday(Calendar12C.days(.init(year: 2004, month: 12, day: 25))) == 6)
    }

    @Test func bondPriceAndYield() {
        let par = calc("5 i 5 PMT 1.012020 ENTER 1.012025 f yx")
        #expect(close(par.x, 100, 1e-8))
        #expect(par.y == 0)
        let discount = calc("6 i 5 PMT 1.012020 ENTER 1.012025 f yx")
        #expect(close(discount.x, 95.73489858, 1e-8))
        let ytm = calc("95.73489858 PV 5 PMT 1.012020 ENTER 1.012025 f 1/x")
        #expect(close(ytm.x, 6, 1e-6))
    }

    @Test func simpleInterest() {
        let c = calc("60 n 7 i 450 CHS PV f i")
        #expect(close(c.x, 5.25))
        #expect(c.y == 450)
        #expect(close(c.z, 5.178082192))
    }

    // MARK: Prefix and power

    @Test func prefixKeysAndAnnunciators() {
        var c = Calculator12C()
        c.press(.shiftF)
        #expect(c.lcd.f && !c.lcd.g)
        c.press(.shiftG)
        #expect(!c.lcd.f && c.lcd.g)
        c.press(.d5)  // g 5 is not assigned: ignored, and the prefix is cleared
        #expect(!c.lcd.g)
    }

    @Test func onKeyBlanksDisplay() {
        var c = calc("5 ENTER")
        c.press(.on)
        #expect(c.lcd == LCD())
        c.press(.on)
        #expect(c.x == 5)
    }

    @Test func stateRoundTripsThroughCodable() throws {
        let c = calc("360 n 8.5 g i 100000 PV PMT 42 STO 3 0 g PV 5 g PMT")
        let data = try JSONEncoder().encode(c)
        #expect(try JSONDecoder().decode(Calculator12C.self, from: data) == c)
    }

    // MARK: - Examples and rules from the HP 12C user's guide

    @Test func storesACalculatedValueInAFinancialRegister() {
        #expect(calc("100000 ENTER 2 / PV").pv == 50000)
        #expect(calc("30 ENTER 12 * n").n == 360)
        var c = calc("8.5 ENTER 12 / i 360 n 100000 PV PMT")
        #expect(c.displayText == "-768.91")
        run("RCL PV FV", on: &c)  // a recalled value is stored, not computed
        #expect(c.fv == 100000)
    }

    @Test func weightedMeanExample() {
        #expect(calc("1.16 ENTER 15 S+ 1.24 ENTER 7 S+ 1.2 ENTER 10 S+ 1.18 ENTER 17 S+ g 6").displayText == "1.19")
    }

    @Test func simpleInterestLeavesThePrincipalInY() {
        var c = calc("60 n 7 i 450 CHS PV f i")
        #expect(c.displayText == "5.25")
        run("+", on: &c)
        #expect(c.displayText == "455.25")
        var d = calc("60 n 7 i 450 CHS PV f i R x<>y")
        #expect(d.displayText == "5.18")
        run("+", on: &d)
        #expect(d.displayText == "455.18")
    }

    @Test func treasuryBondUsesActualDays() {
        var c = calc("8.25 i 6.75 PMT 4.282004 ENTER 6.042018 f yx")
        #expect(c.displayText == "87.62")
        run("+", on: &c)
        #expect(c.displayText == "90.31")
    }

    @Test func oddPeriod() {
        let c = calc("STO EEX 16 ENTER 30 / 36 + n 15 g i 4500 PV PMT")
        #expect(c.compoundOdd == true)
        #expect(c.displayText == "-157.03")
    }

    @Test func keepsTheFinancialRegistersUpToDate() {
        #expect(calc("360 n 8.5 g i 100000 PV PMT 0 n 12 f n RCL n").x == 12)
        #expect(calc("100 CHS g PV 121 g PMT 10 i f PV").pv == 10)
        #expect(calc("100 CHS g PV 110 g PMT f FV").i == 10)
        let c = calc("100 CHS g PV 500 g PMT 1000 CHS g PV 1100 g PMT 10 i f PV")
        #expect(c.x == 0 && c.n == 1)
    }

    @Test func roundsNDownUnderTheThreshold() {
        #expect(calc("8.5 g i 100000 PV 768.91348 CHS PMT n").x == 360)
        #expect(calc("8.5 g i 100000 PV 768.91 CHS PMT n").x == 361)
    }

    @Test func estimatesXFromY() {
        #expect(calc("2 ENTER 1 S+ 4 ENTER 2 S+ 10 g 1").x == 5)
    }
}
