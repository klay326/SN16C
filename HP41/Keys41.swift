// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

extension Calculator41 {
    // MARK: Pressing keys

    /// Presses the key with this id (`"r-c"` from `Layout41`, or `user`, `prgm`, `alpha`).
    /// Returns false when the machine would just beep.
    @discardableResult
    mutating func pressKey(id: String) -> Bool {
        let hadMessage = message != nil
        message = nil
        // Any key stops a running program.
        if running {
            running = false
            pausing = false
            return true
        }
        if catalog != nil, !["user", "prgm", "alpha"].contains(id) { return pressInCatalog(id) }
        catalog = nil
        if assigning != nil, !["user", "prgm", "alpha"].contains(id) { return assign(toKey: id) }
        assigning = nil
        switch id {
        case "user":
            userMode.toggle()
            return true
        case "prgm":
            flushProgEntry()
            prompt = nil
            prgm.toggle()
            return true
        case "alpha":
            return pressAlphaKey()
        default: break
        }
        guard let spec = Layout41.byId[id] else { return false }
        if hadMessage, spec.plain == "←" { return true }
        if prompt != nil { return handlePrompt(spec) }
        if spec.plain == "SHIFT" {
            shift.toggle()
            return true
        }
        let shifted = shift
        shift = false
        var name = (shifted ? spec.shifted : nil) ?? spec.plain

        if alphaMode {
            if shifted {
                if name == "LBL" { name = "ASTO" } else if name == "GTO" { name = "ARCL" }
            } else {
                switch spec.plain {
                case "←":
                    deleteAlphaCharacter()
                    return true
                case "R/S", "SST": break
                default:
                    return spec.alpha.isEmpty ? false : typeAlpha(spec.alpha)
                }
            }
        }

        if userMode, !alphaMode, !prgm, let target = assignments[(shifted ? "s" : "") + id] {
            if let i = findLabel(target) {
                returns = []
                pc = i + 1
                running = true
                return true
            }
            return pressFunction(target)
        }
        if userMode, !alphaMode, !prgm, let label = userLabel(spec, shifted: shifted), let i = findLabel(label) {
            returns = []
            pc = i + 1
            running = true
            return true
        }
        return pressFunction(name)
    }

    /// In USER mode the top two rows are the local labels A–J, shifted a–e.
    private func userLabel(_ spec: Key41Spec, shifted: Bool) -> String? {
        guard spec.row < 2 else { return nil }
        let letters = Array("ABCDEFGHIJ")
        let i = spec.row * 5 + spec.col
        if shifted { return spec.row == 0 ? String(letters[i]).lowercased() : nil }
        return String(letters[i])
    }

    private mutating func pressFunction(_ name: String) -> Bool {
        if name.count == 1, let d = name.first, d.isNumber {
            typeEntry(.digit(d))
            return true
        }
        let kind = ArgKind.of(name)
        if kind != .none {
            flushProgEntry()
            prompt = Prompt41(name: name, kind: kind)
            return true
        }
        switch name {
        case "·":
            typeEntry(.point)
        case "EEX":
            typeEntry(.eex)
        case "CHS":
            if prgm {
                if let e = progEntry { progEntry = Self.flipSign(e) } else { return commit("CHS") }
            } else {
                typeChs()
            }
        case "←":
            if prgm {
                if var e = progEntry {
                    e.removeLast()
                    progEntry = e.isEmpty || e == "-" ? nil : e
                } else if pc > 0 {
                    pc -= 1
                    program.remove(at: pc)
                }
            } else {
                backspace()
            }
        case "R/S":
            if prgm { return commit("STOP") }
            runStop()
        case "SST":
            flushProgEntry()
            if prgm {
                pc = min(pc + 1, program.count)
            } else if pc < program.count {
                executeNext()
            } else {
                pc = 0
            }
        case "BST":
            flushProgEntry()
            pc = max(pc - 1, 0)
        case "ASN", "CATALOG": return false
        case "RTN":
            if prgm { return commit("RTN") }
            pc = 0
        default:
            return commit(name)
        }
        return true
    }

    private mutating func typeEntry(_ key: EntryKey) {
        if prgm {
            progEntry = Self.editEntry(progEntry, key)
        } else {
            typeKey(key)
        }
    }

    /// Puts a function in the program, or runs it.
    mutating func commit(_ name: String, _ arg: Operand? = nil) -> Bool {
        if prgm {
            flushProgEntry()
            guard knows(name) else { return false }
            insert(Instr41(name, arg))
            return true
        }
        if name == "CATALOG" {
            guard case .reg(let n)? = arg, (1...3).contains(n) else {
                message = Err41.nonexistent.text
                return true
            }
            catalog = Catalog41(kind: n)
            return true
        }
        if name == "ASN" {
            guard case .label(let l)? = arg else { return false }
            assigning = l
            return true
        }
        do {
            switch name {
            case "XEQ":
                finishEntry()
                returns = []
                try perform(Instr41(name, arg))
                running = true
            default:
                try perform(Instr41(name, arg))
            }
            if let r = testResult, name != "ISG", name != "DSE" { message = r ? "YES" : "NO" }
        } catch let error as Err41 {
            message = error.text
        } catch {
            message = "ERROR"
        }
        return true
    }

