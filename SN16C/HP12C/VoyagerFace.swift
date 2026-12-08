// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import SwiftUI

/// What a key does to the cap's look.
enum FaceRole { case normal, shiftF, shiftG, on, enter, op }

/// One key of a Voyager-style face: legends and grid position.
struct FaceKey: Identifiable {
    let id: String
    let label: String
    let fLabel: String?
    let gLabel: String?
    let row: Int
    let col: Int
    var role: FaceRole = .normal
}

/// A Voyager-series calculator in the 16C's case: dark body, brushed-metal bezel with the
/// LCD, and four rows of ten keys. Used by every model but the 16C.
struct VoyagerFace: View {
    let lcd: LCD
    var begin = false
    var dayFirst = false
    let badge: String
    let keys: [FaceKey]
    let groups: [KeyGroup]
    /// Maps a Mac key press to a key id.
    let shortcut: (KeyPress) -> String?
    let press: (String) -> Void
    @FocusState private var focused: Bool
    @AppStorage(KeySound.defaultsKey) private var keyClick = false

    var body: some View {
        VStack(spacing: 14) {
            bezel
            keyboardPanel
        }
        .padding(.horizontal, Metrics.bodyMargin)
        .padding(.bottom, Metrics.bodyBottom)
        .background(caseShape)
        .contextMenu {
            Button("About SN Voyager") {
                NSApp.activate()
                NSApp.orderFrontStandardAboutPanel(nil)
            }
            Button("Hide SN Voyager") { NSApp.hide(nil) }
            Divider()
            CalculatorKindPicker()
            Divider()
            Toggle("Key Click", isOn: $keyClick)
            Divider()
            Button("Quit SN Voyager") { NSApp.terminate(nil) }
        }
        .gesture(WindowDragGesture())
        .allowsWindowActivationEvents(true)
        .focusable()
        .focusEffectDisabled()
        .focused($focused)
        .onKeyPress(phases: [.down]) { press in
            if press.modifiers.contains(.command) {
                guard press.characters.lowercased() == "w" else { return .ignored }
                NSApp.terminate(nil)
                return .handled
            }
            guard let id = shortcut(press) else { return .ignored }
            KeySound.shared.play()
            self.press(id)
            return .handled
        }
        .onAppear { focused = true }
    }

    private var caseShape: some View {
        RoundedRectangle(cornerRadius: 12)
            .fill(Palette.body)
            .overlay(alignment: .top) { Color.white.opacity(0.07).frame(height: Metrics.bendHeight) }
            .clipShape(RoundedRectangle(cornerRadius: 12))
            .overlay(
                RoundedRectangle(cornerRadius: 12)
                    .strokeBorder(
                        LinearGradient(
                            colors: [Color(white: 0.30), Color(white: 0.04)],
                            startPoint: .top, endPoint: .bottom),
                        lineWidth: 1))
    }

    // MARK: Bezel

    private var bezel: some View {
        HStack(alignment: .top, spacing: 0) {
            Spacer().frame(width: 89)
            lcdWindow
                .padding(.top, 26 + Metrics.bendHeight)
                .padding(.bottom, 26)
            Spacer()
            Badge(model: badge)
                .padding(.top, 20 + Metrics.bendHeight)
                .padding(.trailing, 16)
        }
        .frame(maxWidth: .infinity)
        .background(BrushedMetal())
        .overlay(alignment: .top) {
            VStack(spacing: 0) {
                LinearGradient(
                    colors: [.black.opacity(0.16), .black.opacity(0.07)], startPoint: .top, endPoint: .bottom)
                    .frame(height: Metrics.bendHeight - 1)
                Color.black.opacity(0.22).frame(height: 0.5)
                Color.white.opacity(0.55).frame(height: 1)
            }
        }
        .overlay(alignment: .bottom) { Color.black.opacity(0.45).frame(height: 1.5) }
    }

