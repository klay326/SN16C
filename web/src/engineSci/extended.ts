// 15C complex-number and matrix operations (port of the `CalculatorSci` extension in
// SN16C/Sci/ComplexMatrixSci.swift). They act on the engine through its public stack fields.
import { overflows, round10 } from '../engine12c/number'
import type { CalculatorSci, LcdSci } from './calculator'
import {
  cAdd, cCos, cDiv, cExp, cLn, cModulus, cMul, cPow, cSin, cSqrt, cSub, cx, determinant, identity, solveSystem, transpose, type Cx,
} from './complex'
import { digitOfAction, emptyMatrix, emptySlot, type Matrix, type Pending, type SciAction } from './types'

/** Functions that act on numbers (and so on matrices or complex numbers). */
function isMathAction(a: SciAction): boolean {
  switch (a) {
    case 'add': case 'sub': case 'mul': case 'div': case 'pow': case 'sqrt': case 'square': case 'exp': case 'tenX':
    case 'recip': case 'ln': case 'log': case 'sin': case 'cos': case 'tan': case 'asin': case 'acos': case 'atan':
    case 'abs': case 'chs': case 'fact': case 'intg': case 'frac': case 'rnd': case 'pct': case 'deltaPct':
    case 'hyp': case 'ahyp': case 'toRect': case 'toPolar': case 'toHMS': case 'fromHMS': case 'toRad': case 'toDeg':
      return true
    default:
      return false
  }
}

/**
 * 15C-only actions, and the ordinary ones when X or Y holds a matrix or complex mode is on.
 * Returns null to let the ordinary real-number code run.
 */
export function extendedAction(c: CalculatorSci, a: SciAction): boolean | null {
  switch (a) {
    case 'complexToggle':
      c.endEntry()
      c.complexMode = !c.complexMode
      if (!c.complexMode) {
        c.sx = { ...c.sx, im: 0 }; c.sy = { ...c.sy, im: 0 }; c.sz = { ...c.sz, im: 0 }
        c.st = { ...c.st, im: 0 }; c.sLast = { ...c.sLast, im: 0 }
      }
      return true
    case 'reIm': {
      c.endEntry()
      if (!c.complexMode) return false
      const re = c.x
      c.x = c.sx.im
      c.sx = { ...c.sx, im: re }
      return true
    }
    case 'toComplex': {
      c.endEntry()
      if (!c.complexMode) return false
      const re = c.y
      const im = c.x
      c.lastXValue = c.x
      c.sLast = c.sx
      c.x = re
      c.sx = { im, matrix: null }
      c.y = c.z; c.sy = c.sz; c.z = c.t; c.sz = c.st
      c.liftEnabled = true
      return true
    }
    case 'matrixKey': c.endEntry(); c.pending = { kind: 'matrix', what: 'cmd' }; return true
    case 'dim': c.endEntry(); c.pending = { kind: 'matrix', what: 'dim' }; return true
    case 'resultSel': c.endEntry(); c.pending = { kind: 'matrix', what: 'result' }; return true
    case 'solve': c.endEntry(); c.gotoDigits = ''; c.lineAction = 2; return true
    case 'integrate': c.endEntry(); c.gotoDigits = ''; c.lineAction = 3; return true
    default: break
  }
  if (!isMathAction(a)) return null
  if (c.entry !== null && a === 'chs') return null // sign of the number being keyed
  if (c.entry !== null) c.endEntry()
  if (c.sx.matrix !== null || c.sy.matrix !== null) return matrixOperation(c, a)
  if (!c.complexMode) return null
  return complexOperation(c, a)
}

function putComplex(c: CalculatorSci, r: Cx | null, drop: boolean): boolean {
  if (!r || !Number.isFinite(r.re) || !Number.isFinite(r.im) || overflows(r.re) || overflows(r.im)) {
    c.fail(0)
    return false
  }
  c.lastXValue = c.x
  c.sLast = c.sx
  c.x = round10(r.re)
  c.sx = { im: round10(r.im), matrix: null }
  if (drop) {
    c.y = c.z; c.sy = c.sz; c.z = c.t; c.sz = c.st
  }
  c.liftEnabled = true
  return true
}

