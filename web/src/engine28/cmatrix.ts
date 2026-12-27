// Arithmetic on real and complex arrays as stack objects.

import { badType, checked, fail } from './commands'
import { ArrayFault, matrix, type Arr } from './matrix'
import { real, type Obj } from './objects'

export type ArrObj = { t: 'arr'; v: Arr; im?: Arr }
export type Z = [number, number]

const zeros = (a: Arr) => matrix.shaped(matrix.flat(a).map(() => 0), matrix.size(a))
export const imag = (a: ArrObj): Arr => a.im ?? zeros(a.v)
/** Keeps the imaginary part only when an operand had one. */
export const make = (v: Arr, im?: Arr): ArrObj => (im ? { t: 'arr', v, im } : { t: 'arr', v })
export const isArr = (o: Obj): o is ArrObj => o.t === 'arr'

export const scalarOf = (o: Obj): Z => (o.t === 'real' ? [o.v, 0] : o.t === 'cplx' ? [o.re, o.im] : badType())
export const scalar = ([re, im]: Z, complex: boolean): Obj => (complex ? { t: 'cplx', re: checked(re), im: checked(im) } : real(checked(re)))

export const entries = (a: ArrObj): Obj[] => {
  const im = a.im && matrix.flat(a.im)
  return matrix.flat(a.v).map((v, i) => (im ? { t: 'cplx', re: v, im: im[i]! } : real(v)))
}

export function fromEntries(items: Obj[], shape: number[]): ArrObj {
  const complex = items.some((o) => o.t === 'cplx')
  const z = items.map(scalarOf)
  return make(matrix.shaped(z.map((x) => x[0]), shape), complex ? matrix.shaped(z.map((x) => x[1]), shape) : undefined)
}

const add = (a: Arr, b: Arr) => matrix.zip(a, b, (x, y) => x + y)
const subtract = (a: Arr, b: Arr) => matrix.zip(a, b, (x, y) => x - y)

export function multiply(a: ArrObj, b: ArrObj): ArrObj {
  if (!a.im && !b.im) return make(matrix.times(a.v, b.v))
  const [ai, bi] = [imag(a), imag(b)]
  return make(subtract(matrix.times(a.v, b.v), matrix.times(ai, bi)), add(matrix.times(a.v, bi), matrix.times(ai, b.v)))
}

const rows = (a: Arr): number[][] => (Array.isArray(a[0]) ? (a as number[][]) : (a as number[]).map((v) => [v]))

/** Solves a·x = b. A complex system is the real system twice the size. */
export function solve(a: ArrObj, b: ArrObj): ArrObj {
  if (!a.im && !b.im) return make(matrix.solve(a.v, b.v))
  if (!Array.isArray(a.v[0]) || matrix.size(a.v)[0] !== matrix.size(b.v)[0]) throw new ArrayFault('Invalid Dimension')
  const [ar, ai, br, bi] = [rows(a.v), rows(imag(a)), rows(b.v), rows(imag(b))]
  const big = [...ar.map((r, i) => [...r, ...ai[i]!.map((v) => -v)]), ...ai.map((r, i) => [...r, ...ar[i]!])]
  const x = rows(matrix.solve(big, [...br, ...bi]))
  const n = ar.length
  const column = !Array.isArray(b.v[0])
  const half = (part: number[][]): Arr => (column ? part.map((r) => r[0]!) : part)
  return make(half(x.slice(0, n)), half(x.slice(n)))
}

export function inverse(a: ArrObj): ArrObj {
  const size = matrix.size(a.v)
  if (size.length !== 2) throw new ArrayFault('Invalid Dimension')
  return solve(a, make(rows(a.v).map((r, i) => r.map((_, j) => Number(i === j)))))
}

export const times = ([a, b]: Z, [c, d]: Z): Z => [a * c - b * d, a * d + b * c]
const over = ([a, b]: Z, [c, d]: Z): Z => [(a * c + b * d) / (c * c + d * d), (b * c - a * d) / (c * c + d * d)]

export function determinant(a: ArrObj): Obj {
  if (!a.im) return real(checked(matrix.determinant(a.v)))
  const [n, m] = matrix.size(a.v)
  if (n !== m) throw new ArrayFault('Invalid Dimension')
  const im = rows(imag(a))
  const work: Z[][] = rows(a.v).map((r, i) => r.map((v, j): Z => [v, im[i]![j]!]))
  let det: Z = [1, 0]
  for (let col = 0; col < work.length; col++) {
    let pivot = col
    for (let r = col + 1; r < work.length; r++) if (Math.hypot(...work[r]![col]!) > Math.hypot(...work[pivot]![col]!)) pivot = r
    if (Math.hypot(...work[pivot]![col]!) === 0) return scalar([0, 0], true)
    if (pivot !== col) {
      ;[work[pivot], work[col]] = [work[col]!, work[pivot]!]
      det = [-det[0], -det[1]]
    }
    det = times(det, work[col]![col]!)
    for (let r = col + 1; r < work.length; r++) {
      const k = over(work[r]![col]!, work[col]![col]!)
      work[r] = work[r]!.map((v, j): Z => {
        const p = times(k, work[col]![j]!)
        return [v[0] - p[0], v[1] - p[1]]
      })
    }
  }
  return scalar(det, true)
}

export const conjugate = (a: ArrObj): ArrObj => make(a.v, a.im && matrix.map(a.im, (v) => -v))
export const transpose = (a: ArrObj): ArrObj => conjugate(make(matrix.transpose(a.v), a.im && matrix.transpose(a.im)))
export const magnitudes = (a: ArrObj): Arr => (a.im ? matrix.zip(a.v, a.im, Math.hypot) : a.v)

/** A function of one array, for the keys that work on any object. */
export function arrayFunction(name: string, a: ArrObj): Obj {
  switch (name) {
    case 'NEG': return make(matrix.map(a.v, (x) => -x), a.im && matrix.map(a.im, (x) => -x))
    case 'INV': return inverse(a)
    case 'SQ': return multiply(a, a)
    case 'ABS': return real(checked(matrix.norm(magnitudes(a))))
    case 'CONJ': return conjugate(a)
    default: return badType()
  }
}

/** + - * / between an array and an array or a number. */
export function arrayOperator(name: string, y: Obj, x: Obj): Obj {
  if (isArr(y) && isArr(x)) {
    const complex = Boolean(y.im || x.im)
    if (name === '+') return make(add(y.v, x.v), complex ? add(imag(y), imag(x)) : undefined)
    if (name === '-') return make(subtract(y.v, x.v), complex ? subtract(imag(y), imag(x)) : undefined)
    if (name === '*') return multiply(y, x)
    if (name === '/') return solve(x, y)
    return badType()
  }
  const array = isArr(y) ? y : (x as ArrObj)
  const k = scalarOf(isArr(y) ? x : y)
  if (name !== '*' && !(name === '/' && isArr(y))) return badType()
  if (name === '/' && k[0] === 0 && k[1] === 0) return fail('Infinite Result')
  const complex = Boolean(array.im) || (isArr(y) ? x : y).t === 'cplx'
  const items = entries(array).map((o) => scalar(name === '*' ? times(scalarOf(o), k) : over(scalarOf(o), k), complex))
  return fromEntries(items, matrix.size(array.v))
}

