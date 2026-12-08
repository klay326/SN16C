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

/// Owns one scientific calculator's state and persists it between launches.
@Observable
final class CalculatorSciModel {
    let variant: SciVariant
    private(set) var calculator: CalculatorSci
    private var runTask: Task<Void, Never>?

    private var storageKey: String { "calculatorSciState." + variant.rawValue }

    init(variant: SciVariant) {
        self.variant = variant
        if let data = UserDefaults.standard.data(forKey: "calculatorSciState." + variant.rawValue),
           var saved = try? JSONDecoder().decode(CalculatorSci.self, from: data), saved.variant == variant {
            saved.prefix = .none
            saved.pending = nil
            saved.entry = nil
            saved.running = false
            saved.pausing = false
            saved.gotoDigits = nil
            saved.testDigits = nil
            calculator = saved
        } else {
            calculator = CalculatorSci(variant: variant)
        }
    }

    /// Presses the key with this id, resolving the f and g shifts.
    func press(id: String) {
        runTask?.cancel()
        if !calculator.pressKey(id: id) { NSSound.beep() }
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
            UserDefaults.standard.set(data, forKey: storageKey)
        }
    }

    /// The key id whose plain action is `action`, for keyboard shortcuts.
    static func id(for action: SciAction) -> String? {
        LayoutSci.keys.first { $0.plain == action }?.id
    }
}

/// One model per scientific variant, made on first use.
final class SciModels {
    private var models: [SciVariant: CalculatorSciModel] = [:]

    func model(for variant: SciVariant) -> CalculatorSciModel {
        if let m = models[variant] { return m }
        let m = CalculatorSciModel(variant: variant)
        models[variant] = m
        return m
    }
}
