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

struct StackTextTests {
    @Test func hexShowsEveryDigitAndBase() {
        var calc = Calculator()
        calc.wordSize = 32
        calc.x = 0xBEEF_CAFE
        #expect(calc.stackText(calc.x) == "BEEFCAFE h")
        #expect(calc.stackText(0) == "0 h")
    }

    @Test func decimalShowsSign() {
        var calc = Calculator()
        calc.base = .dec
        #expect(calc.stackText(0xFFFF) == "-1 d")
        #expect(calc.stackText(42) == "42 d")
    }

    @Test func binaryGroupsInNibbles() {
        var calc = Calculator()
        #expect(calc.stackBinary(0xBEEF) == ["1011 1110 1110 1111"])
        calc.wordSize = 6
        #expect(calc.stackBinary(0b101101) == ["10 1101"])
        calc.wordSize = 64
        #expect(calc.stackBinary(~0).count == 2)
        #expect(calc.stackBinary(1).last == "0000 0000 0000 0000 0000 0000 0000 0001")
    }

    @Test func floatModeUsesDisplayFormat() {
        var calc = Calculator()
        calc.floatMode = true
        calc.floatDecimals = 2
        let text = calc.stackText(0)
        #expect(text.hasPrefix("0"))
        #expect(!text.contains(" h"))
    }
}