    /// Turns a number typed into PRGM mode into a program line.
    mutating func flushProgEntry() {
        guard prgm, var e = progEntry else { return }
        progEntry = nil
        while e.hasSuffix("E") || e.hasSuffix("E-") { e.removeLast() }
        if e.isEmpty || e == "-" { return }
        insert(Instr41("#", text: e))
    }

    // MARK: CATALOG and ASN

    /// The names a catalog lists.
    func catalogItems(_ kind: Int) -> [String] {
        switch kind {
        case 1:
            return program.compactMap { line in
                if line.name == "LBL", case .label(let l)? = line.arg, l.count > 1, !l.allSatisfy(\.isNumber) { return l }
                return nil
            }
        case 2:
            return Modules41.all.filter { modules.contains($0.name) }.flatMap { $0.functions.keys }.sorted()
        default:
            return Self.coreFunctions.filter { $0.first?.isLetter == true || $0.contains("?") }.sorted()
        }
    }

    private mutating func pressInCatalog(_ id: String) -> Bool {
        guard var cat = catalog, let spec = Layout41.byId[id] else { return false }
        shift = false
        let items = catalogItems(cat.kind)
        switch spec.plain {
        case "SST":
            if cat.index + 1 < items.count { cat.index += 1; catalog = cat } else { catalog = nil; message = "END OF CAT" }
        case "BST":
            cat.index = max(cat.index - 1, 0)
            catalog = cat
        case "←":
            catalog = nil
        case "R/S":
            catalog = nil
            guard cat.index < items.count else { return true }
            let name = items[cat.index]
            if cat.kind == 1 {
                if let i = findLabel(name) {
                    returns = []
                    pc = i + 1
                    running = true
                }
                return true
            }
            return pressFunction(name)
        default:
            return false
        }
        return true
    }

    /// The key pressed after ASN "NAME" takes the assignment.
    private mutating func assign(toKey id: String) -> Bool {
        guard let spec = Layout41.byId[id], let name = assigning else { return false }
        if spec.plain == "SHIFT" {
            shift.toggle()
            return true
        }
        let key = (shift ? "s" : "") + id
        shift = false
        assigning = nil
        assignments[key] = name
        return true
    }

    // MARK: ALPHA

    private mutating func pressAlphaKey() -> Bool {
        if var p = prompt, p.kind == .label {
            if let name = p.naming {
                prompt = nil
                return name.isEmpty ? true : commit(p.name, .label(name))
            }
            p.naming = ""
            prompt = p
            return true
        }
        flushProgEntry()
        if alphaMode, prgm, let text = progText {
            progText = nil
            alphaMode = false
            insert(Instr41("\"", text: text))
            return true
        }
        alphaMode.toggle()
        if alphaMode, prgm { progText = "" }
        return true
    }

    /// Types one character: into the ALPHA register, or into a program text line.
    @discardableResult
    mutating func typeAlpha(_ ch: String) -> Bool {
        if prgm {
            progText = String(((progText ?? "") + ch).prefix(15))
        } else {
            appendAlpha(ch)
        }
        return true
    }

    private mutating func deleteAlphaCharacter() {
        if prgm {
            if var t = progText, !t.isEmpty { t.removeLast(); progText = t }
        } else if !alpha.isEmpty {
            alpha.removeLast()
        }
    }

    /// A character typed on the Mac keyboard: into the ALPHA register, a label name or an ST choice.
    @discardableResult
    mutating func pressCharacter(_ c: Character) -> Bool {
        let up = String(c).uppercased()
        if var p = prompt {
            if p.naming != nil {
                if (p.naming ?? "").count < 7 { p.naming = (p.naming ?? "") + String(c) }
                prompt = p
                return true
            }
            if p.mode >= 2, "XYZTL".contains(up) { return finishPrompt(p, letter: up) }
            return false
        }
        guard alphaMode else { return false }
        return typeAlpha(String(c))
    }

    // MARK: Prompts

