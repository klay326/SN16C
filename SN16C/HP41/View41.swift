// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import SwiftUI

/// The HP-41: a tall case with the alphanumeric display, the USER/PRGM/ALPHA switches and
/// 35 keys in eight rows of five. Its own face, not the Voyager one.
struct Calculator41View: View {
    let model: Calculator41Model
    @FocusState private var focused: Bool
    @AppStorage(KeySound.defaultsKey) private var keyClick = false

    private enum M {
        static let pitchX: CGFloat = 70
        static let pitchY: CGFloat = 56
        static let keyWidth: CGFloat = 58
        static let keyHeight: CGFloat = 34
        static let legend: CGFloat = 15
        static let keyboardWidth = pitchX * 4 + keyWidth
        static let keyboardHeight = pitchY * 7 + legend + keyHeight
    }

    private var calc: Calculator41 { model.calculator }

    var body: some View {
        VStack(spacing: 12) {
            bezel
            switches
            keyboardPanel
        }
        .padding(.horizontal, 18)
        .padding(.top, 16)
        .padding(.bottom, 12)
        .background(
            RoundedRectangle(cornerRadius: 12)
                .fill(Palette.body)
                .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color(white: 0.2), lineWidth: 1)))
        .contextMenu {
            Button("About SN Voyager") {
                NSApp.activate()
                NSApp.orderFrontStandardAboutPanel(nil)
            }
            Button("Hide SN Voyager") { NSApp.hide(nil) }
            Divider()
            CalculatorKindPicker()
            Divider()
            ForEach(Modules41.all.filter { !model.kind.builtInModules.contains($0.name) }, id: \.name) { module in
                Toggle(
                    module.name + " Module",
                    isOn: Binding(
                        get: { calc.modules.contains(module.name) },
                        set: { model.plug(module.name, in: $0) }))
            }
            Toggle("Key Click", isOn: $keyClick)
            Divider()
            Button("Quit SN Voyager") { NSApp.terminate(nil) }
        }
        .gesture(WindowDragGesture())
        .allowsWindowActivationEvents(true)
        .focusable()
        .focusEffectDisabled()
        .focused($focused)
        .onKeyPress(phases: [.down]) { press in handle(press) }
        .onAppear { focused = true }
    }

    // MARK: Parts

    private var bezel: some View {
        HStack(alignment: .center, spacing: 0) {
            AlphaLCDView(lcd: calc.lcd)
                .overlay(alignment: .top) {
                    LinearGradient(colors: [.black.opacity(0.32), .clear], startPoint: .top, endPoint: .bottom)
                        .frame(height: 8)
                }
                .clipShape(RoundedRectangle(cornerRadius: 3))
                .overlay(RoundedRectangle(cornerRadius: 3).strokeBorder(Color.black.opacity(0.6), lineWidth: 1))
                .padding(5)
                .background(
                    RoundedRectangle(cornerRadius: 6)
                        .fill(LinearGradient(
                            colors: [Color(white: 0.55), Color(white: 0.82), Color(white: 0.96)],
                            startPoint: .top, endPoint: .bottom)))
                .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(Color.black.opacity(0.5), lineWidth: 0.5))
            Spacer(minLength: 8)
            Badge(model: calc.model.badge)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 14)
        .background(
            RoundedRectangle(cornerRadius: 6)
                .fill(LinearGradient(colors: [Color(white: 0.17), Color(white: 0.09)], startPoint: .top, endPoint: .bottom))
                .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(Palette.gold.opacity(0.35), lineWidth: 1)))
    }

    private var switches: some View {
        HStack(spacing: 16) {
            ForEach([("USER", "user", calc.userMode), ("PRGM", "prgm", calc.prgm), ("ALPHA", "alpha", calc.alphaMode)], id: \.1) {
                label, id, on in
                Button { model.press(id: id) } label: {
                    Text(label)
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(on ? Color.black : Palette.legend)
                        .frame(width: 64, height: 22)
                        .background(RoundedRectangle(cornerRadius: 4).fill(on ? Palette.gold : Color(white: 0.17)))
                        .overlay(RoundedRectangle(cornerRadius: 4).strokeBorder(Color.black.opacity(0.6)))
                }
                .buttonStyle(.plain)
            }
        }
        .frame(maxWidth: .infinity)
    }

    private var keyboardPanel: some View {
        ZStack(alignment: .topLeading) {
            ForEach(Layout41.keys, id: \.id) { spec in
                Key41Cell(spec: spec, width: spec.role == .enter ? M.keyWidth + M.pitchX : M.keyWidth) {
                    model.press(id: spec.id)
                }
                .offset(x: M.pitchX * CGFloat(spec.col), y: M.pitchY * CGFloat(spec.row))
            }
        }
        .frame(width: M.keyboardWidth, height: M.keyboardHeight, alignment: .topLeading)
        .padding(.horizontal, 20)
        .padding(.vertical, 14)
        .background(Palette.panel)
        .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(Palette.silver, lineWidth: 2))
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }

    // MARK: Mac keyboard

    private func handle(_ press: KeyPress) -> KeyPress.Result {
        if press.modifiers.contains(.command) {
            guard press.characters.lowercased() == "w" else { return .ignored }
            NSApp.terminate(nil)
            return .handled
        }
        let typing = calc.alphaMode || calc.prompt?.naming != nil || (calc.prompt?.mode ?? 0) >= 2
        switch press.key {
        case .return: return fire(Layout41.id(forPlain: "ENTER↑"))
        case .delete: return fire(Layout41.id(forPlain: "←"))
        default: break
        }
        if typing, let c = press.characters.first, !press.modifiers.contains(.control), c.isASCII, c.asciiValue! >= 32 {
            KeySound.shared.play()
            model.type(Character(String(c).uppercased()))
            return .handled
        }
        let plain: String?
        switch press.characters.lowercased() {
        case "0", "1", "2", "3", "4", "5", "6", "7", "8", "9": plain = press.characters
        case ".": plain = "·"
        case "+": plain = "+"
        case "-": plain = "-"
        case "*": plain = "×"
        case "/": plain = "÷"
        case "e": plain = "EEX"
        case "c": plain = "CHS"
        case "s": plain = "STO"
        case "r": plain = "RCL"
        case "x": plain = "X<>Y"
        case "f": plain = "SHIFT"
        case " ": plain = "R/S"
        case "p": return fire("prgm")
        case "u": return fire("user")
        case "a": return fire("alpha")
        default: return .ignored
        }
        return fire(plain.flatMap { Layout41.id(forPlain: $0) })
    }

    private func fire(_ id: String?) -> KeyPress.Result {
        guard let id else { return .ignored }
        KeySound.shared.play()
        model.press(id: id)
        return .handled
    }
}

