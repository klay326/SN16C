// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import AppKit
import Observation

/// Owns the HP-12C state and persists it, like the real machine's continuous memory.
@Observable
final class Calculator12CModel {
    private static let storageKey = "calculator12CState"

    private(set) var calculator: Calculator12C
    private var runTask: Task<Void, Never>?

    init() {
        if let data = UserDefaults.standard.data(forKey: Self.storageKey),
           let saved = try? JSONDecoder().decode(Calculator12C.self, from: data) {
            calculator = saved
            calculator.prefix = .none
            calculator.memory = nil
            calculator.entry = nil
            calculator.running = false
            calculator.pausing = false
            calculator.gotoDigits = nil
        } else {
            calculator = Calculator12C()
        }
    }

    /// A model showing a given state, without loading the saved one.
    init(calculator: Calculator12C) {
        self.calculator = calculator
    }

    func press(_ key: Key12) {
        runTask?.cancel()
        if !calculator.press(key) { NSSound.beep() }
        save()
        runProgramIfNeeded()
    }

    /// Steps a running program in small batches so the display stays live and any key can stop it.
    private func runProgramIfNeeded() {
        guard calculator.running else { return }
        runTask = Task { @MainActor [weak self] in
            while let self, self.calculator.running, !Task.isCancelled {
                for _ in 0..<25 where self.calculator.running && !self.calculator.pausing {
                    self.calculator.step()
                }
                if self.calculator.pausing {
                    // PSE: show X for about a second.
                    self.calculator.running = false
                    try? await Task.sleep(for: .seconds(1))
                    guard !Task.isCancelled else { return }
                    self.calculator.pausing = false
                    self.calculator.running = true
                } else {
                    try? await Task.sleep(for: .milliseconds(15))
                }
            }
            self?.save()
        }
    }

    private func save() {
        if let data = try? JSONEncoder().encode(calculator) {
            UserDefaults.standard.set(data, forKey: Self.storageKey)
        }
    }
}
