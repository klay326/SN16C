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

/// Owns one HP-41 model's state and keeps it between launches, like the real machine's
/// continuous memory.
@Observable
final class Calculator41Model {
    let kind: Model41
    private(set) var calculator: Calculator41
    private var runTask: Task<Void, Never>?

    private var storageKey: String { "calculator41State." + kind.rawValue }

    init(kind: Model41) {
        self.kind = kind
        if let data = UserDefaults.standard.data(forKey: "calculator41State." + kind.rawValue),
           var saved = try? JSONDecoder().decode(Calculator41.self, from: data), saved.model == kind {
            saved.prompt = nil
            saved.entry = nil
            saved.shift = false
            saved.message = nil
            saved.running = false
            saved.pausing = false
            saved.progEntry = nil
            saved.progText = nil
            saved.beep = false
            calculator = saved
        } else {
            calculator = Calculator41(model: kind)
        }
    }

    /// A model showing a given state, without loading the saved one.
    init(calculator: Calculator41) {
        kind = calculator.model
        self.calculator = calculator
    }

    func press(id: String) {
        runTask?.cancel()
        let ok = calculator.pressKey(id: id)
        afterKey(ok)
    }

    /// A character typed on the Mac keyboard in ALPHA mode or while naming a label.
    func type(_ c: Character) {
        runTask?.cancel()
        afterKey(calculator.pressCharacter(c))
    }

    func plug(_ module: String, in on: Bool) {
        if on {
            if !calculator.modules.contains(module) { calculator.modules.append(module) }
        } else {
            calculator.modules.removeAll { $0 == module }
        }
        save()
    }

    private func afterKey(_ ok: Bool) {
        if !ok || calculator.beep { NSSound.beep() }
        calculator.beep = false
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
                    if self.calculator.beep {
                        NSSound.beep()
                        self.calculator.beep = false
                    }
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
            UserDefaults.standard.set(data, forKey: storageKey)
        }
    }
}

/// One model per HP-41 variant, made on first use.
final class Models41 {
    private var models: [Model41: Calculator41Model] = [:]

    func model(for kind: Model41) -> Calculator41Model {
        if let m = models[kind] { return m }
        let m = Calculator41Model(kind: kind)
        models[kind] = m
        return m
    }
}
