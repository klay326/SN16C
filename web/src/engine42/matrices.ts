// Matrices: creating, indexing, editing and the linear algebra.

import { arrayOperator, determinant, inverse, transpose, type ArrObj } from '../engine28/cmatrix'
import type { Arg, Calculator42 } from './calculator'
import { define } from './functions'
import { err, num, tidy, type Obj } from './value'

const matrix = (v: Obj): ArrObj => (v.t === 'arr' ? v : err('Invalid Type'))
const rows = (m: ArrObj) => m.v as number[][]
const imaginary = (m: ArrObj) => m.im as number[][] | undefined
const shape = (m: ArrObj): [number, number] => [rows(m).length, rows(m)[0]!.length]
const zeros = (r: number, c: number) => Array.from({ length: r }, () => Array<number>(c).fill(0))

function element(m: ArrObj, i: number, j: number): Obj {
  const re = rows(m)[i - 1]?.[j - 1]
  if (re === undefined) return err('Dimension Error')
  const im = imaginary(m)
  return im ? { t: 'cplx', re, im: im[i - 1]![j - 1]! } : num(re)
}
function withElement(m: ArrObj, i: number, j: number, v: Obj): ArrObj {
  if (v.t !== 'real' && v.t !== 'cplx') return err('Invalid Type')
  element(m, i, j)
  const re = rows(m).map((r) => [...r])
  const im = imaginary(m)?.map((r) => [...r]) ?? (v.t === 'cplx' ? zeros(...shape(m)) : undefined)
  re[i - 1]![j - 1] = v.t === 'real' ? v.v : v.re
  if (im) im[i - 1]![j - 1] = v.t === 'real' ? 0 : v.im
  return im ? { t: 'arr', v: re, im } : { t: 'arr', v: re }
}
/** A matrix of the new size keeping the elements in order, as DIM does. */
function sized(old: ArrObj | null, r: number, c: number): ArrObj {
  if (r < 1 || c < 1 || r * c > 1000) return err('Dimension Error')
  const fill = (part: number[][] | undefined) => {
    const flat = part?.flat() ?? []
    return Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => flat[i * c + j] ?? 0))
  }
  return old?.im ? { t: 'arr', v: fill(rows(old)), im: fill(imaginary(old)) } : { t: 'arr', v: fill(old ? rows(old) : undefined) }
}

const variable = (arg: Arg): string => ('name' in arg ? arg.name : err('Invalid Data'))
const indexedName = (c: Calculator42) => c.editor?.name ?? c.indexed
function indexed(c: Calculator42): ArrObj {
  const name = indexedName(c)
  if (!name) return err('Nonexistent')
  return matrix(c.vars.get(name) ?? err('Nonexistent'))
}
const current = (c: Calculator42) => (c.editor && c.editor.name === null ? matrix(c.x) : indexed(c))
function replace(c: Calculator42, m: ArrObj): void {
  if (c.editor && c.editor.name === null) c.x = m
  else c.vars.set(indexedName(c)!, m)
}

define('NEWMA', (c) => {
  c.combine(sized(null, c.integer(c.y), c.integer()))
})
define('DIM', (c, arg) => {
  const name = variable(arg)
  const old = c.vars.get(name)
  c.vars.set(name, sized(old?.t === 'arr' ? old : null, c.integer(c.y), c.integer()))
}, { param: 'variable' })
define('DIM?', (c) => {
  const [r, k] = shape(matrix(c.x))
  c.lastx = c.x
  c.x = num(r)
  c.lift = true
  c.push(num(k))
})
define('INDEX', (c, arg) => {
  const name = variable(arg)
  matrix(c.vars.get(name) ?? err('Nonexistent'))
  c.indexed = name
  c.i = c.j = 1
}, { param: 'matrix' })
define('STOIJ', (c) => {
  const [i, j] = [c.integer(c.y), c.integer()]
  element(indexed(c), i, j)
  ;[c.i, c.j] = [i, j]
})
define('RCLIJ', (c) => {
  indexed(c)
  c.push(num(c.i))
  c.push(num(c.j))
})
define('STOEL', (c) => void c.vars.set(indexedName(c)!, withElement(indexed(c), c.i, c.j, c.x)))
define('RCLEL', (c) => c.push(element(indexed(c), c.i, c.j)))

