// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import SwiftUI

/// The 41's display: twelve 14-segment character cells with a point, comma or colon after each,
/// over a row of annunciators. Drawn from scratch; the segment shapes are approximations, not
/// measurements of the real glass.
struct AlphaLCDView: View {
    let lcd: Lcd41

    static let cellCount = 12
    private static let pitch: CGFloat = 25
    private static let cellWidth: CGFloat = 15
    private static let cellHeight: CGFloat = 26
    private static let left: CGFloat = 14
    private static let top: CGFloat = 12
    private static let stroke: CGFloat = 2.6
    private static let slant: CGFloat = 0.1

    static let size = CGSize(width: left * 2 + pitch * CGFloat(cellCount) - 6, height: 62)

    private static let ink = Color(red: 0.11, green: 0.12, blue: 0.11)
    private static let ghost = Color(red: 0.11, green: 0.12, blue: 0.11).opacity(0.045)
    private static let glass = LinearGradient(
        colors: [
            Color(red: 0.50, green: 0.54, blue: 0.48), Color(red: 0.54, green: 0.58, blue: 0.52),
            Color(red: 0.55, green: 0.59, blue: 0.53),
        ],
        startPoint: .top, endPoint: .bottom)

    // Segments: a top, b upper right, c lower right, d bottom, e lower left, f upper left,
    // g left middle, G right middle, h/i/j the three upper spokes, k/l/m the three lower.
    private static let table: [Character: String] = [
        "0": "abcdef", "1": "bc", "2": "abdegG", "3": "abcdgG", "4": "bcfgG", "5": "acdfgG",
        "6": "acdefgG", "7": "abc", "8": "abcdefgG", "9": "abcdfgG",
        "A": "abcefgG", "B": "abcdilG", "C": "adef", "D": "abcdil", "E": "adefgG", "F": "aefgG",
        "G": "acdefG", "H": "bcefgG", "I": "adil", "J": "bcde", "K": "efgjm", "L": "def",
        "M": "bcefhj", "N": "bcefhm", "O": "abcdef", "P": "abefgG", "Q": "abcdefm", "R": "abefgGm",
        "S": "acdfgG", "T": "ail", "U": "bcdef", "V": "efjk", "W": "bcefkm", "X": "hjkm",
        "Y": "hjl", "Z": "adjk",
        "-": "gG", "+": "gGil", "*": "ghijklmG", "/": "jk", "=": "dgG", "<": "jm", ">": "hk",
        "?": "abGl", "_": "d", "(": "adef", ")": "abcd", "[": "adef", "]": "abcd", "'": "i",
        "\"": "bi", "!": "il", "%": "fcgGjk", "$": "acdfgGil", "#": "bcdgGil", "&": "adeghm",
        "@": "abdegGi", "^": "hj", "↑": "ihj", "Σ": "adhk", "÷": "gGil", "×": "hjkm", "°": "abfg",
        "π": "abfil", "√": "bcjk", "≠": "gGjk", "≤": "gdjm", "≥": "gdhk", "⊢": "efgil",
    ]

    private static func points(_ name: Character) -> (CGPoint, CGPoint) {
        let w = cellWidth, h = cellHeight, mx = w / 2, my = h / 2
        let t = stroke / 2
        switch name {
        case "a": return (CGPoint(x: t + 1, y: t), CGPoint(x: w - t - 1, y: t))
        case "b": return (CGPoint(x: w - t, y: t + 1.5), CGPoint(x: w - t, y: my - 1.5))
        case "c": return (CGPoint(x: w - t, y: my + 1.5), CGPoint(x: w - t, y: h - t - 1.5))
        case "d": return (CGPoint(x: t + 1, y: h - t), CGPoint(x: w - t - 1, y: h - t))
        case "e": return (CGPoint(x: t, y: my + 1.5), CGPoint(x: t, y: h - t - 1.5))
        case "f": return (CGPoint(x: t, y: t + 1.5), CGPoint(x: t, y: my - 1.5))
        case "g": return (CGPoint(x: t + 1, y: my), CGPoint(x: mx - 1.5, y: my))
        case "G": return (CGPoint(x: mx + 1.5, y: my), CGPoint(x: w - t - 1, y: my))
        case "h": return (CGPoint(x: t + 2.5, y: t + 3), CGPoint(x: mx - 2, y: my - 3))
        case "i": return (CGPoint(x: mx, y: t + 2.5), CGPoint(x: mx, y: my - 2.5))
        case "j": return (CGPoint(x: w - t - 2.5, y: t + 3), CGPoint(x: mx + 2, y: my - 3))
        case "k": return (CGPoint(x: t + 2.5, y: h - t - 3), CGPoint(x: mx - 2, y: my + 3))
        case "l": return (CGPoint(x: mx, y: my + 2.5), CGPoint(x: mx, y: h - t - 2.5))
        default: return (CGPoint(x: w - t - 2.5, y: h - t - 3), CGPoint(x: mx + 2, y: my + 3))  // m
        }
    }