function complexOperation(c: CalculatorSci, a: SciAction): boolean | null {
  const z1 = cx(c.x, c.sx.im)
  const z2 = cx(c.y, c.sy.im)
  const ln10 = cx(Math.log(10), 0)
  switch (a) {
    case 'add': return putComplex(c, cAdd(z2, z1), true)
    case 'sub': return putComplex(c, cSub(z2, z1), true)
    case 'mul': return putComplex(c, cMul(z2, z1), true)
    case 'div': return putComplex(c, cDiv(z2, z1), true)
    case 'pow': return putComplex(c, cPow(z2, z1), true)
    case 'sqrt': return putComplex(c, cSqrt(z1), false)
    case 'square': return putComplex(c, cMul(z1, z1), false)
    case 'exp': return putComplex(c, cExp(z1), false)
    case 'tenX': return putComplex(c, cExp(cMul(z1, ln10)), false)
    case 'recip': return putComplex(c, cDiv(cx(1, 0), z1), false)
    case 'ln': return putComplex(c, cLn(z1), false)
    case 'log': {
      const l = cLn(z1)
      return putComplex(c, l ? cDiv(l, ln10) : null, false)
    }
    case 'sin': return putComplex(c, cSin(z1), false)
    case 'cos': return putComplex(c, cCos(z1), false)
    case 'tan': return putComplex(c, cDiv(cSin(z1), cCos(z1)), false)
    case 'chs': return putComplex(c, cx(-z1.re, -z1.im), false)
    case 'abs':
      c.lastXValue = c.x
      c.sLast = c.sx
      c.x = round10(cModulus(z1))
      c.sx = emptySlot()
      c.liftEnabled = true
      return true
    default:
      // Functions the 15C has no complex form for here: real only.
      return null
  }
}

// ---- Matrices

const LETTERS: Partial<Record<SciAction, number>> = { sqrt: 0, exp: 1, tenX: 2, pow: 3, recip: 4 }
const NAMES = ['A', 'b', 'C', 'd', 'E']

const elementCount = (c: CalculatorSci): number => c.matrices.reduce((n, m) => n + m.rows * m.cols, 0)

/** STO or RCL followed by a matrix letter (the A–E keys), or by MATRIX then a letter. */
export function matrixElementPending(c: CalculatorSci, p: Pending, action: SciAction): boolean | null {
  if (c.variant !== 'c15') return null
  if (!((p.kind === 'store' || p.kind === 'recall') && p.op === null && !p.dot)) return null
  if (action === 'chs') {
    c.pending = { kind: 'matrix', what: p.kind === 'store' ? 'sto' : 'rcl' }
    return true
  }
  const i = LETTERS[action]
  if (i === undefined) return null
  c.pending = null
  const m = c.matrices[i]!
  if (m.rows <= 0) {
    c.fail(11)
    return false
  }
  const k = c.pointers[i]! % m.data.length
  if (p.kind === 'store') {
    m.data[k] = c.x
  } else {
    c.pushForNewValue()
    c.x = m.data[k]!
    c.liftEnabled = true
  }
  c.pointers[i] = (k + 1) % m.data.length
  return true
}

export function performMatrixPending(c: CalculatorSci, kind: string, action: SciAction): boolean {
  c.pending = null
  if (kind === 'cmd') {
    const d = digitOfAction(action)
    return d === null ? false : matrixCommand(c, d)
  }
  const i = LETTERS[action]
  if (i === undefined) return false
  switch (kind) {
    case 'dim': {
      if (!(c.y >= 1 && c.x >= 1 && c.y === Math.round(c.y) && c.x === Math.round(c.x) && c.y <= 64 && c.x <= 64)) {
        c.fail(11)
        return false
      }
      const r = c.y
      const cols = c.x
      if (elementCount(c) - c.matrices[i]!.rows * c.matrices[i]!.cols + r * cols > 64) {
        c.fail(10)
        return false
      }
      c.matrices[i] = { rows: r, cols, data: new Array<number>(r * cols).fill(0) }
      c.pointers[i] = 0
      break
    }
    case 'result':
      c.resultMatrix = i
      break
    case 'sto': {
      const source = c.sx.matrix
      if (source === null) {
        c.fail(11)
        return false
      }
      const m = c.matrices[source]!
      c.matrices[i] = { rows: m.rows, cols: m.cols, data: [...m.data] }
      c.pointers[i] = 0
      break
    }
    default: // rcl
      if (c.matrices[i]!.rows <= 0) {
        c.fail(11)
        return false
      }
      c.pushForNewValue()
      c.x = 0
      c.sx = { im: 0, matrix: i }
      c.liftEnabled = true
  }
  return true
}

function matrixCommand(c: CalculatorSci, d: number): boolean {
  switch (d) {
    case 0:
      c.matrices = Array.from({ length: 5 }, emptyMatrix)
      c.pointers = new Array<number>(5).fill(0)
      return true
    case 1:
      c.pointers = new Array<number>(5).fill(0)
      return true
    case 2: case 7: case 8: case 9: {
      const source = c.sx.matrix
      if (source === null) {
        c.fail(11)
        return false
      }
      const m = c.matrices[source]!
      switch (d) {
        case 2: return placeMatrixResult(c, transpose(m), [source], false)
        case 7: return putScalar(c, Math.sqrt(m.data.reduce((s, v) => s + v * v, 0)))
        case 8: {
          const sums: number[] = []
          for (let r = 0; r < m.rows; r++) {
            let s = 0
            for (let k = 0; k < m.cols; k++) s += Math.abs(m.data[r * m.cols + k]!)
            sums.push(s)
          }
          return putScalar(c, sums.length ? Math.max(...sums) : 0)
        }
        default:
          if (m.rows !== m.cols) {
            c.fail(11)
            return false
          }
          return putScalar(c, determinant(m))
      }
    }
    default:
      return false
  }
}

