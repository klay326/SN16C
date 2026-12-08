// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

/// A complex number for the 15C's complex mode.
struct Cx {
    var re: Double
    var im: Double

    static func + (a: Cx, b: Cx) -> Cx { Cx(re: a.re + b.re, im: a.im + b.im) }
    static func - (a: Cx, b: Cx) -> Cx { Cx(re: a.re - b.re, im: a.im - b.im) }
    static func * (a: Cx, b: Cx) -> Cx { Cx(re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re) }
    static func / (a: Cx, b: Cx) -> Cx? {
        let d = b.re * b.re + b.im * b.im
        guard d != 0 else { return nil }
        return Cx(re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d)
    }

    var modulus: Double { hypot(re, im) }
    var isZero: Bool { re == 0 && im == 0 }

    func exp() -> Cx {
        let m = Foundation.exp(re)
        return Cx(re: m * Foundation.cos(im), im: m * Foundation.sin(im))
    }

    func ln() -> Cx? { isZero ? nil : Cx(re: Foundation.log(modulus), im: atan2(im, re)) }

    func sqrt() -> Cx {
        if isZero { return self }
        let r = modulus.squareRoot()
        let a = atan2(im, re) / 2
        return Cx(re: r * Foundation.cos(a), im: r * Foundation.sin(a))
    }

    func pow(_ w: Cx) -> Cx? {
        if isZero { return w.re > 0 ? Cx(re: 0, im: 0) : nil }
        guard let l = ln() else { return nil }
        return (w * l).exp()
    }

    func sin() -> Cx { Cx(re: Foundation.sin(re) * cosh(im), im: Foundation.cos(re) * sinh(im)) }
    func cos() -> Cx { Cx(re: Foundation.cos(re) * cosh(im), im: -Foundation.sin(re) * sinh(im)) }
}

// MARK: - Dispatch and complex arithmetic

extension CalculatorSci {
    /// Functions that need a number rather than a matrix.
    private static let mathActions: Set<SciAction> = []

    private func isMathAction(_ a: SciAction) -> Bool {
        switch a {
        case .add, .sub, .mul, .div, .pow, .sqrt, .square, .exp, .tenX, .recip, .ln, .log,
             .sin, .cos, .tan, .asin, .acos, .atan, .abs, .chs, .fact, .intg, .frac, .rnd,
             .pct, .deltaPct, .hyp, .ahyp, .toRect, .toPolar, .toHMS, .fromHMS, .toRad, .toDeg:
            return true
        default:
            return false
        }
    }

    /// 15C-only actions, and the ordinary ones when X or Y holds a matrix or complex mode is on.
    /// Returns nil to let the ordinary real-number code run.
    mutating func extendedAction(_ a: SciAction) -> Bool? {
        switch a {
        case .complexToggle:
            endEntry()
            complexMode.toggle()
            if !complexMode { sx.im = 0; sy.im = 0; sz.im = 0; st.im = 0; sLast.im = 0 }
            return true
        case .reIm:
            endEntry()
            guard complexMode else { return false }
            swap(&x, &sx.im)
            return true
        case .toComplex:
            endEntry()
            guard complexMode else { return false }
            let re = y, im = x
            lastXValue = x; sLast = sx
            x = re; sx = Slot(im: im)
            y = z; sy = sz; z = t; sz = st
            liftEnabled = true
            return true
        case .matrixKey: endEntry(); pending = .matrix("cmd"); return true
        case .dim: endEntry(); pending = .matrix("dim"); return true
        case .resultSel: endEntry(); pending = .matrix("result"); return true
        case .solve: endEntry(); gotoDigits = ""; lineAction = 2; return true
        case .integrate: endEntry(); gotoDigits = ""; lineAction = 3; return true
        default: break
        }
        guard isMathAction(a) else { return nil }
        if entry != nil, a == .chs { return nil }  // sign of the number being keyed
        if entry != nil { endEntry() }
        if sx.matrix != nil || sy.matrix != nil { return matrixOperation(a) }
        guard complexMode else { return nil }
        return complexOperation(a)
    }

