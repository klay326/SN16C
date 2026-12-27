// Real vectors and matrices.

export type Arr = number[] | number[][]

export class ArrayFault extends Error {}
const bad = (message = 'Invalid Dimension'): never => {
  throw new ArrayFault(message)
}
const tidy = (v: number) => (Number.isFinite(v) ? (Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(12))) : bad('Overflow'))

const isMatrix = (a: Arr): a is number[][] => Array.isArray(a[0])
const rows = (a: Arr): number[][] => (isMatrix(a) ? a : a.map((v) => [v]))
const size = (a: Arr): number[] => (isMatrix(a) ? [a.length, a[0]!.length] : [a.length])
const flat = (a: Arr): number[] => (isMatrix(a) ? a.flat() : [...a])
const shaped = (items: number[], shape: number[]): Arr =>
  shape.length === 1 ? items : Array.from({ length: shape[0]! }, (_, i) => items.slice(i * shape[1]!, (i + 1) * shape[1]!))
const map = (a: Arr, f: (v: number) => number): Arr => shaped(flat(a).map((v) => tidy(f(v))), size(a))

function zip(a: Arr, b: Arr, f: (x: number, y: number) => number): Arr {
  if (size(a).join() !== size(b).join()) return bad()
  const other = flat(b)
  return shaped(flat(a).map((v, i) => tidy(f(v, other[i]!))), size(a))
}

const transpose = (a: Arr): number[][] => {
  const m = rows(a)
  return m[0]!.map((_, j) => m.map((r) => r[j]!))
}

function times(a: Arr, b: Arr): Arr {
  const x = isMatrix(a) ? a : bad()
  const y = rows(b)
  if (x[0]!.length !== y.length) return bad()
  const result = x.map((r) => y[0]!.map((_, j) => tidy(r.reduce((sum, v, k) => sum + v * y[k]![j]!, 0))))
  return isMatrix(b) ? result : result.map((r) => r[0]!)
}

/** Gauss-Jordan elimination on a, carrying b along. Returns the determinant and the solution. */
function eliminate(a: Arr, b: number[][]): { det: number; x: number[][] } {
  if (!isMatrix(a) || a.length !== a[0]!.length || b.length !== a.length) return bad()
  const n = a.length
  const m = a.map((r, i) => [...r, ...b[i]!])
  const scale = Math.max(...a.flat().map(Math.abs))
  let det = 1
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r
    if (Math.abs(m[pivot]![col]!) <= scale * 1e-12) return { det: 0, x: [] }
    if (pivot !== col) {
      ;[m[pivot], m[col]] = [m[col]!, m[pivot]!]
      det = -det
    }
    const lead = m[col]![col]!
    det *= lead
    m[col] = m[col]!.map((v) => v / lead)
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const k = m[r]![col]!
      m[r] = m[r]!.map((v, j) => v - k * m[col]![j]!)
    }
  }
  return { det, x: m.map((r) => r.slice(n).map(tidy)) }
}

function solve(a: Arr, b: Arr): Arr {
  const { det, x } = eliminate(a, rows(b))
  if (det === 0) return bad('Infinite Result')
  return isMatrix(b) ? x : x.map((r) => r[0]!)
}

const inverse = (a: Arr): number[][] => solve(a, size(a).length === 2 ? rows(a).map((r, i) => r.map((_, j) => Number(i === j))) : bad()) as number[][]

const vector = (a: Arr): number[] => (isMatrix(a) ? bad() : a)

export const matrix = {
  size, flat, shaped, map, zip, transpose, times, solve, inverse,
  determinant: (a: Arr) => tidy(eliminate(a, rows(a).map(() => [])).det),
  norm: (a: Arr) => Math.hypot(...flat(a)),
  rowNorm: (a: Arr) => Math.max(...rows(a).map((r) => r.reduce((s, v) => s + Math.abs(v), 0))),
  dot: (a: Arr, b: Arr) => {
    const other = flat(b)
    return size(a).join() === size(b).join() ? flat(a).reduce((s, v, i) => s + v * other[i]!, 0) : bad()
  },
  cross: (a: Arr, b: Arr): number[] => {
    const [x, y] = [vector(a), vector(b)]
    if (x.length > 3 || y.length > 3) return bad()
    const [a1 = 0, a2 = 0, a3 = 0] = x
    const [b1 = 0, b2 = 0, b3 = 0] = y
    return [a2 * b3 - a3 * b2, a3 * b1 - a1 * b3, a1 * b2 - a2 * b1].map(tidy)
  },
}
