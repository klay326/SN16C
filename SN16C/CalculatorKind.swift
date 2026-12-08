// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import SwiftUI

/// Which calculator the window shows. The choice is remembered between launches; an
/// empty value means the person hasn't chosen yet.
enum CalculatorKind: String, CaseIterable, Identifiable {
    case hp10c, hp11c, hp12c, hp15c, hp16c

    static let defaultsKey = "calculatorKind"

    var id: String { rawValue }

    var title: String {
        switch self {
        case .hp10c: "SN-10C — scientific"
        case .hp11c: "SN-11C — scientific"
        case .hp12c: "SN-12C — financial"
        case .hp15c: "SN-15C — advanced scientific"
        case .hp16c: "SN-16C — programmer"
        }
    }

    var sciVariant: SciVariant? {
        switch self {
        case .hp10c: .c10
        case .hp11c: .c11
        case .hp15c: .c15
        default: nil
        }
    }
}

/// The right-click menu's choice of calculator.
struct CalculatorKindPicker: View {
    @AppStorage(CalculatorKind.defaultsKey) private var kind = CalculatorKind.hp16c.rawValue

    var body: some View {
        Picker("Calculator", selection: $kind) {
            ForEach(CalculatorKind.allCases) { Text($0.title).tag($0.rawValue) }
        }
        .pickerStyle(.inline)
    }
}

/// Shows the calculator chosen in the Calculator menu or the right-click picker; the 16C at first launch.
struct RootCalculatorView: View {
    let model16: CalculatorModel
    let model12: Calculator12CModel
    let sciModels: SciModels
    @AppStorage(CalculatorKind.defaultsKey) private var kind = CalculatorKind.hp16c.rawValue

    var body: some View {
        switch CalculatorKind(rawValue: kind) {
        case nil, .hp16c: CalculatorView(model: model16)
        case .hp12c: Calculator12CView(model: model12)
        case .some(let k):
            if let variant = k.sciVariant { CalculatorSciView(model: sciModels.model(for: variant)) }
        }
    }
}

/// The menu bar's Calculator menu: ⌘1 to ⌘5 pick a calculator.
struct CalculatorCommands: Commands {
    @AppStorage(CalculatorKind.defaultsKey) private var kind = CalculatorKind.hp16c.rawValue

    var body: some Commands {
        CommandMenu("Calculator") {
            ForEach(Array(CalculatorKind.allCases.enumerated()), id: \.element.id) { index, option in
                Toggle(
                    option.title,
                    isOn: Binding(get: { kind == option.rawValue }, set: { _ in kind = option.rawValue })
                )
                .keyboardShortcut(KeyEquivalent(Character(String(index + 1))), modifiers: .command)
            }
        }
    }
}
