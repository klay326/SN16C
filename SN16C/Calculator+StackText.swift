// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

extension Calculator {
    /// A stack register's whole contents as plain text, in the current number format.
    /// Unlike the LCD it isn't cut to eight digits: Integer mode shows every digit
    /// followed by the base letter, and Floating Point mode shows the current FIX or
    /// scientific format.
    func stackText(_ value: UInt64) -> String {
        if floatMode {
            let cells = (DecimalFloat(word: value) ?? .zero)
                .cells(decimals: floatDecimals, scientific: scientific)
            var text = ""
            for cell in cells {
                text.append(cell.char)
                if cell.dot { text.append(marksSwapped == true ? "," : ".") }
                if cell.comma { text.append(marksSwapped == true ? "." : ",") }
            }
            return text.trimmingCharacters(in: .whitespaces)
        }
        let (negative, digits) = digitString(value, base)
        return (negative ? "-" : "") + digits + " " + String(base.indicator)
    }

    /// A register's bits, most significant first, in groups of four. A line holds eight
    /// groups (32 bits), so a 64-bit word takes two lines. In Floating Point mode the
    /// register is the 56-bit decimal word.
    func stackBinary(_ value: UInt64) -> [String] {
        let width = floatMode ? 56 : wordSize
        let bits = String(value & (width == 64 ? ~0 : (1 << UInt64(width)) - 1), radix: 2)
        let padded = String(repeating: "0", count: width - bits.count) + bits
        // Group from the right so a partial group sits at the left.
        var groups: [String] = []
        var end = padded.endIndex
        while end > padded.startIndex {
            let start = padded.index(end, offsetBy: -4, limitedBy: padded.startIndex) ?? padded.startIndex
            groups.insert(String(padded[start..<end]), at: 0)
            end = start
        }
        return stride(from: 0, to: groups.count, by: 8).map {
            groups[$0..<min($0 + 8, groups.count)].joined(separator: " ")
        }
    }
}
