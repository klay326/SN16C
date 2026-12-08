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
        HStack(alignment: .center) {
            AlphaLCDView(lcd: calc.lcd)
                .clipShape(RoundedRectangle(cornerRadius: 3))
                .overlay(RoundedRectangle(cornerRadius: 3).strokeBorder(Color.black.opacity(0.5), lineWidth: 1))
                .padding(6)
                .background(
                    RoundedRectangle(cornerRadius: 6)
                        .fill(LinearGradient(
                            colors: [Color(white: 0.52), Color(white: 0.8), Color(white: 0.95)],
                            startPoint: .top, endPoint: .bottom)))
            Spacer(minLength: 0)
            Badge(model: calc.model.badge)
        }
        .padding(12)
        .background(BrushedMetal())
        .clipShape(RoundedRectangle(cornerRadius: 4))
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
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.leading, 6)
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

/// One key: gold legend above, the cap, and the ALPHA letter at the lower right.
private struct Key41Cell: View {
    let spec: Key41Spec
    let width: CGFloat
    let onPress: () -> Void
    @State private var down = false

    private var capFill: LinearGradient {
        switch spec.role {
        case .shift:
            LinearGradient(colors: [Color(red: 0.95, green: 0.72, blue: 0.28), Color(red: 0.82, green: 0.55, blue: 0.12)], startPoint: .top, endPoint: .bottom)
        case .digit:
            LinearGradient(colors: [Color(white: 0.30), Color(white: 0.16)], startPoint: .top, endPoint: .bottom)
        default:
            LinearGradient(colors: [Color(white: 0.24), Color(white: 0.12)], startPoint: .top, endPoint: .bottom)
        }
    }

    var body: some View {
        VStack(spacing: 2) {
            Text(spec.shiftLabel ?? " ")
                .font(.system(size: 10, weight: .semibold))
                .foregroundStyle(Palette.gold)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(width: width, height: 13)
            ZStack {
                RoundedRectangle(cornerRadius: 5).fill(capFill)
                RoundedRectangle(cornerRadius: 5).strokeBorder(Color.black.opacity(0.7), lineWidth: 1)
                Text(spec.label)
                    .font(.system(size: spec.label.count > 3 ? 12 : 15, weight: .semibold))
                    .foregroundStyle(spec.role == .shift ? Color.black : Palette.legend)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                if !spec.alpha.isEmpty, spec.alpha != " " {
                    Text(spec.alpha)
                        .font(.system(size: 9, weight: .bold))
                        .foregroundStyle(Palette.blue)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
                        .padding(.trailing, 4)
                        .padding(.bottom, 1)
                }
            }
            .frame(width: width, height: 34)
            .offset(y: down ? 1.5 : 0)
            .brightness(down ? -0.08 : 0)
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
}