    private var lcdWindow: some View {
        LCDView(lcd: lcd, begin: begin, dayFirst: dayFirst)
            .frame(width: Metrics.lcdWidth)
            .overlay(alignment: .top) {
                LinearGradient(colors: [.black.opacity(0.30), .clear], startPoint: .top, endPoint: .bottom)
                    .frame(height: 7)
            }
            .overlay(alignment: .leading) {
                LinearGradient(colors: [.black.opacity(0.18), .clear], startPoint: .leading, endPoint: .trailing)
                    .frame(width: 5)
            }
            .clipShape(RoundedRectangle(cornerRadius: 3))
            .overlay(RoundedRectangle(cornerRadius: 3).strokeBorder(Color.black.opacity(0.45), lineWidth: 1))
            .padding(.horizontal, 18)
            .padding(.top, 4)
            .padding(.bottom, 5)
            .background(
                RoundedRectangle(cornerRadius: 7)
                    .fill(
                        LinearGradient(
                            colors: [Color(white: 0.52), Color(white: 0.78), Color(white: 0.95)],
                            startPoint: .top, endPoint: .bottom)))
            .overlay(
                RoundedRectangle(cornerRadius: 7)
                    .strokeBorder(
                        LinearGradient(
                            colors: [Color(white: 0.36), Color(white: 1.0)],
                            startPoint: .top, endPoint: .bottom),
                        lineWidth: 1))
    }

    // MARK: Keyboard

    private var keyboardPanel: some View {
        keyboard
            .padding(.horizontal, Metrics.panelPadding)
            .padding(.top, 12)
            .padding(.bottom, Metrics.nameplateHeight + 11)
            .background(Palette.panel)
            .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(Palette.silver, lineWidth: Metrics.frameWidth))
            .overlay(alignment: .bottom) { nameplate }
            .clipShape(RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(Color.black.opacity(0.6), lineWidth: 0.5))
    }

    private var keyboard: some View {
        ZStack(alignment: .topLeading) {
            ForEach(groups) { group in
                GroupBracket(title: group.title)
                    .frame(
                        width: Metrics.pitchX * CGFloat(group.lastCol - group.firstCol) + Metrics.keyWidth,
                        height: 11)
                    .offset(
                        x: Metrics.pitchX * CGFloat(group.firstCol),
                        y: Metrics.pitchY * CGFloat(group.row) + (group.hasLabelsBelow ? -3 : 8))
            }
            ForEach(keys) { spec in
                Key12Cell(spec: spec) { press(spec.id) }
                    .offset(x: Metrics.pitchX * CGFloat(spec.col), y: Metrics.pitchY * CGFloat(spec.row))
            }
        }
        .frame(width: Metrics.keyboardWidth, height: Metrics.keyboardHeight, alignment: .topLeading)
    }

    private var nameplate: some View {
        HStack(spacing: 0) {
            Rectangle().fill(Palette.silver).frame(width: 26)
            Text("S O F T W A R E \u{2022} N E R D")
                .font(.custom("HelveticaNeue", size: 12.5))
                .kerning(7)
                .foregroundStyle(Palette.silverText)
                .fixedSize()
                .padding(.leading, 14)
                .padding(.trailing, 8)
                .frame(height: Metrics.nameplateHeight)
                .background(Palette.panel)
            Rectangle().fill(Palette.silver)
        }
        .frame(height: Metrics.nameplateHeight)
    }
}

/// One key: its gold f legend above, and a cap whose front face carries the blue g legend.
private struct Key12Cell: View {
    let spec: FaceKey
    let onPress: () -> Void

    @State private var pointerIsDown = false
    @State private var lastPointerUp = Date.distantPast

    var body: some View {
        VStack(spacing: 0) {
            LegendText(markup: spec.fLabel ?? " ", size: 11.5, weight: .medium, tracking: 0.5)
                .foregroundStyle(Palette.gold)
                .fixedSize()
                .frame(width: Metrics.keyWidth, height: Metrics.legendHeight - 4, alignment: .bottom)
                .padding(.bottom, 4)
            Button {
                // A pointer click has already been handled as it went down; this serves
                // accessibility clients that only send an action.
                if !pointerIsDown, Date().timeIntervalSince(lastPointerUp) > 0.3 { onPress() }
            } label: {
                Color.clear
            }
            .buttonStyle(Key12CapStyle(spec: spec) { isDown in
                pointerIsDown = isDown
                if isDown {
                    KeySound.shared.play()
                    onPress()
                } else {
                    lastPointerUp = Date()
                }
            })
            .frame(
                width: Metrics.keyWidth,
                height: spec.role == .enter ? Metrics.keyHeight + Metrics.pitchY : Metrics.keyHeight)
        }
    }
}

private struct Key12CapStyle: ButtonStyle {
    let spec: FaceKey
    let pressedChanged: (Bool) -> Void

    private static let frontHeight: CGFloat = 19
    private static let bevelHeight: CGFloat = 3.15
    private static let ridgeHeight: CGFloat = 9.8
    private static let cornerRadius: CGFloat = 4.5
    private static let wellMargin: CGFloat = 3.5

