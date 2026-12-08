// Complex numbers and matrix arithmetic for the 15C (port of SN16C/Sci/ComplexMatrixSci.swift:
// the `Cx` struct and the pure matrix helpers).
import { round10 } from '../engine12c/number'
import type { Matrix } from './types'

export interface Cx {
  re: number
  im: number
}

export const cx = (re: number, im: number): Cx => ({ re, im })
export const cAdd = (a: Cx, b: Cx): Cx => cx(a.re + b.re, a.im + b.im)
export const cSub = (a: Cx, b: Cx): Cx => cx(a.re - b.re, a.im - b.im)
export const cMul = (a: Cx, b: Cx): Cx => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re)
export function cDiv(a: Cx, b: Cx): Cx | null {
  const d = b.re * b.re + b.im * b.im
  if (d === 0) return null
  return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d)
}
export const cModulus = (a: Cx): number => Math.hypot(a.re, a.im)
const isZero = (a: Cx): boolean => a.re === 0 && a.im === 0

export function cExp(a: Cx): Cx {
  const m = Math.exp(a.re)
  return cx(m * Math.cos(a.im), m * Math.sin(a.im))
}
export const cLn = (a: Cx): Cx | null => (isZero(a) ? null : cx(Math.log(cModulus(a)), Math.atan2(a.im, a.re)))
export function cSqrt(a: Cx): Cx {
  if (isZero(a)) return a
  const r = Math.sqrt(cModulus(a))
  const ang = Math.atan2(a.im, a.re) / 2
  return cx(r * Math.cos(ang), r * Math.sin(ang))
}
export function cPow(a: Cx, w: Cx): Cx | null {
  if (isZero(a)) return w.re > 0 ? cx(0, 0) : null
  const l = cLn(a)
  return l ? cExp(cMul(w, l)) : null
}
export const cSin = (a: Cx): Cx => cx(Math.sin(a.re) * Math.cosh(a.im), Math.cos(a.re) * Math.sinh(a.im))
export const cCos = (a: Cx): Cx => cx(Math.cos(a.re) * Math.cosh(a.im), -Math.sin(a.re) * Math.sinh(a.im))

// ---- Matrices

export function transpose(m: Matrix): Matrix {
  const t: Matrix = { rows: m.cols, cols: m.rows, data: new Array<number>(m.data.length).fill(0) }
  for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) t.data[c * m.rows + r] = m.data[r * m.cols + c]!
  return t
}

export function determinant(m: Matrix): number {
  const n = m.rows
  const a = [...m.data]
  let det = 1.0
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col; r < n; r++) if (Math.abs(a[r * n + col]!) > Math.abs(a[pivot * n + col]!)) pivot = r
    if (a[pivot * n + col] === 0) return 0
    if (pivot !== col) {
      for (let c = 0; c < n; c++) {
        const tmp = a[pivot * n + c]!
        a[pivot * n + c] = a[col * n + c]!
        a[col * n + c] = tmp
      }
      det = -det
    }
    det *= a[col * n + col]!
    for (let r = col + 1; r < Math.max(n, col + 1); r++) {
      const f = a[r * n + col]! / a[col * n + col]!
      for (let c = col; c < n; c++) a[r * n + c] = a[r * n + c]! - f * a[col * n + c]!
    }
  }
  return det
}

/** Solves A · X = B by Gauss–Jordan elimination with partial pivoting; null if A is singular. */
export function solveSystem(a: Matrix, b: Matrix): Matrix | null {
  const n = a.rows
  if (a.cols !== n || b.rows !== n) return null
  const m = [...a.data]
  const rhs = [...b.data]
  const w = b.cols
  const scale = Math.max(Math.max(...a.data.map((v) => Math.abs(v))), 1e-300)
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col; r < n; r++) if (Math.abs(m[r * n + col]!) > Math.abs(m[pivot * n + col]!)) pivot = r
    if (Math.abs(m[pivot * n + col]!) < 1e-13 * scale) return null
    if (pivot !== col) {
      for (let c = 0; c < n; c++) {
        const tmp = m[pivot * n + c]!
        m[pivot * n + c] = m[col * n + c]!
        m[col * n + c] = tmp
      }
      for (let c = 0; c < w; c++) {
        const tmp = rhs[pivot * w + c]!
        rhs[pivot * w + c] = rhs[col * w + c]!
        rhs[col * w + c] = tmp
      }
    }
    const p = m[col * n + col]!
    for (let c = 0; c < n; c++) m[col * n + c] = m[col * n + c]! / p
    for (let c = 0; c < w; c++) rhs[col * w + c] = rhs[col * w + c]! / p
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const f = m[r * n + col]!
      if (f === 0) continue
      for (let c = 0; c < n; c++) m[r * n + c] = m[r * n + c]! - f * m[col * n + c]!
      for (let c = 0; c < w; c++) rhs[r * w + c] = rhs[r * w + c]! - f * rhs[col * w + c]!
    }
  }
  return { rows: n, cols: w, data: rhs.map((v) => round10(v)) }
}

export function identity(n: number): Matrix {
  const m: Matrix = { rows: n, cols: n, data: new Array<number>(n * n).fill(0) }
  for (let k = 0; k < n; k++) m.data[k * n + k] = 1
  return m
}