    private mutating func putComplex(_ r: Cx?, drop: Bool) -> Bool {
        guard let r, r.re.isFinite, r.im.isFinite, !Num12.overflows(r.re), !Num12.overflows(r.im) else {
            fail(0)
            return false
        }
        lastXValue = x
        sLast = sx
        x = Num12.round10(r.re)
        sx = Slot(im: Num12.round10(r.im))
        if drop { y = z; sy = sz; z = t; sz = st }
        liftEnabled = true
        return true
    }

    private mutating func complexOperation(_ a: SciAction) -> Bool? {
        let z1 = Cx(re: x, im: sx.im)
        let z2 = Cx(re: y, im: sy.im)
        switch a {
        case .add: return putComplex(z2 + z1, drop: true)
        case .sub: return putComplex(z2 - z1, drop: true)
        case .mul: return putComplex(z2 * z1, drop: true)
        case .div: return putComplex(z2 / z1, drop: true)
        case .pow: return putComplex(z2.pow(z1), drop: true)
        case .sqrt: return putComplex(z1.sqrt(), drop: false)
        case .square: return putComplex(z1 * z1, drop: false)
        case .exp: return putComplex(z1.exp(), drop: false)
        case .tenX: return putComplex((z1 * Cx(re: Foundation.log(10), im: 0)).exp(), drop: false)
        case .recip: return putComplex(Cx(re: 1, im: 0) / z1, drop: false)
        case .ln: return putComplex(z1.ln(), drop: false)
        case .log: return putComplex(z1.ln().flatMap { $0 / Cx(re: Foundation.log(10), im: 0) }, drop: false)
        case .sin: return putComplex(z1.sin(), drop: false)
        case .cos: return putComplex(z1.cos(), drop: false)
        case .tan: return putComplex(z1.sin() / z1.cos(), drop: false)
        case .chs: return putComplex(Cx(re: -z1.re, im: -z1.im), drop: false)
        case .abs:
            lastXValue = x; sLast = sx
            x = Num12.round10(z1.modulus)
            sx = Slot()
            liftEnabled = true
            return true
        default:
            // Functions the 15C has no complex form for here: real only.
            return nil
        }
    }

    // MARK: - Matrices

    private static let letters: [SciAction: Int] = [.sqrt: 0, .exp: 1, .tenX: 2, .pow: 3, .recip: 4]
    private static let names = ["A", "b", "C", "d", "E"]

    private var matrixElementCount: Int { matrices.reduce(0) { $0 + $1.rows * $1.cols } }

    /// STO or RCL followed by a matrix letter (the A–E keys), or by MATRIX then a letter.
    mutating func matrixElementPending(_ p: Pending, _ action: SciAction) -> Bool? {
        guard variant == .c15 else { return nil }
        switch p {
        case .store(nil, false), .recall(nil, false):
            if action == .chs {
                pending = .matrix(p == .store(op: nil, dot: false) ? "sto" : "rcl")
                return true
            }
            guard let i = Self.letters[action] else { return nil }
            pending = nil
            let m = matrices[i]
            guard m.rows > 0 else { fail(11); return false }
            let k = pointers[i] % m.data.count
            if case .store = p {
                matrices[i].data[k] = x
            } else {
                pushForNewValue()
                x = m.data[k]
                liftEnabled = true
            }
            pointers[i] = (k + 1) % m.data.count
            return true
        default:
            return nil
        }
    }

    mutating func performMatrixPending(_ kind: String, _ action: SciAction) -> Bool {
        pending = nil
        if kind == "cmd" {
            guard case .digit(let d) = action else { return false }
            return matrixCommand(d)
        }
        guard let i = Self.letters[action] else { return false }
        switch kind {
        case "dim":
            guard y >= 1, x >= 1, y == y.rounded(), x == x.rounded(), y <= 64, x <= 64 else { fail(11); return false }
            let r = Int(y), c = Int(x)
            guard matrixElementCount - matrices[i].rows * matrices[i].cols + r * c <= 64 else { fail(10); return false }
            matrices[i] = Matrix(rows: r, cols: c, data: [Double](repeating: 0, count: r * c))
            pointers[i] = 0
        case "result":
            resultMatrix = i
        case "sto":
            guard let source = sx.matrix else { fail(11); return false }
            matrices[i] = matrices[source]
            pointers[i] = 0
        default:  // rcl
            guard matrices[i].rows > 0 else { fail(11); return false }
            pushForNewValue()
            x = 0
            sx = Slot(matrix: i)
            liftEnabled = true
        }
        return true
    }