    private mutating func handlePrompt(_ spec: Key41Spec) -> Bool {
        guard var p = prompt else { return false }
        let shifted = shift
        shift = false
        let name = spec.plain
        if p.naming != nil {
            switch name {
            case "←":
                if (p.naming ?? "").isEmpty { prompt = nil } else { p.naming?.removeLast(); prompt = p }
            case "ENTER↑":
                prompt = nil
                if let n = p.naming, !n.isEmpty { return commit(p.name, .label(n)) }
            default:
                if !spec.alpha.isEmpty, (p.naming ?? "").count < 7 {
                    let ch = shifted ? spec.alpha.lowercased() : spec.alpha
                    p.naming = (p.naming ?? "") + ch
                    prompt = p
                } else {
                    return false
                }
            }
            return true
        }
        if name == "SHIFT" {
            shift = !shifted
            return true
        }
        if name == "←" {
            if p.digits.isEmpty { prompt = nil } else { p.digits.removeLast(); prompt = p }
            return true
        }
        if p.mode >= 2 {
            if "XYZTL".contains(spec.alpha), !spec.alpha.isEmpty { return finishPrompt(p, letter: spec.alpha) }
            if name == "·" {
                p.mode = (p.mode + 1) % 4
                prompt = p
                return true
            }
            return false
        }
        if name.count == 1, let d = name.first, d.isNumber {
            p.digits.append(d)
            let want = p.lineMode ? 3 : p.kind.digitCount
            prompt = p
            return p.digits.count == want ? finishPrompt(p, letter: nil) : true
        }
        if name == "·" {
            if p.lineMode {
                // GTO ‧‧ goes to the end of memory.
                prompt = nil
                pc = program.count
                return true
            }
            if p.kind == .label {
                guard p.name == "GTO", p.digits.isEmpty else { return false }
                p.lineMode = true
            } else if p.kind == .reg || p.kind == .flag {
                p.mode = (p.mode + 1) % 4
                p.digits = ""
            } else {
                return false
            }
            prompt = p
            return true
        }
        if p.name == "STO", p.digits.isEmpty, p.mode == 0, ["+", "-", "×", "÷"].contains(name) {
            p.name = ["+": "ST+", "-": "ST-", "×": "ST*", "÷": "ST/"][name] ?? "STO"
            prompt = p
            return true
        }
        return false
    }

    private mutating func finishPrompt(_ p: Prompt41, letter: String?) -> Bool {
        prompt = nil
        if p.lineMode {
            pc = min(Int(p.digits) ?? 0, program.count)
            return true
        }
        let n = Int(p.digits) ?? 0
        let arg: Operand
        switch p.kind {
        case .label: arg = .label(p.digits)
        default:
            switch p.mode {
            case 1: arg = .ind(n)
            case 2: arg = .st(letter ?? "X")
            case 3: arg = .indSt(letter ?? "X")
            default: arg = .reg(n)
            }
        }
        return commit(p.name, arg)
    }
}

// MARK: - The display

/// One character cell of the display with the point, comma or colon that sits after it.
struct LcdCell41: Equatable {
    var ch: Character
    var tail: Character?
}

/// What the 41's LCD shows: twelve character cells and the annunciators.
struct Lcd41: Equatable {
    var cells: [LcdCell41] = []
    var user = false, prgm = false, alpha = false, shift = false
    var rad = false, grad = false
    /// Flags 0 to 4, shown as numbered annunciators.
    var flags = [Bool](repeating: false, count: 5)

    /// Builds the cells from text: points, commas and colons ride on the cell before them.
    static func cells(from text: String) -> [LcdCell41] {
        var out: [LcdCell41] = []
        for ch in text {
            if ".,:".contains(ch), let last = out.last, last.tail == nil {
                out[out.count - 1].tail = ch
            } else {
                out.append(LcdCell41(ch: ch, tail: nil))
            }
        }
        return Array(out.prefix(12))
    }

    var text: String {
        cells.map { String($0.ch) + ($0.tail.map(String.init) ?? "") }.joined()
    }
}

extension Calculator41 {
    /// The text shown, before it is cut into cells.
    var displayText: String {
        if let message { return message }
        if let cat = catalog {
            let items = catalogItems(cat.kind)
            if cat.index < items.count { return cat.kind == 1 ? "\"" + items[cat.index] : items[cat.index] }
            return "CAT \(cat.kind) EMPTY"
        }
        if let name = assigning { return "ASN \(name)" }
        if let p = prompt { return p.text }
        if prgm {
            if let e = progEntry { return Self.entryText(e) + "_" }
            if let t = progText, alphaMode { return "\"" + t + "_" }
            if pc == 0 || program.isEmpty { return String(format: "00 REG %02d", max(model.totalRegisters - regs.count - programRegisters, 0)) }
            let line = program[min(pc, program.count) - 1]
            return String(format: "%02d ", pc) + line.listing
        }
        if alphaMode { return String(alpha.suffix(11)) + "_" }
        if let e = entry { return Self.entryText(e) + "_" }
        return display(x)
    }

    /// How digits being typed look: the exponent shows in its own three cells.
    static func entryText(_ e: String) -> String {
        guard let i = e.firstIndex(of: "E") else { return e }
        let mant = String(e[..<i])
        var exp = String(e[e.index(after: i)...])
        let neg = exp.hasPrefix("-")
        exp = String(exp.drop { $0 == "-" })
        while exp.count < 2 { exp = "0" + exp }
        return mant + (neg ? "-" : " ") + exp
    }

    var lcd: Lcd41 {
        var l = Lcd41()
        l.cells = Lcd41.cells(from: displayText)
        l.user = userMode
        l.prgm = prgm
        l.alpha = alphaMode
        l.shift = shift
        l.rad = angle == .rad
        l.grad = angle == .grad
        for i in 0..<5 { l.flags[i] = flags[i] }
        return l
    }
}
