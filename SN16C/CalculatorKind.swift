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
    case hp10c, hp11c, hp12c, hp15c, hp16c, hp41c, hp41cv, hp41cx

    static let defaultsKey = "calculatorKind"

    var id: String { rawValue }

    var title: String {
        switch self {
        case .hp10c: "SN-10C — scientific"
        case .hp11c: "SN-11C — scientific"
        case .hp12c: "SN-12C — financial"
        case .hp15c: "SN-15C — advanced scientific"
        case .hp16c: "SN-16C — programmer"
        case .hp41c: "SN-41C — alphanumeric"
        case .hp41cv: "SN-41CV — alphanumeric, more memory"
        case .hp41cx: "SN-41CX — extended functions"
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

    var model41: Model41? {
        switch self {
        case .hp41c: .c41
        case .hp41cv: .cv41
        case .hp41cx: .cx41
        default: nil
        }
    }
}

/// The right-click menu's choice of calculator.
struct CalculatorKindPicker: View {
    @AppStorage(CalculatorKind.defaultsKey) private var kind = ""

    var body: some View {
        Picker("Calculator", selection: $kind) {
            ForEach(CalculatorKind.allCases) { Text($0.title).tag($0.rawValue) }
        }
        .pickerStyle(.inline)
        Button("Show the Chooser Again") { kind = "" }
    }
}

/// Shows the calculator chosen in `CalculatorKindPicker`, or the chooser on first launch.
struct RootCalculatorView: View {
    let model16: CalculatorModel
    let model12: Calculator12CModel
    let sciModels: SciModels
    let models41: Models41
    @AppStorage(CalculatorKind.defaultsKey) private var kind = ""

    var body: some View {
        switch CalculatorKind(rawValue: kind) {
        case nil: CalculatorChooserView()
        case .hp16c: CalculatorView(model: model16)
        case .hp12c: Calculator12CView(model: model12)
        case .some(let k):
            if let variant = k.sciVariant {
                CalculatorSciView(model: sciModels.model(for: variant))
            } else if let kind41 = k.model41 {
                Calculator41View(model: models41.model(for: kind41))
            }
        }
    }
}

/// First-launch screen: pick which Voyager to use. It can be brought back from the right-click menu.
struct CalculatorChooserView: View {
    @AppStorage(CalculatorKind.defaultsKey) private var kind = ""

    var body: some View {
        VStack(spacing: 14) {
            Text("Choose a calculator")
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(Palette.legend)
            ForEach(CalculatorKind.allCases) { option in
                Button { kind = option.rawValue } label: {
                    Text(option.title)
                        .font(.system(size: 15, weight: .medium))
                        .foregroundStyle(Palette.legend)
                        .frame(width: 300, height: 38)
                        .background(RoundedRectangle(cornerRadius: 6).fill(Color(white: 0.2)))
                        .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(Palette.gold.opacity(0.6)))
                }
                .buttonStyle(.plain)
            }
            Text("You can change this later: right-click the calculator.")
                .font(.system(size: 11))
                .foregroundStyle(Palette.silverText)
        }
        .padding(36)
        .background(RoundedRectangle(cornerRadius: 12).fill(Palette.body))
        .gesture(WindowDragGesture())
    }
}