/// One key: gold legend above on the panel, then a cap with a lit top bevel, the main legend, and a
/// darker front face carrying the blue ALPHA letter.
private struct Key41Cell: View {
    let spec: Key41Spec
    let width: CGFloat
    let onPress: () -> Void
    @State private var down = false

    private static let capHeight: CGFloat = 36
    private static let frontHeight: CGFloat = 11

    private struct Shades {
        let bevel, faceTop, faceBottom, frontTop, frontBottom: Color
    }

    private var shades: Shades {
        switch spec.role {
        case .shift:
            Shades(
                bevel: Color(red: 0.98, green: 0.80, blue: 0.42), faceTop: Color(red: 0.94, green: 0.70, blue: 0.22),
                faceBottom: Color(red: 0.88, green: 0.60, blue: 0.14), frontTop: Color(red: 0.78, green: 0.52, blue: 0.10),
                frontBottom: Color(red: 0.72, green: 0.46, blue: 0.08))
        case .digit:
            Shades(
                bevel: Color(white: 0.42), faceTop: Color(white: 0.27), faceBottom: Color(white: 0.20),
                frontTop: Color(white: 0.11), frontBottom: Color(white: 0.07))
        default:
            Shades(
                bevel: Color(white: 0.36), faceTop: Color(white: 0.21), faceBottom: Color(white: 0.15),
                frontTop: Color(white: 0.09), frontBottom: Color(white: 0.05))
        }
    }

    var body: some View {
        VStack(spacing: 3) {
            Text(spec.shiftLabel ?? " ")
                .font(.system(size: 10, weight: .semibold))
                .foregroundStyle(Palette.gold)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(width: width, height: 13)
            ZStack {
                RoundedRectangle(cornerRadius: 8).fill(Color.black).padding(-3)
                cap.offset(y: down ? 1.5 : 0).brightness(down ? -0.07 : 0)
            }
            .frame(width: width, height: Self.capHeight)
        }
        .contentShape(Rectangle())
        .gesture(
            DragGesture(minimumDistance: 0)
                .onChanged { _ in
                    guard !down else { return }
                    down = true
                    KeySound.shared.play()
                    onPress()
                }
                .onEnded { _ in down = false })
        .accessibilityLabel(spec.label.isEmpty ? "Shift" : spec.label)
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { onPress() }
    }

    private var cap: some View {
        let sh = shades
        return VStack(spacing: 0) {
            ZStack {
                VStack(spacing: 0) {
                    sh.bevel.frame(height: 1.5)
                    LinearGradient(colors: [sh.faceTop, sh.faceBottom], startPoint: .top, endPoint: .bottom)
                }
                Text(spec.label)
                    .font(.system(size: spec.label.count > 3 ? 12 : 15.5, weight: .semibold))
                    .foregroundStyle(spec.role == .shift ? Color.black : Palette.legend)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .shadow(color: .black.opacity(0.5), radius: 0.5, y: 0.5)
            }
            ZStack {
                LinearGradient(colors: [sh.frontTop, sh.frontBottom], startPoint: .top, endPoint: .bottom)
                if !spec.alpha.isEmpty, spec.alpha != " " {
                    Text(spec.alpha)
                        .font(.system(size: 8.5, weight: .bold))
                        .foregroundStyle(Palette.blue)
                        .frame(maxWidth: .infinity, alignment: .trailing)
                        .padding(.trailing, 5)
                }
            }
            .frame(height: Self.frontHeight)
        }
        .clipShape(RoundedRectangle(cornerRadius: 5))
        .overlay(RoundedRectangle(cornerRadius: 5).strokeBorder(Color.black.opacity(0.55), lineWidth: 0.5))
    }
}