    private mutating func matrixCommand(_ d: Int) -> Bool {
        switch d {
        case 0:
            matrices = [Matrix](repeating: Matrix(), count: 5)
            pointers = [Int](repeating: 0, count: 5)
            return true
        case 1:
            pointers = [Int](repeating: 0, count: 5)
            return true
        case 2, 7, 8, 9:
            guard let source = sx.matrix else { fail(11); return false }
            let m = matrices[source]
            switch d {
            case 2: return placeMatrixResult(transpose(m), operands: [source], drop: false)
            case 7: return putScalar(m.data.reduce(0) { $0 + $1 * $1 }.squareRoot())
            case 8:
                let sums = (0..<m.rows).map { r in (0..<m.cols).reduce(0.0) { $0 + abs(m.data[r * m.cols + $1]) } }
                return putScalar(sums.max() ?? 0)
            default:
                guard m.rows == m.cols, let det = determinant(m) else { fail(11); return false }
                return putScalar(det)
            }
        default:
            return false
        }
    }

    private mutating func putScalar(_ v: Double) -> Bool {
        lastXValue = x; sLast = sx
        guard setX(v) else { return false }
        return true
    }

    private func transpose(_ m: Matrix) -> Matrix {
        var t = Matrix(rows: m.cols, cols: m.rows, data: [Double](repeating: 0, count: m.data.count))
        for r in 0..<m.rows { for c in 0..<m.cols { t.data[c * m.rows + r] = m.data[r * m.cols + c] } }
        return t
    }

    private func determinant(_ m: Matrix) -> Double? {
        let n = m.rows
        var a = m.data
        var det = 1.0
        for col in 0..<n {
            var pivot = col
            for r in col..<n where abs(a[r * n + col]) > abs(a[pivot * n + col]) { pivot = r }
            if a[pivot * n + col] == 0 { return 0 }
            if pivot != col {
                for c in 0..<n { a.swapAt(pivot * n + c, col * n + c) }
                det = -det
            }
            det *= a[col * n + col]
            for r in (col + 1)..<max(n, col + 1) {
                let f = a[r * n + col] / a[col * n + col]
                for c in col..<n { a[r * n + c] -= f * a[col * n + c] }
            }
        }
        return det
    }

    /// Solves A · X = B by Gauss–Jordan elimination with partial pivoting; nil if A is singular.
    private func solveSystem(_ a: Matrix, _ b: Matrix) -> Matrix? {
        let n = a.rows
        guard a.cols == n, b.rows == n else { return nil }
        var m = a.data
        var rhs = b.data
        let w = b.cols
        let scale = max(a.data.map { abs($0) }.max() ?? 1, 1e-300)
        for col in 0..<n {
            var pivot = col
            for r in col..<n where abs(m[r * n + col]) > abs(m[pivot * n + col]) { pivot = r }
            if abs(m[pivot * n + col]) < 1e-13 * scale { return nil }
            if pivot != col {
                for c in 0..<n { m.swapAt(pivot * n + c, col * n + c) }
                for c in 0..<w { rhs.swapAt(pivot * w + c, col * w + c) }
            }
            let p = m[col * n + col]
            for c in 0..<n { m[col * n + c] /= p }
            for c in 0..<w { rhs[col * w + c] /= p }
            for r in 0..<n where r != col {
                let f = m[r * n + col]
                if f == 0 { continue }
                for c in 0..<n { m[r * n + c] -= f * m[col * n + c] }
                for c in 0..<w { rhs[r * w + c] -= f * rhs[col * w + c] }
            }
        }
        return Matrix(rows: n, cols: w, data: rhs.map { Num12.round10($0) })
    }

    private func identity(_ n: Int) -> Matrix {
        var m = Matrix(rows: n, cols: n, data: [Double](repeating: 0, count: n * n))
        for k in 0..<n { m.data[k * n + k] = 1 }
        return m
    }

