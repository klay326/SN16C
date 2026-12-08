// -----------------------------------------------------------------------------
// Copyright © 2026 GigaRip LLC.
//
// Licensed under the MIT License or the Apache License, Version 2.0, at your
// option. See LICENSE-MIT and LICENSE-APACHE in the repository root.
//
// SPDX-License-Identifier: MIT OR Apache-2.0
// -----------------------------------------------------------------------------

import Foundation

/// A key on the scientific Voyagers: what it does plain, under f and under g.
struct SciKeySpec {
    let row: Int
    let col: Int
    let label: String
    let plain: SciAction
    var f: (label: String, action: SciAction)?
    var g: (label: String, action: SciAction)?
    var role: FaceRole = .normal

    var id: String { "\(row)-\(col)" }

    func face(hiding variant: SciVariant) -> FaceKey {
        let fKeep = f.flatMap { variant.lacks($0.action) ? nil : $0 }
        let gKeep = g.flatMap { variant.lacks($0.action) ? nil : $0 }
        return FaceKey(
            id: id, label: label, fLabel: fKeep?.label, gLabel: gKeep?.label, row: row, col: col, role: role)
    }
}

/// The 10C, 11C and 15C share one 4 × 10 grid here. Legends are from memory of the real
/// machines and are not checked; each model hides what it lacks and what isn't built yet
/// (programming, complex numbers, matrices, SOLVE and integration) simply does nothing.
enum LayoutSci {
    private static func k(
        _ row: Int, _ col: Int, _ label: String, _ plain: SciAction,
        f: (String, SciAction)? = nil, g: (String, SciAction)? = nil, role: FaceRole = .normal
    ) -> SciKeySpec {
        SciKeySpec(
            row: row, col: col, label: label, plain: plain,
            f: f.map { ($0.0, $0.1) }, g: g.map { ($0.0, $0.1) }, role: role)
    }

    static let keys: [SciKeySpec] = [
        k(0, 0, "√{x}", .sqrt, g: ("{x}²", .square)),
        k(0, 1, "e{x}", .exp, g: ("LN", .ln)),
        k(0, 2, "10{x}", .tenX, g: ("LOG", .log)),
        k(0, 3, "{y}^{x}", .pow, g: ("%", .pct)),
        k(0, 4, "1/{x}", .recip, g: ("Δ%", .deltaPct)),
        k(0, 5, "CHS", .chs, f: ("MATRIX", .matrixKey), g: ("ABS", .abs)),
        k(0, 6, "7", .digit(7), f: ("FIX", .fix), g: ("DEG", .deg)),
        k(0, 7, "8", .digit(8), f: ("SCI", .sci), g: ("RAD", .rad)),
        k(0, 8, "9", .digit(9), f: ("ENG", .eng), g: ("GRD", .grd)),
        k(0, 9, "÷", .div, f: ("SOLVE", .solve), role: .op),

        k(1, 0, "SST", .none, g: ("BST", .none)),
        k(1, 1, "GTO", .none, f: ("HYP", .hyp), g: ("HYP⁻¹", .ahyp)),
        k(1, 2, "SIN", .sin, f: ("DIM", .dim), g: ("SIN⁻¹", .asin)),
        k(1, 3, "COS", .cos, f: ("RESULT", .resultSel), g: ("COS⁻¹", .acos)),
        k(1, 4, "TAN", .tan, g: ("TAN⁻¹", .atan)),
        k(1, 5, "EEX", .eex, f: ("CMPLX", .complexToggle), g: ("π", .pi)),
        k(1, 6, "4", .digit(4), f: ("→R", .toRect), g: ("→P", .toPolar)),
        k(1, 7, "5", .digit(5), f: ("→H.MS", .toHMS), g: ("→H", .fromHMS)),
        k(1, 8, "6", .digit(6), f: ("→RAD", .toRad), g: ("→DEG", .toDeg)),
        k(1, 9, "×", .mul, f: ("∫xy", .integrate), role: .op),

        k(2, 0, "R/S", .none, f: ("P/R", .none)),
        k(2, 1, "GSB", .none, g: ("RTN", .none)),
        k(2, 2, "R↓", .rollDown, f: ("CL PRGM", .none), g: ("R↑", .rollUp)),
        k(2, 3, "{x}≷{y}", .swap, f: ("Re≷Im", .reIm), g: ("TEST", .none)),
        k(2, 4, "CL{x}", .clx, f: ("CL Σ", .clearSigma), g: ("CL REG", .clearReg)),
        k(2, 5, "ENTER", .enter, f: ("→C", .toComplex), g: ("LST{x}", .lastX), role: .enter),
        k(2, 6, "1", .digit(1), f: ("{x̄}", .mean), g: ("{ŷ},r", .regression)),
        k(2, 7, "2", .digit(2), f: ("{s}", .stdev), g: ("C{y},{x}", .comb)),
        k(2, 8, "3", .digit(3), f: ("{x}!", .fact), g: ("P{y},{x}", .perm)),
        k(2, 9, "−", .sub, role: .op),

        k(3, 0, "ON", .on, role: .on),
        k(3, 1, "f", .shiftF, role: .shiftF),
        k(3, 2, "g", .shiftG, role: .shiftG),
        k(3, 3, "STO", .sto),
        k(3, 4, "RCL", .rcl),
        k(3, 6, "0", .digit(0), f: ("FRAC", .frac), g: ("INT", .intg)),
        k(3, 7, "•", .dot, f: ("RND", .rnd)),
        k(3, 8, "Σ+", .sigmaPlus, g: ("Σ−", .sigmaMinus)),
        k(3, 9, "+", .add, role: .op),
    ]
}
