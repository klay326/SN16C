// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

/// Legends and grid position for one key. Legend strings use the markup of `KeyLayout`.
struct Key12Spec: Identifiable {
    let key: Key12
    let label: String
    let fLabel: String?
    let gLabel: String?
    let row: Int
    let col: Int

    var id: Key12 { key }

    var face: FaceKey {
        let role: FaceRole
        switch key {
        case .shiftF: role = .shiftF
        case .shiftG: role = .shiftG
        case .on: role = .on
        case .enter: role = .enter
        case .add, .subtract, .multiply, .divide: role = .op
        default: role = .normal
        }
        return FaceKey(id: key.rawValue, label: label, fLabel: fLabel, gLabel: gLabel, row: row, col: col, role: role)
    }

    init(_ key: Key12, _ label: String, f: String? = nil, g: String? = nil, row: Int, col: Int) {
        self.key = key
        self.label = label
        self.fLabel = f
        self.gLabel = g
        self.row = row
        self.col = col
    }
}

/// The HP-12C keyboard: four rows of ten, with a tall ENTER. Legends are from memory of
/// the real machine and not checked against one; the engine is the authority on what
/// each key does.
enum Layout12C {
    static let keys: [Key12Spec] = [
        Key12Spec(.n, "n", f: "AMORT", g: "12×", row: 0, col: 0),
        Key12Spec(.i, "i", f: "INT", g: "12÷", row: 0, col: 1),
        Key12Spec(.pv, "PV", f: "NPV", g: "CF[0]", row: 0, col: 2),
        Key12Spec(.pmt, "PMT", f: "RND", g: "CF[j]", row: 0, col: 3),
        Key12Spec(.fv, "FV", f: "IRR", g: "N[j]", row: 0, col: 4),
        Key12Spec(.chs, "CHS", g: "DATE", row: 0, col: 5),
        Key12Spec(.d7, "7", g: "BEG", row: 0, col: 6),
        Key12Spec(.d8, "8", g: "END", row: 0, col: 7),
        Key12Spec(.d9, "9", g: "MEM", row: 0, col: 8),
        Key12Spec(.divide, "÷", row: 0, col: 9),

        Key12Spec(.yx, "{y}^{x}", f: "PRICE", g: "√{x}", row: 1, col: 0),
        Key12Spec(.recip, "1/{x}", f: "YTM", g: "e^{x}", row: 1, col: 1),
        Key12Spec(.pctT, "%T", f: "SL", g: "LN", row: 1, col: 2),
        Key12Spec(.deltaPct, "Δ%", f: "SOYD", g: "FRAC", row: 1, col: 3),
        Key12Spec(.pct, "%", f: "DB", g: "INTG", row: 1, col: 4),
        Key12Spec(.eex, "EEX", g: "ΔDYS", row: 1, col: 5),
        Key12Spec(.d4, "4", g: "D.MY", row: 1, col: 6),
        Key12Spec(.d5, "5", g: "M.DY", row: 1, col: 7),
        Key12Spec(.d6, "6", g: "{x̄}w", row: 1, col: 8),
        Key12Spec(.multiply, "×", row: 1, col: 9),

        Key12Spec(.rs, "R/S", f: "P/R", g: "PSE", row: 2, col: 0),
        Key12Spec(.sst, "SST", f: "Σ", g: "BST", row: 2, col: 1),
        Key12Spec(.rollDown, "R↓", f: "PRGM", g: "GTO", row: 2, col: 2),
        Key12Spec(.swap, "{x}≷{y}", f: "FIN", g: "{x}≤{y}", row: 2, col: 3),
        Key12Spec(.clx, "CL{x}", f: "REG", g: "{x}=0", row: 2, col: 4),
        Key12Spec(.enter, "ENTER", f: "PREFIX", g: "LST{x}", row: 2, col: 5),
        Key12Spec(.d1, "1", g: "{x̂},r", row: 2, col: 6),
        Key12Spec(.d2, "2", g: "{ŷ},r", row: 2, col: 7),
        Key12Spec(.d3, "3", g: "n!", row: 2, col: 8),
        Key12Spec(.subtract, "−", row: 2, col: 9),

        Key12Spec(.on, "ON", row: 3, col: 0),
        Key12Spec(.shiftF, "f", row: 3, col: 1),
        Key12Spec(.shiftG, "g", row: 3, col: 2),
        Key12Spec(.sto, "STO", row: 3, col: 3),
        Key12Spec(.rcl, "RCL", row: 3, col: 4),
        Key12Spec(.d0, "0", g: "{x̄}", row: 3, col: 6),
        Key12Spec(.dot, "•", g: "{s}", row: 3, col: 7),
        Key12Spec(.sigma, "Σ+", g: "Σ−", row: 3, col: 8),
        Key12Spec(.add, "+", row: 3, col: 9),
    ]

    static let groups: [KeyGroup] = [
        KeyGroup(title: "CLEAR", row: 2, firstCol: 1, lastCol: 5, hasLabelsBelow: true)
    ]
}
