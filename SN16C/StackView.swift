// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import SwiftUI

/// A second window listing the stack registers and LSTx, in decimal-calculator style on
/// the 16C's dark case, each with its bits beneath. Updates as the calculator changes.
struct StackView: View {
    let model: CalculatorModel

    private static let ink = Color(red: 0.11, green: 0.12, blue: 0.11)
    private static let dimInk = Color(red: 0.11, green: 0.12, blue: 0.11).opacity(0.62)
    private static let glass = LinearGradient(
        colors: [Color(red: 0.50, green: 0.54, blue: 0.48), Color(red: 0.55, green: 0.59, blue: 0.53)],
        startPoint: .top, endPoint: .bottom)

    var body: some View {
        let calc = model.calculator
        let rows: [(label: String, value: UInt64)] = [
            ("T", calc.t), ("Z", calc.z), ("Y", calc.y), ("X", calc.x), ("LSTx", calc.lastX),
        ]
        VStack(spacing: 10) {
            header(calc)
            VStack(spacing: 6) {
                ForEach(rows, id: \.label) { row in
                    register(row.label, row.value, calc)
                }
            }
        }
        .padding(14)
        .frame(width: 330)
        .background(RoundedRectangle(cornerRadius: 12).fill(Palette.body))
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color(white: 0.27), lineWidth: 1))
        .padding(1)
    }

    private func header(_ calc: Calculator) -> some View {
        HStack {
            Text("STACK")
                .font(.custom("Helvetica-Bold", size: 11))
                .kerning(1.2)
                .foregroundStyle(Palette.silverText)
            Spacer()
            Text(calc.floatMode ? "FLOAT" : "\(calc.wordSize)-BIT")
                .font(.custom("Helvetica-Bold", size: 10))
                .foregroundStyle(Palette.blue)
        }
        .padding(.horizontal, 2)
    }

    private func register(_ label: String, _ value: UInt64, _ calc: Calculator) -> some View {
        HStack(alignment: .top, spacing: 8) {
            Text(label)
                .font(.custom("Helvetica-Bold", size: 11))
                .foregroundStyle(Palette.gold)
                .frame(width: 34, alignment: .trailing)
                .padding(.top, 5)
            VStack(alignment: .trailing, spacing: 3) {
                Text(calc.stackText(value))
                    .font(.system(size: 15, weight: .medium, design: .monospaced))
                    .foregroundStyle(Self.ink)
                    .textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .trailing)
                ForEach(Array(calc.stackBinary(value).enumerated()), id: \.offset) { _, line in
                    Text(line)
                        .font(.system(size: 9.5, design: .monospaced))
                        .foregroundStyle(Self.dimInk)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .trailing)
                }
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 5)
            .background(RoundedRectangle(cornerRadius: 3).fill(Self.glass))
            .overlay(RoundedRectangle(cornerRadius: 3).strokeBorder(Color.black.opacity(0.7), lineWidth: 1))
        }
    }
}