function putScalar(c: CalculatorSci, v: number): boolean {
  c.lastXValue = c.x
  c.sLast = c.sx
  return c.setX(v)
}

/** Stores a matrix result in the RESULT matrix (or a free one) and puts its descriptor in X. */
function placeMatrixResult(c: CalculatorSci, m: Matrix, operands: number[], drop: boolean): boolean {
  let target: number | null = c.resultMatrix
  if (target === null) {
    const all = [0, 1, 2, 3, 4]
    target = all.find((k) => !operands.includes(k) && c.matrices[k]!.rows === 0) ?? all.find((k) => !operands.includes(k)) ?? null
  }
  if (target === null) {
    c.fail(11)
    return false
  }
  const i = target
  if (elementCount(c) - c.matrices[i]!.rows * c.matrices[i]!.cols + m.rows * m.cols > 64) {
    c.fail(10)
    return false
  }
  c.matrices[i] = { rows: m.rows, cols: m.cols, data: m.data.map((v) => round10(v)) }
  c.pointers[i] = 0
  c.lastXValue = c.x
  c.sLast = c.sx
  c.x = 0
  c.sx = { im: 0, matrix: i }
  if (drop) {
    c.y = c.z; c.sy = c.sz; c.z = c.t; c.sz = c.st
  }
  c.liftEnabled = true
  return true
}

function matrixOperation(c: CalculatorSci, a: SciAction): boolean {
  const xm = c.sx.matrix !== null ? c.matrices[c.sx.matrix]! : null
  const ym = c.sy.matrix !== null ? c.matrices[c.sy.matrix]! : null
  const used = [c.sx.matrix, c.sy.matrix].filter((v): v is number => v !== null)
  switch (a) {
    case 'recip': {
      if (!xm) return false
      if (xm.rows !== xm.cols) {
        c.fail(11)
        return false
      }
      const inv = solveSystem(xm, identity(xm.rows))
      if (!inv) {
        c.fail(3)
        return false
      }
      return placeMatrixResult(c, inv, used, false)
    }
    case 'add': case 'sub': {
      if (!xm || !ym) return false
      if (xm.rows !== ym.rows || xm.cols !== ym.cols) {
        c.fail(11)
        return false
      }
      const r: Matrix = { rows: ym.rows, cols: ym.cols, data: [...ym.data] }
      for (let k = 0; k < r.data.length; k++) r.data[k] = a === 'add' ? ym.data[k]! + xm.data[k]! : ym.data[k]! - xm.data[k]!
      return placeMatrixResult(c, r, used, true)
    }
    case 'mul': {
      if (xm && ym) {
        if (ym.cols !== xm.rows) {
          c.fail(11)
          return false
        }
        const r: Matrix = { rows: ym.rows, cols: xm.cols, data: new Array<number>(ym.rows * xm.cols).fill(0) }
        for (let i = 0; i < ym.rows; i++) {
          for (let j = 0; j < xm.cols; j++) {
            let s = 0
            for (let k = 0; k < ym.cols; k++) s += ym.data[i * ym.cols + k]! * xm.data[k * xm.cols + j]!
            r.data[i * xm.cols + j] = s
          }
        }
        return placeMatrixResult(c, r, used, true)
      }
      if (xm) { // scalar in Y times matrix in X
        return placeMatrixResult(c, { rows: xm.rows, cols: xm.cols, data: xm.data.map((v) => v * c.y) }, used, true)
      }
      if (ym) {
        return placeMatrixResult(c, { rows: ym.rows, cols: ym.cols, data: ym.data.map((v) => v * c.x) }, used, true)
      }
      return false
    }
    case 'div': {
      if (xm && ym) { // Y ÷ X = X⁻¹ · Y
        if (xm.rows !== xm.cols || xm.rows !== ym.rows) {
          c.fail(11)
          return false
        }
        const r = solveSystem(xm, ym)
        if (!r) {
          c.fail(3)
          return false
        }
        return placeMatrixResult(c, r, used, true)
      }
      if (ym && !xm) { // matrix ÷ scalar
        if (c.x === 0) {
          c.fail(0)
          return false
        }
        return placeMatrixResult(c, { rows: ym.rows, cols: ym.cols, data: ym.data.map((v) => v / c.x) }, used, true)
      }
      return false
    }
    default:
      return false // no other function takes a matrix
  }
}

/** The display of a matrix descriptor: its letter and dimensions, like " A  2  2". */
export function matrixDescriptorLcd(c: CalculatorSci, index: number, base: LcdSci): LcdSci {
  const lcd = base
  const m = c.matrices[index]!
  lcd.cells[2]!.char = NAMES[index]!
  const r = String(m.rows)
  const cols = String(m.cols)
  ;[...r].forEach((ch, k) => { lcd.cells[6 - r.length + 1 + k]!.char = ch })
  ;[...cols].forEach((ch, k) => { lcd.cells[10 - cols.length + 1 + k]!.char = ch })
  return lcd
}