/** Moves the index pointer, wrapping round, and growing the matrix when GROW is on. */
function move(c: Calculator42, di: number, dj: number): void {
  let m = current(c)
  const [r, k] = shape(m)
  let i = c.editor ? c.editor.i : c.i
  let j = c.editor ? c.editor.j : c.j
  c.setFlag(76, false)
  c.setFlag(77, false)
  if (dj) {
    j += dj
    if (j > k) {
      if (i === r && c.grow) {
        m = sized(m, r + 1, k)
        replace(c, m)
        i = r + 1
      } else {
        i = i === r ? 1 : i + 1
        c.setFlag(76, true)
        if (i === 1) c.setFlag(77, true)
      }
      j = 1
    } else if (j < 1) {
      j = k
      i = i === 1 ? r : i - 1
      c.setFlag(76, true)
    }
  } else {
    i += di
    if (i > r) {
      i = 1
      j = j === k ? 1 : j + 1
      c.setFlag(76, true)
    } else if (i < 1) {
      i = r
      j = j === 1 ? k : j - 1
      c.setFlag(76, true)
    }
  }
  if (c.editor) c.editor = { ...c.editor, i, j, value: element(m, i, j) }
  else [c.i, c.j] = [i, j]
}
for (const [name, di, dj] of [['I+', 1, 0], ['I-', -1, 0], ['J+', 0, 1], ['J-', 0, -1]] as const) define(name, (c) => move(c, di, dj))

/** The editor stores the shown value before it moves. */
const keep = (c: Calculator42) => {
  const e = c.editor ?? err('Nonexistent')
  replace(c, withElement(current(c), e.i, e.j, e.value))
}
for (const [name, di, dj] of [['←', 0, -1], ['→', 0, 1], ['↑', -1, 0], ['↓', 1, 0]] as const) define(name, (c) => {
  keep(c)
  move(c, di, dj)
}, { immediate: true })
define('OLD', (c) => {
  if (c.editor) c.editor.value = element(current(c), c.editor.i, c.editor.j)
  else c.push(element(indexed(c), c.i, c.j))
}, { immediate: true })
define('GOTO', (c) => {
  if (!c.editor) return
  keep(c)
  const [i, j] = [c.integer(c.y), c.integer()]
  c.editor = { ...c.editor, i, j, value: element(current(c), i, j) }
}, { immediate: true })
define('EDITEXIT', (c) => {
  keep(c)
  c.editor = null
}, { immediate: true })
define('EDIT', (c) => void (c.editor = { name: null, i: 1, j: 1, value: element(matrix(c.x), 1, 1) }), { immediate: true })
define('EDITN', (c, arg) => {
  const name = variable(arg)
  const m = matrix(c.vars.get(name) ?? err('Nonexistent'))
  c.editor = { name, i: 1, j: 1, value: element(m, 1, 1) }
}, { param: 'matrix', immediate: true })
define('GROW', (c) => void (c.grow = true), { immediate: true })
define('WRAP', (c) => void (c.grow = false), { immediate: true })

function insertRow(c: Calculator42, remove: boolean): void {
  const m = current(c)
  const i = c.editor ? c.editor.i : c.i
  const edit = (part: number[][]) => {
    const out = part.map((r) => [...r])
    if (remove) out.splice(i - 1, 1)
    else out.splice(i - 1, 0, Array<number>(shape(m)[1]).fill(0))
    return out
  }
  if (remove && shape(m)[0] === 1) return err('Dimension Error')
  const next: ArrObj = m.im ? { t: 'arr', v: edit(rows(m)), im: edit(imaginary(m)!) } : { t: 'arr', v: edit(rows(m)) }
  replace(c, next)
  const row = Math.min(i, shape(next)[0])
  if (c.editor) c.editor = { ...c.editor, i: row, value: element(next, row, c.editor.j) }
  else c.i = row
}
define('INSR', (c) => insertRow(c, false), { immediate: true })
define('DELR', (c) => insertRow(c, true), { immediate: true })
define('R<>R', (c) => {
  const [a, b] = [c.integer(c.y), c.integer()]
  const m = indexed(c)
  element(m, a, 1)
  element(m, b, 1)
  const swap = (part: number[][]) => part.map((_, i) => part[i === a - 1 ? b - 1 : i === b - 1 ? a - 1 : i]!)
  c.vars.set(c.indexed!, m.im ? { t: 'arr', v: swap(rows(m)), im: swap(imaginary(m)!) } : { t: 'arr', v: swap(rows(m)) })
})
define('PUTM', (c) => {
  const part = matrix(c.x)
  const m = indexed(c)
  let out = m
  rows(part).forEach((r, i) => r.forEach((_, j) => (out = withElement(out, c.i + i, c.j + j, element(part, i + 1, j + 1)))))
  c.vars.set(c.indexed!, out)
})
define('GETM', (c) => {
  const [r, k] = [c.integer(c.y), c.integer()]
  const m = indexed(c)
  let out = sized(null, r, k)
  for (let i = 0; i < r; i++) for (let j = 0; j < k; j++) out = withElement(out, i + 1, j + 1, element(m, c.i + i, c.j + j))
  c.combine(out)
})