    /// Stores a matrix result in the RESULT matrix (or a free one) and puts its descriptor in X.
    private mutating func placeMatrixResult(_ m: Matrix, operands: [Int], drop: Bool) -> Bool {
        var target = resultMatrix
        if target == nil {
            target = (0..<5).first { !operands.contains($0) && matrices[$0].rows == 0 }
                ?? (0..<5).first { !operands.contains($0) }
        }
        guard let i = target else { fail(11); return false }
        guard matrixElementCount - matrices[i].rows * matrices[i].cols + m.rows * m.cols <= 64 else {
            fail(10)
            return false
        }
        var rounded = m
        rounded.data = m.data.map { Num12.round10($0) }
        matrices[i] = rounded
        pointers[i] = 0
        lastXValue = x; sLast = sx
        x = 0
        sx = Slot(matrix: i)
        if drop { y = z; sy = sz; z = t; sz = st }
        liftEnabled = true
        return true
    }

    private mutating func matrixOperation(_ a: SciAction) -> Bool {
        let xm = sx.matrix.map { matrices[$0] }
        let ym = sy.matrix.map { matrices[$0] }
        let used = [sx.matrix, sy.matrix].compactMap { $0 }
        switch a {
        case .recip:
            guard let xm else { return false }
            guard xm.rows == xm.cols else { fail(11); return false }
            guard let inv = solveSystem(xm, identity(xm.rows)) else { fail(3); return false }
            return placeMatrixResult(inv, operands: used, drop: false)
        case .add, .sub:
            guard let xm, let ym else { return false }
            guard xm.rows == ym.rows, xm.cols == ym.cols else { fail(11); return false }
            var r = ym
            for k in 0..<r.data.count { r.data[k] = a == .add ? ym.data[k] + xm.data[k] : ym.data[k] - xm.data[k] }
            return placeMatrixResult(r, operands: used, drop: true)
        case .mul:
            if let xm, let ym {
                guard ym.cols == xm.rows else { fail(11); return false }
                var r = Matrix(rows: ym.rows, cols: xm.cols, data: [Double](repeating: 0, count: ym.rows * xm.cols))
                for i in 0..<ym.rows { for j in 0..<xm.cols {
                    r.data[i * xm.cols + j] = (0..<ym.cols).reduce(0.0) { $0 + ym.data[i * ym.cols + $1] * xm.data[$1 * xm.cols + j] }
                } }
                return placeMatrixResult(r, operands: used, drop: true)
            }
            if let xm {  // scalar in Y times matrix in X
                var r = xm
                r.data = xm.data.map { $0 * y }
                return placeMatrixResult(r, operands: used, drop: true)
            }
            if let ym {
                var r = ym
                r.data = ym.data.map { $0 * x }
                return placeMatrixResult(r, operands: used, drop: true)
            }
            return false
        case .div:
            if let xm, let ym {  // Y ÷ X = X⁻¹ · Y
                guard xm.rows == xm.cols, xm.rows == ym.rows else { fail(11); return false }
                guard let r = solveSystem(xm, ym) else { fail(3); return false }
                return placeMatrixResult(r, operands: used, drop: true)
            }
            if let ym, xm == nil {  // matrix ÷ scalar
                guard x != 0 else { fail(0); return false }
                var r = ym
                r.data = ym.data.map { $0 / x }
                return placeMatrixResult(r, operands: used, drop: true)
            }
            return false
        default:
            return false  // no other function takes a matrix
        }
    }

    /// The display of a matrix descriptor: its letter and dimensions, like " A  2  2".
    func matrixDescriptorLCD(_ index: Int, base: LCD) -> LCD {
        var lcd = base
        let m = matrices[index]
        lcd.cells[2].char = Character(Self.names[index])
        let r = String(m.rows), c = String(m.cols)
        for (k, ch) in r.enumerated() { lcd.cells[6 - r.count + 1 + k].char = ch }
        for (k, ch) in c.enumerated() { lcd.cells[10 - c.count + 1 + k].char = ch }
        return lcd
    }
}
