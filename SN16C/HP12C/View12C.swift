// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import SwiftUI

/// The HP-12C: the shared Voyager face with the 12C's keys.
struct Calculator12CView: View {
    let model: Calculator12CModel

    var body: some View {
        VoyagerFace(
            lcd: model.calculator.lcd,
            begin: model.calculator.isOn && model.calculator.begin,
            dayFirst: model.calculator.isOn && model.calculator.dayFirst,
            badge: "12C",
            keys: Layout12C.keys.map(\.face),
            groups: Layout12C.groups,
            shortcut: { Self.key(for: $0)?.rawValue },
            press: { id in if let key = Key12(rawValue: id) { model.press(key) } })
    }

    /// Mac keyboard shortcuts.
    private static func key(for press: KeyPress) -> Key12? {
        switch press.key {
        case .return: return .enter
        case .delete: return .clx
        default: break
        }
        switch press.characters.lowercased() {
        case "0": return .d0
        case "1": return .d1
        case "2": return .d2
        case "3": return .d3
        case "4": return .d4
        case "5": return .d5
        case "6": return .d6
        case "7": return .d7
        case "8": return .d8
        case "9": return .d9
        case ".": return .dot
        case "+": return .add
        case "-": return .subtract
        case "*": return .multiply
        case "/": return .divide
        case "%": return .pct
        case "f": return .shiftF
        case "g": return .shiftG
        case "n": return .n
        case "i": return .i
        case "v": return .pv
        case "p": return .pmt
        case "u": return .fv
        case "c": return .chs
        case "e": return .eex
        case "s": return .sto
        case "r": return .rcl
        case "x": return .swap
        default: return nil
        }
    }
}
