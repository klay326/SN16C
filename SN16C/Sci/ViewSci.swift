// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import SwiftUI

/// A scientific Voyager (10C, 11C or 15C) in the shared face.
struct CalculatorSciView: View {
    let model: CalculatorSciModel

    var body: some View {
        VoyagerFace(
            lcd: model.calculator.lcd,
            badge: model.variant.badge,
            keys: LayoutSci.keys.map { $0.face(hiding: model.variant) },
            groups: [],
            shortcut: { Self.shortcut($0) },
            press: { model.press(id: $0) })
    }

    private static func shortcut(_ press: KeyPress) -> String? {
        switch press.key {
        case .return: return CalculatorSciModel.id(for: .enter)
        case .delete: return CalculatorSciModel.id(for: .clx)
        default: break
        }
        let action: SciAction?
        switch press.characters.lowercased() {
        case "0", "1", "2", "3", "4", "5", "6", "7", "8", "9":
            action = .digit(Int(press.characters)!)
        case ".": action = .dot
        case "+": action = .add
        case "-": action = .sub
        case "*": action = .mul
        case "/": action = .div
        case "f": action = .shiftF
        case "g": action = .shiftG
        case "s": action = .sto
        case "r": action = .rcl
        case "c": action = .chs
        case "e": action = .eex
        case "x": action = .swap
        default: action = nil
        }
        return action.flatMap(CalculatorSciModel.id(for:))
    }
}
