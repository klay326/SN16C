// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------


import SwiftUI

enum Palette {
    static let panel = Color(red: 0.115, green: 0.115, blue: 0.12)
    static let gold = Color(red: 0.91, green: 0.66, blue: 0.22)
    static let blue = Color(red: 0.22, green: 0.62, blue: 0.90)
    static let legend = Color(white: 0.91)
    static let silverText = Color(red: 0.74, green: 0.74, blue: 0.77)

    static let body = LinearGradient(
        colors: [Color(white: 0.13), Color(white: 0.075), Color(white: 0.05)],
        startPoint: .top, endPoint: .bottom)
    /// Polished metal trim, lit unevenly along its length.
    static let silver = LinearGradient(
        colors: [
            Color(white: 0.62), Color(white: 0.88), Color(white: 0.70),
            Color(white: 0.92), Color(white: 0.66),
        ],
        startPoint: .leading, endPoint: .trailing)
}

/// Brushed aluminium: a soft vertical gradient under fine horizontal streaks.
struct BrushedMetal: View {
    var body: some View {
        Canvas { context, size in
            let bounds = CGRect(origin: .zero, size: size)
            context.fill(
                Path(bounds),
                with: .linearGradient(
                    Gradient(stops: [
                        .init(color: Color(white: 0.86), location: 0),
                        .init(color: Color(white: 0.74), location: 0.35),
                        .init(color: Color(white: 0.80), location: 0.6),
                        .init(color: Color(white: 0.66), location: 1),
                    ]),
                    startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))

            // A fixed seed keeps the grain identical on every redraw.
            var seed: UInt64 = 0x16C
            func random() -> CGFloat {
                seed = seed &* 6364136223846793005 &+ 1442695040888963407
                return CGFloat(seed >> 33) / CGFloat(1 << 31)
            }
            var y: CGFloat = 0
            while y < size.height {
                let start = random() < 0.7 ? 0 : random() * size.width
                let length = random() < 0.7 ? size.width : random() * size.width
                let streak = CGRect(x: start, y: y, width: length, height: 0.5)
                let shade: Color = random() < 0.5 ? .white : .black
                context.fill(Path(streak), with: .color(shade.opacity(0.03 + random() * 0.07)))
                y += 0.5
            }
        }
    }
}

/// Corner badge: an "sn" roundel on a silver panel above the model number.
struct Badge: View {
    var model = "16C"
    /// The roundel's lettering.
    var mark = "sn"

    private static let panel = LinearGradient(
        colors: [Color(white: 0.60), Color(white: 0.90), Color(white: 0.72), Color(white: 0.86)],
        startPoint: .topLeading, endPoint: .bottomTrailing)
    private static let lettering = LinearGradient(
        colors: [Color(white: 0.98), Color(white: 0.70)], startPoint: .top, endPoint: .bottom)

    var body: some View {
        VStack(spacing: 3) {
            ZStack {
                RoundedRectangle(cornerRadius: 4).fill(Self.panel)
                Circle()
                    .fill(Color(white: 0.07))
                    .padding(2)
                Text(mark)
                    .font(.custom("HelveticaNeue-BoldItalic", size: 21))
                    .foregroundStyle(Self.lettering)
                    .offset(y: -1.5)
            }
            .frame(height: 34)
            ZStack {
                RoundedRectangle(cornerRadius: 4).fill(Self.panel)
                Text(model)
                    .font(.system(size: 17, weight: .black).width(.expanded))
                    .foregroundStyle(Color(white: 0.07))
            }
            .frame(height: 22)
        }
        .padding(4)
        .frame(width: 66)
        .background(RoundedRectangle(cornerRadius: 7).fill(Color(white: 0.05)))
        .overlay(RoundedRectangle(cornerRadius: 7).strokeBorder(Color(white: 0.35), lineWidth: 0.5))
        .shadow(color: .black.opacity(0.35), radius: 1, y: 1)
    }
}