define('INVRT', (c) => c.result(inverse(matrix(c.x))))
define('DET', (c) => c.result(determinant(matrix(c.x))))
define('TRAN', (c) => {
  // Transposes without conjugating.
  const m = matrix(c.x)
  const t = transpose({ t: 'arr', v: rows(m) })
  c.result(m.im ? { t: 'arr', v: t.v, im: transpose({ t: 'arr', v: imaginary(m)! }).v } : t)
})
const vector = (v: Obj): number[] => {
  if (v.t === 'cplx') return [v.re, v.im]
  return rows(matrix(v)).flat()
}
define('DOT', (c) => {
  const [a, b] = [vector(c.y), vector(c.x)]
  if (a.length !== b.length) return err('Dimension Error')
  c.combine(num(tidy(a.reduce((s, v, k) => s + v * b[k]!, 0))))
})
define('CROSS', (c) => {
  const pad = (v: number[]) => (v.length > 3 ? err('Dimension Error') : [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0])
  const [a, b] = [pad(vector(c.y)), pad(vector(c.x))]
  c.combine({ t: 'arr', v: [[a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!].map(tidy)] })
})
const norm = (values: number[]) => Math.hypot(...values)
define('UVEC', (c) => {
  if (c.x.t === 'cplx') {
    const r = Math.hypot(c.x.re, c.x.im)
    return r === 0 ? err('Invalid Data') : c.result({ t: 'cplx', re: tidy(c.x.re / r), im: tidy(c.x.im / r) })
  }
  const m = matrix(c.x)
  const r = norm(rows(m).flat())
  if (r === 0) return err('Invalid Data')
  c.result({ t: 'arr', v: rows(m).map((row) => row.map((v) => tidy(v / r))) })
})
const magnitude = (m: ArrObj) => rows(m).map((r, i) => r.map((v, j) => Math.hypot(v, imaginary(m)?.[i]![j] ?? 0)))
define('FNRM', (c) => c.result(num(tidy(norm(magnitude(matrix(c.x)).flat())))))
define('RNRM', (c) => c.result(num(tidy(Math.max(...magnitude(matrix(c.x)).map((r) => r.reduce((a, b) => a + b, 0)))))))
define('RSUM', (c) => c.result({ t: 'arr', v: rows(matrix(c.x)).map((r) => [tidy(r.reduce((a, b) => a + b, 0))]) }))

define('SIMQ', (c, arg) => {
  const a = c.target(arg)
  const n = 'n' in a ? a.n : err('Invalid Data')
  const keepOr = (name: string, r: number, k: number) => {
    const old = c.vars.get(name)
    c.vars.set(name, sized(old?.t === 'arr' ? old : null, r, k))
  }
  keepOr('MATA', n, n)
  keepOr('MATB', n, 1)
  keepOr('MATX', n, 1)
  c.openMenu('SIMQ')
}, { param: 'digits', immediate: true })
define('SIMQX', (c) => {
  const [a, b] = [matrix(c.vars.get('MATA') ?? err('Nonexistent')), matrix(c.vars.get('MATB') ?? err('Nonexistent'))]
  const x = arrayOperator('/', b, a)
  c.vars.set('MATX', x)
  c.push(x)
}, { immediate: true })

/** The editor's line: row, column and element. */
export function display(c: Calculator42): string {
  const e = c.editor!
  return `${e.i}:${e.j}=${c.entry !== null ? `${c.entry}_` : c.format(e.value)}`
}