    /// The path of one segment in a cell whose top-left is the origin, leaning to the right.
    private static func segment(_ name: Character) -> Path {
        let (p, q) = points(name)
        func lean(_ pt: CGPoint) -> CGPoint { CGPoint(x: pt.x + (cellHeight - pt.y) * slant, y: pt.y) }
        var path = Path()
        path.move(to: lean(p))
        path.addLine(to: lean(q))
        return path
    }

    private static let allSegments = Array("abcdefgGhijklm")
    private static let segmentPaths: [Character: Path] = Dictionary(
        uniqueKeysWithValues: allSegments.map { ($0, segment($0)) })

    /// Which segments a character lights.
    static func segments(for ch: Character) -> String {
        table[Character(String(ch).uppercased())] ?? ""
    }

    private var annunciators: [(String, Bool, CGFloat)] {
        [
            ("USER", lcd.user, 0), ("GRAD", lcd.grad, 40), ("RAD", lcd.rad, 78), ("SHIFT", lcd.shift, 108),
            ("0", lcd.flags[0], 160), ("1", lcd.flags[1], 176), ("2", lcd.flags[2], 192),
            ("3", lcd.flags[3], 208), ("4", lcd.flags[4], 224), ("PRGM", lcd.prgm, 244),
            ("ALPHA", lcd.alpha, 280),
        ]
    }

    var body: some View {
        Canvas { context, size in
            let strokeStyle = StrokeStyle(lineWidth: Self.stroke, lineCap: .round)
            let shadowStyle = StrokeStyle(lineWidth: Self.stroke, lineCap: .round)
            for index in 0..<Self.cellCount {
                let origin = CGAffineTransform(
                    translationX: Self.left + CGFloat(index) * Self.pitch, y: Self.top)
                let cell: LcdCell41? = index < lcd.cells.count ? lcd.cells[index] : nil
                let lit = Set(cell.map { Self.segments(for: $0.ch) } ?? "")
                var on = Path(), off = Path()
                for name in Self.allSegments {
                    guard let path = Self.segmentPaths[name] else { continue }
                    if lit.contains(name) { on.addPath(path, transform: origin) } else { off.addPath(path, transform: origin) }
                }
                context.stroke(off, with: .color(Self.ghost), style: strokeStyle)
                context.stroke(
                    on.applying(CGAffineTransform(translationX: 0.7, y: 0.7)),
                    with: .color(Color(red: 0.30, green: 0.34, blue: 0.28).opacity(0.7)), style: shadowStyle)
                context.stroke(on, with: .color(Self.ink), style: strokeStyle)

                if let tail = cell?.tail {
                    let x = Self.left + CGFloat(index) * Self.pitch + Self.cellWidth + 2.4
                    let base = Self.top + Self.cellHeight
                    var dots = Path()
                    switch tail {
                    case ":":
                        dots.addEllipse(in: CGRect(x: x, y: base - 17, width: 2.8, height: 2.8))
                        dots.addEllipse(in: CGRect(x: x, y: base - 5, width: 2.8, height: 2.8))
                    case ",":
                        dots.addEllipse(in: CGRect(x: x, y: base - 3, width: 2.8, height: 2.8))
                        dots.move(to: CGPoint(x: x + 2, y: base - 0.5))
                        dots.addLine(to: CGPoint(x: x - 0.8, y: base + 4.5))
                        dots.addLine(to: CGPoint(x: x + 0.6, y: base + 4.5))
                        dots.addLine(to: CGPoint(x: x + 2.8, y: base - 0.5))
                    default:
                        dots.addEllipse(in: CGRect(x: x, y: base - 3, width: 2.8, height: 2.8))
                    }
                    context.fill(dots, with: .color(Self.ink))
                }
            }
            let font = Font.custom("Helvetica-Bold", size: 8)
            for (label, on, x) in annunciators where on {
                let text = context.resolve(Text(label).font(font).foregroundStyle(Self.ink))
                context.draw(text, at: CGPoint(x: Self.left + x, y: size.height - 14), anchor: .topLeading)
            }
        }
        .frame(width: Self.size.width, height: Self.size.height)
        .background(Self.glass)
    }
}