    private struct Shades {
        let bevel, face, ridge, frontTop, frontBottom, legend: Color
    }

    private var shades: Shades {
        switch spec.role {
        case .shiftF:
            Shades(
                bevel: Color(red: 0.98, green: 0.76, blue: 0.36), face: Color(red: 0.92, green: 0.64, blue: 0.15),
                ridge: Color(red: 0.95, green: 0.69, blue: 0.22), frontTop: Color(red: 0.80, green: 0.54, blue: 0.10),
                frontBottom: Color(red: 0.84, green: 0.58, blue: 0.13), legend: .black)
        case .shiftG:
            Shades(
                bevel: Color(red: 0.52, green: 0.78, blue: 0.97), face: Color(red: 0.22, green: 0.60, blue: 0.90),
                ridge: Color(red: 0.30, green: 0.66, blue: 0.93), frontTop: Color(red: 0.11, green: 0.47, blue: 0.78),
                frontBottom: Color(red: 0.14, green: 0.51, blue: 0.82), legend: .black)
        default:
            Shades(
                bevel: Color(white: 0.34), face: Color(white: 0.19), ridge: Color(white: 0.25),
                frontTop: Color(white: 0.085), frontBottom: Color(white: 0.12), legend: Palette.legend)
        }
    }

    private var hasFront: Bool { spec.role != .on }

    func makeBody(configuration: Configuration) -> some View {
        let pressed = configuration.isPressed
        return ZStack {
            well
            cap
                .offset(y: pressed ? 1.5 : 0)
                .brightness(pressed ? -0.06 : 0)
        }
        .contentShape(Rectangle())
        .onChange(of: pressed) { _, isDown in pressedChanged(isDown) }
    }

    private var well: some View {
        RoundedRectangle(cornerRadius: Self.cornerRadius + Self.wellMargin)
            .fill(Color.black)
            .overlay(
                RoundedRectangle(cornerRadius: Self.cornerRadius + Self.wellMargin)
                    .stroke(
                        LinearGradient(colors: [.black, Color(white: 0.24)], startPoint: .top, endPoint: .bottom),
                        lineWidth: 1))
            .padding(-Self.wellMargin)
    }

    private var cap: some View {
        let shades = shades
        return VStack(spacing: 0) {
            ZStack {
                GeometryReader { geometry in
                    let height = geometry.size.height
                    LinearGradient(
                        stops: [
                            .init(color: shades.bevel, location: 0),
                            .init(color: shades.bevel, location: Self.bevelHeight / height),
                            .init(color: shades.face, location: (Self.bevelHeight + 1.75) / height),
                            .init(color: shades.face, location: 1 - Self.ridgeHeight / height),
                            .init(color: hasFront ? shades.ridge : shades.face, location: 1),
                        ],
                        startPoint: .top, endPoint: .bottom)
                }
                mainLegend(shades.legend)
            }
            if hasFront {
                ZStack {
                    LinearGradient(
                        colors: [shades.frontTop, shades.frontBottom], startPoint: .top, endPoint: .bottom)
                    if let gLabel = spec.gLabel {
                        LegendText(markup: gLabel, size: 10.5, weight: .bold, tracking: 0.7)
                            .foregroundStyle(Palette.blue)
                            .fixedSize()
                            .offset(y: 1.5)
                    }
                }
                .frame(height: Self.frontHeight)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: Self.cornerRadius))
    }

    @ViewBuilder private func mainLegend(_ color: Color) -> some View {
        switch spec.role {
        case .enter:
            VStack(spacing: 0) {
                ForEach(Array(spec.label.enumerated()), id: \.offset) { _, letter in
                    Text(Legend.text(String(letter), size: 16, weight: .medium))
                }
            }
            .foregroundStyle(color)
        case .shiftF, .shiftG:
            Text(Legend.text(spec.label, size: 17.5, weight: .medium))
                .foregroundStyle(color)
                .offset(y: spec.role == .shiftG ? -2.1 : 1.3)
        case .op:
            Text(Legend.text(spec.label, size: 21, weight: .bold))
                .foregroundStyle(color)
                .offset(y: 1)
        default:
            LegendText(markup: spec.label, size: plainSize, weight: .medium, tracking: spec.label.count > 1 ? 0.5 : 0)
                .foregroundStyle(color)
                .fixedSize()
                .offset(y: 1.3)
        }
    }

    private var plainSize: CGFloat {
        if spec.label.contains("{") { return 15.5 }
        return spec.label.count > 1 ? 17.5 : 20.5
    }
}
