// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------


import Sparkle
import SwiftUI

/// Makes sure the calculator is on screen and stays running (see the SN Voyager app for why).
final class AppDelegate: NSObject, NSApplicationDelegate {
    static let windowID = "main"

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

    func applicationDidFinishLaunching(_ notification: Notification) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.showCalculatorIfMissing() }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showCalculatorIfMissing()
        return true
    }

    private func showCalculatorIfMissing() {
        let isShowing = NSApp.windows.contains { window in
            window.isVisible && window.identifier?.rawValue.hasPrefix(Self.windowID) == true
        }
        if !isShowing { EnvironmentValues().openWindow(id: Self.windowID) }
    }
}

/// Which 41 model the window shows; remembered between launches.
enum Model41Choice {
    static let defaultsKey = "model41"
    static func current(_ raw: String) -> Model41 { Model41(rawValue: raw) ?? .cx41 }
    static func title(_ m: Model41) -> String {
        switch m {
        case .c41: "41C — 64 registers"
        case .cv41: "41CV — 319 registers"
        case .cx41: "41CX — extended functions"
        }
    }
}

/// The right-click menu's choice of model.
struct Model41Picker: View {
    @AppStorage(Model41Choice.defaultsKey) private var raw = Model41.cx41.rawValue

    var body: some View {
        Picker("Model", selection: $raw) {
            ForEach(Model41.allCases, id: \.rawValue) { Text(Model41Choice.title($0)).tag($0.rawValue) }
        }
        .pickerStyle(.inline)
    }
}

/// The menu bar's Model menu: ⌘1 to ⌘3.
struct ModelCommands: Commands {
    @AppStorage(Model41Choice.defaultsKey) private var raw = Model41.cx41.rawValue

    var body: some Commands {
        CommandMenu("Model") {
            ForEach(Array(Model41.allCases.enumerated()), id: \.element.rawValue) { index, m in
                Toggle(
                    Model41Choice.title(m),
                    isOn: Binding(get: { raw == m.rawValue }, set: { _ in raw = m.rawValue })
                )
                .keyboardShortcut(KeyEquivalent(Character(String(index + 1))), modifiers: .command)
            }
        }
    }
}

struct RootView: View {
    let models: Models41
    @AppStorage(Model41Choice.defaultsKey) private var raw = Model41.cx41.rawValue

    var body: some View {
        Calculator41View(model: models.model(for: Model41Choice.current(raw)))
    }
}

@main
struct KA41App: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @State private var models = Models41()

    /// Not started yet: the update feed and signing key are placeholders (see KA41/Info.plist).
    private let updaterController = SPUStandardUpdaterController(
        startingUpdater: false, updaterDelegate: nil, userDriverDelegate: nil)

    var body: some Scene {
        Window("KA-41", id: AppDelegate.windowID) {
            RootView(models: models)
                .fixedSize()
                .background(WindowShadow())
        }
        .windowStyle(.plain)
        .windowResizability(.contentSize)
        .windowBackgroundDragBehavior(.enabled)
        .commands {
            ModelCommands()
            CommandGroup(after: .appInfo) {
                CheckForUpdatesView(updater: updaterController.updater)
            }
        }
    }
}
