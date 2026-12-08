// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

enum Key41Role { case normal, shift, enter, digit }

/// A key of the 41's 8-row keyboard: its legends and what it does plain, shifted and in ALPHA.
struct Key41Spec {
    let row: Int
    let col: Int
    let label: String
    /// The gold legend above the key.
    let shiftLabel: String?
    /// The character the key types in ALPHA mode.
    let alpha: String
    let plain: String
    let shifted: String?
    var role: Key41Role = .normal

    var id: String { "\(row)-\(col)" }
}

/// The 35 keys. The legends and the positions of the shifted functions are from memory of the
/// real machine and have not been checked against a handbook. The ON, USER, PRGM and ALPHA
/// switches are separate (ids `user`, `prgm`, `alpha`).
enum Layout41 {
    private static func k(
        _ r: Int, _ c: Int, _ label: String, _ shiftLabel: String? = nil, _ alpha: String = "",
        _ plain: String? = nil, _ shifted: String? = nil, role: Key41Role = .normal
    ) -> Key41Spec {
        Key41Spec(
            row: r, col: c, label: label, shiftLabel: shiftLabel, alpha: alpha, plain: plain ?? label,
            shifted: shifted, role: role)
    }

    static let keys: [Key41Spec] = [
        k(0, 0, "Σ+", "Σ−", "A", "Σ+", "Σ-"),
        k(0, 1, "1/x", "y^x", "B", "1/X", "Y^X"),
        k(0, 2, "√x", "x²", "C", "SQRT", "X^2"),
        k(0, 3, "LOG", "10^x", "D", "LOG", "10^X"),
        k(0, 4, "LN", "e^x", "E", "LN", "E^X"),

        k(1, 0, "x⇄y", "%", "F", "X<>Y", "%"),
        k(1, 1, "R↓", "%CH", "G", "RDN", "%CH"),
        k(1, 2, "SIN", "SIN⁻¹", "H", "SIN", "ASIN"),
        k(1, 3, "COS", "COS⁻¹", "I", "COS", "ACOS"),
        k(1, 4, "TAN", "TAN⁻¹", "J", "TAN", "ATAN"),

        k(2, 0, "", nil, "", "SHIFT", nil, role: .shift),
        k(2, 1, "XEQ", "ASN", "K", "XEQ", "ASN"),
        k(2, 2, "STO", "LBL", "L", "STO", "LBL"),
        k(2, 3, "RCL", "GTO", "M", "RCL", "GTO"),
        k(2, 4, "SST", "BST", "N", "SST", "BST"),

        k(3, 0, "ENTER↑", "CATALOG", "", "ENTER↑", "CATALOG", role: .enter),
        k(3, 2, "CHS", "ISG", "O", "CHS", "ISG"),
        k(3, 3, "EEX", "RTN", "P", "EEX", "RTN"),
        k(3, 4, "←", "CLA", "", "←", "CLA"),

        k(4, 1, "−", "x=y?", "Q", "-", "X=Y?", role: .normal),
        k(4, 2, "7", "SF", "R", "7", "SF", role: .digit),
        k(4, 3, "8", "CF", "S", "8", "CF", role: .digit),
        k(4, 4, "9", "FS?", "T", "9", "FS?", role: .digit),

        k(5, 1, "+", "x≤y?", "U", "+", "X≤Y?"),
        k(5, 2, "4", "BEEP", "V", "4", "BEEP", role: .digit),
        k(5, 3, "5", "P-R", "W", "5", "P-R", role: .digit),
        k(5, 4, "6", "R-P", "X", "6", "R-P", role: .digit),

        k(6, 1, "×", "x>y?", "Y", "×", "X>Y?"),
        k(6, 2, "1", "FIX", "Z", "1", "FIX", role: .digit),
        k(6, 3, "2", "SCI", "=", "2", "SCI", role: .digit),
        k(6, 4, "3", "ENG", "?", "3", "ENG", role: .digit),

        k(7, 1, "÷", "x=0?", ":", "÷", "X=0?"),
        k(7, 2, "0", "π", " ", "0", "PI", role: .digit),
        k(7, 3, "•", "LASTx", ",", "·", "LASTX", role: .digit),
        k(7, 4, "R/S", "PSE", " ", "R/S", "PSE"),
    ]

    static let byId: [String: Key41Spec] = Dictionary(uniqueKeysWithValues: keys.map { ($0.id, $0) })

    /// The key with this plain function name, for keyboard shortcuts and tests.
    static func id(forPlain name: String) -> String? {
        keys.first { $0.plain == name }?.id
    }

    /// The key whose alpha character is this one (first match).
    static func id(forAlpha ch: String) -> String? {
        keys.first { $0.alpha == ch }?.id
    }
}
