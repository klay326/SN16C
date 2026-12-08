// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import XCTest
@testable import KA41

/// Time module, CATALOG and ASN. Dates are worked out by hand (2026-12-08 is a Tuesday).
final class Calculator41ExtraTests: XCTestCase {
    private func press(_ c: inout Calculator41, _ n: String) {
        if n == "alpha" || n == "user" || n == "prgm" {
            c.pressKey(id: n)
        } else if n.hasPrefix("@"), let id = Layout41.id(forAlpha: String(n.dropFirst())) {
            c.pressKey(id: id)
        } else if let id = Layout41.id(forPlain: n) {
            c.pressKey(id: id)
        } else if let spec = Layout41.keys.first(where: { $0.shifted == n }) {
            c.pressKey(id: Layout41.id(forPlain: "SHIFT")!)
            c.pressKey(id: spec.id)
        } else {
            for ch in n { c.pressKey(id: Layout41.id(forPlain: ch == "." ? "·" : String(ch))!) }
        }
    }

    private func keys(_ c: inout Calculator41, _ names: String...) { for n in names { press(&c, n) } }

    override func setUp() {
        var comps = DateComponents(year: 2026, month: 12, day: 8, hour: 21, minute: 5, second: 30)
        comps.timeZone = TimeZone.current
        let fixed = Calendar.current.date(from: comps)!
        Calculator41.now = { fixed }
    }

    override func tearDown() { Calculator41.now = { Date() } }

    func testTimeAndDate() throws {
        var c = Calculator41(model: .cx41)
        try c.execute("TIME")
        XCTAssertEqual(c.x, 21.0530)
        try c.execute("DATE")
        XCTAssertEqual(c.x, 12.082026)
        try c.execute("DMY")
        try c.execute("DATE")
        XCTAssertEqual(c.x, 8.122026)
        try c.execute("MDY")
        XCTAssertFalse(c.flags[31])
    }

    func testDayOfWeekAndDateArithmetic() throws {
        var c = Calculator41(model: .cx41)
        c.x = 12.082026
        try c.execute("DOW")
        XCTAssertEqual(c.x, 2)                         // Tuesday
        c.y = 12.312026; c.x = 1
        try c.execute("DATE+")
        XCTAssertEqual(c.x, 1.012027)
        c.y = 1.012026; c.x = 1.012027
        try c.execute("DDAYS")
        XCTAssertEqual(c.x, 365)
        c.y = 3.012024; c.x = 3.012025               // across a leap day
        try c.execute("DDAYS")
        XCTAssertEqual(c.x, 365)
        c.x = 2.302026
        XCTAssertThrowsError(try c.execute("DOW"))     // no 30 February
    }

    func testAlphaDateAndTime() throws {
        var c = Calculator41(model: .cx41)
        c.x = 12.082026
        try c.execute("ADATE")
        XCTAssertEqual(c.alpha, "12/08/2026")
        c.alpha = ""
        c.x = 21.0530
        try c.execute("ATIME")
        XCTAssertEqual(c.alpha, "9:05:30 PM")
        c.alpha = ""
        try c.execute("ATIME24")
        XCTAssertEqual(c.alpha, "21:05:30")
    }

    func testTimeIsBuiltIntoTheCXOnly() {
        var cv = Calculator41(model: .cv41)
        XCTAssertThrowsError(try cv.execute("TIME"))
        cv.modules.append("Time")
        XCTAssertNoThrow(try cv.execute("TIME"))
    }

    func testCatalogOneListsLabelsAndRunsOne() {
        var c = Calculator41(model: .cv41)
        c.program = [
            Instr41("LBL", .label("ONE")), Instr41("#", text: "1"), Instr41("RTN"), Instr41("END"),
            Instr41("LBL", .label("TWO")), Instr41("#", text: "2"), Instr41("RTN"), Instr41("END"),
            Instr41("LBL", .label("05")),
        ]
        keys(&c, "CATALOG", "1")
        XCTAssertEqual(c.displayText, "\"ONE")
        keys(&c, "SST")
        XCTAssertEqual(c.displayText, "\"TWO")
        keys(&c, "R/S")
        XCTAssertNil(c.catalog)
        c.runToEnd()
        XCTAssertEqual(c.x, 2)
        keys(&c, "CATALOG", "1", "SST", "SST")
        XCTAssertEqual(c.displayText, "END OF CAT")
    }

    func testCatalogTwoAndThreeAndExit() {
        var c = Calculator41(model: .cx41)
        keys(&c, "CATALOG", "2")
        XCTAssertEqual(c.displayText, "ADATE")
        keys(&c, "←")
        XCTAssertNil(c.catalog)
        keys(&c, "CATALOG", "3")
        XCTAssertTrue(c.catalogItems(3).contains("SQRT"))
        keys(&c, "←", "CATALOG", "4")
        XCTAssertEqual(c.displayText, "NONEXISTENT")
    }

    func testCatalogRunsAFunction() {
        var c = Calculator41(model: .cx41)
        c.alpha = "XYZ"
        keys(&c, "CATALOG", "2", "R/S")                // first entry is ADATE: needs a valid date in X
        XCTAssertNil(c.catalog)
    }

    func testAsnAssignsAFunctionToAKeyInUserMode() {
        var c = Calculator41(model: .cv41)
        keys(&c, "ASN", "alpha", "@S", "@Q", "@R", "@T", "alpha")
        XCTAssertEqual(c.displayText, "ASN SQRT")
        c.pressKey(id: "7-4")                          // R/S key
        XCTAssertEqual(c.assignments["7-4"], "SQRT")
        XCTAssertNil(c.assigning)
        keys(&c, "16", "user")
        c.pressKey(id: "7-4")
        XCTAssertEqual(c.x, 4)
    }

    func testAsnToShiftedPositionAndLabelTarget() {
        var c = Calculator41(model: .cv41)
        c.program = [Instr41("LBL", .label("SUM")), Instr41("#", text: "99"), Instr41("RTN")]
        keys(&c, "ASN", "alpha", "@S", "@U", "@M", "alpha")
        c.pressKey(id: Layout41.id(forPlain: "SHIFT")!)
        c.pressKey(id: "7-2")                          // shifted 0 key
        XCTAssertEqual(c.assignments["s7-2"], "SUM")
        keys(&c, "user")
        c.pressKey(id: Layout41.id(forPlain: "SHIFT")!)
        c.pressKey(id: "7-2")
        c.runToEnd()
        XCTAssertEqual(c.x, 99)
    }

    func testAsnIsNotProgrammable() {
        var c = Calculator41(model: .cv41)
        c.prgm = true
        keys(&c, "ASN", "alpha", "@A", "alpha")
        XCTAssertTrue(c.program.isEmpty)
        XCTAssertNil(c.assigning)
    }
}
