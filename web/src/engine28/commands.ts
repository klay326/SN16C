// The commands that work only on the stack and the objects on it.

import { call, collect, derivative, expand, names, num, simplify, type Node } from './algebra'
import { real, type Obj } from './objects'
import type { Calculator28 } from './calculator'
import { matrix } from './matrix'

export class Fault extends Error {}
export const fail = (message: string): never => {
  throw new Fault(message)
}
export const badType = (): never => fail('Bad Argument Type')

export type Command = (c: Calculator28) => void

export function checked(v: number): number {
  if (Number.isNaN(v)) return fail('Undefined Result')
  if (!Number.isFinite(v)) return fail('Overflow')
  return v === 0 ? 0 : Number(v.toPrecision(12))
}

const out = (v: number): Obj => real(checked(v))
const cplx = (re: number, im: number): Obj => ({ t: 'cplx', re: checked(re), im: checked(im) })

type C = [number, number]
const cmul = ([a, b]: C, [c, d]: C): C => [a * c - b * d, a * d + b * c]
const cdiv = ([a, b]: C, [c, d]: C): C => {
  const q = c * c + d * d
  return q === 0 ? fail('Infinite Result') : [(a * c + b * d) / q, (b * c - a * d) / q]
}
const cexp = ([a, b]: C): C => [Math.exp(a) * Math.cos(b), Math.exp(a) * Math.sin(b)]
const cln = ([a, b]: C): C => (a === 0 && b === 0 ? fail('Infinite Result') : [Math.log(Math.hypot(a, b)), Math.atan2(b, a)])
const csqrt = ([a, b]: C): C => {
  const r = Math.hypot(a, b)
  const re = Math.sqrt((r + a) / 2)
  const im = Math.sqrt((r - a) / 2)
  return [re, b < 0 ? -im : im]
}
const csin = ([a, b]: C): C => [Math.sin(a) * Math.cosh(b), Math.cos(a) * Math.sinh(b)]
const ccos = ([a, b]: C): C => [Math.cos(a) * Math.cosh(b), -Math.sin(a) * Math.sinh(b)]

export function gamma(x: number): number {
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x))
  const c = [0.9999999999998099, 676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7]
  const n = x - 1
  let a = c[0]!
  for (let i = 1; i < 9; i++) a += c[i]! / (n + i)
  const t = n + 7.5
  return Math.sqrt(2 * Math.PI) * Math.pow(t, n + 0.5) * Math.exp(-t) * a
}

function factorial(x: number): number {
  if (!Number.isInteger(x)) return gamma(x + 1)
  if (x < 0) return fail('Infinite Result')
  let v = 1
  for (let i = 2; i <= x && Number.isFinite(v); i++) v *= i
  return v
}

const toHms = (x: number) => {
  const a = Math.abs(x)
  const h = Math.floor(a)
  const seconds = Number(((a - h) * 3600).toFixed(6))
  const m = Math.floor(seconds / 60)
  return Math.sign(x) * (h + m / 100 + (seconds - m * 60) / 10000)
}
const fromHms = (x: number) => {
  const a = Math.abs(x)
  const h = Math.floor(a)
  const m = Math.floor((a - h) * 100 + 1e-9)
  return Math.sign(x) * (h + m / 60 + ((a - h) * 100 - m) / 36)
}

/** Functions of one real number, by command name. */
function realFunction(name: string, angle: number): ((x: number) => number) | undefined {
  const trig = (f: (r: number) => number) => (x: number) => {
    const v = f(x * angle)
    return Math.abs(v) < 1e-12 ? 0 : v
  }
  const arc = (f: (x: number) => number) => (x: number) => f(x) / angle
  switch (name) {
    case 'NEG': return (x) => -x
    case 'INV': return (x) => (x === 0 ? fail('Infinite Result') : 1 / x)
    case 'SQ': return (x) => x * x
    case '√': return Math.sqrt
    case 'SIN': return trig(Math.sin)
    case 'COS': return trig(Math.cos)
    case 'TAN': return trig(Math.tan)
    case 'ASIN': return arc(Math.asin)
    case 'ACOS': return arc(Math.acos)
    case 'ATAN': return arc(Math.atan)
    case 'LN': return (x) => (x === 0 ? fail('Infinite Result') : Math.log(x))
    case 'LOG': return (x) => (x === 0 ? fail('Infinite Result') : Math.log10(x))
    case 'EXP': return Math.exp
    case 'ALOG': return (x) => 10 ** x
    case 'LNP1': return Math.log1p
    case 'EXPM': return Math.expm1
    case 'SINH': return Math.sinh
    case 'COSH': return Math.cosh
    case 'TANH': return Math.tanh
    case 'ASINH': return Math.asinh
    case 'ACOSH': return Math.acosh
    case 'ATANH': return Math.atanh
    case 'FACT': return factorial
    case 'ABS': return Math.abs
    case 'SIGN': return Math.sign
    case 'IP': return Math.trunc
    case 'FP': return (x) => x - Math.trunc(x)
    case 'FLOOR': return Math.floor
    case 'CEIL': return Math.ceil
    case 'MANT': return (x) => (x === 0 ? 0 : Number((Math.abs(x) / 10 ** Math.floor(Math.log10(Math.abs(x)))).toPrecision(12)))
    case 'XPON': return (x) => (x === 0 ? 0 : Math.floor(Math.log10(Math.abs(x))))
    case 'D→R': return (x) => (x * Math.PI) / 180
    case 'R→D': return (x) => (x * 180) / Math.PI
    case '→HMS': return toHms
    case 'HMS→': return fromHms
    case 'NOT': return (x) => (x === 0 ? 1 : 0)
    default: return undefined
  }
}

const TWO: Record<string, (y: number, x: number) => number> = {
  '+': (y, x) => y + x,
  '-': (y, x) => y - x,
  '*': (y, x) => y * x,
  '/': (y, x) => (x === 0 ? fail('Infinite Result') : y / x),
  '^': (y, x) => (y === 0 && x < 0 ? fail('Infinite Result') : y ** x),
  '%': (y, x) => (y * x) / 100,
  '%CH': (y, x) => (y === 0 ? fail('Infinite Result') : ((x - y) * 100) / y),
  '%T': (y, x) => (y === 0 ? fail('Infinite Result') : (x * 100) / y),
  MIN: Math.min,
  MAX: Math.max,
  MOD: (y, x) => (x === 0 ? y : y - x * Math.floor(y / x)),
  'HMS+': (y, x) => toHms(fromHms(y) + fromHms(x)),
  'HMS-': (y, x) => toHms(fromHms(y) - fromHms(x)),
  COMB: (y, x) => choose(y, x, true),
  PERM: (y, x) => choose(y, x, false),
}

function choose(n: number, r: number, unordered: boolean): number {
  if (!(Number.isInteger(n) && Number.isInteger(r) && r >= 0 && r <= n && n < 1e12)) return fail('Bad Argument Value')
  let v = 1
  for (let i = 0; i < r && Number.isFinite(v); i++) v *= unordered ? (n - i) / (i + 1) : n - i
  return Math.round(v)
}

const symbolic = (o: Obj): Node | null => (o.t === 'alg' ? o.v : o.t === 'name' ? { v: o.v } : null)
const node = (o: Obj): Node => symbolic(o) ?? (o.t === 'real' ? num(o.v) : badType())
export const algebraic = (n: Node): Obj => ({ t: 'alg', v: n })

/** A function of one object. */
function one(c: Calculator28, name: string, o: Obj): Obj {
  const s = symbolic(o)
  if (s) return algebraic(name === 'NEG' ? call('neg', s) : call(name, s))
  if (o.t === 'arr') {
    if (name === 'NEG') return { t: 'arr', v: matrix.map(o.v, (x) => -x) }
    if (name === 'INV') return { t: 'arr', v: matrix.inverse(o.v) }
    if (name === 'SQ') return { t: 'arr', v: matrix.times(o.v, o.v) }
    if (name === 'ABS') return out(matrix.norm(o.v))
    return badType()
  }
  if (o.t === 'cplx') return complexFunction(c, name, [o.re, o.im])
  if (o.t === 'bin') {
    if (name === 'NEG') return c.binary(-BigInt(o.v))
    if (name === 'NOT') return c.binary(~BigInt(o.v))
    return badType()
  }
  if (o.t !== 'real') return badType()
  const x = o.v
  // Real arguments outside the real domain give complex results.
  if ((name === '√' && x < 0) || ((name === 'LN' || name === 'LOG') && x < 0) || ((name === 'ASIN' || name === 'ACOS') && Math.abs(x) > 1)) return complexFunction(c, name, [x, 0])
  const f = realFunction(name, c.angleFactor)
  return f ? out(f(x)) : badType()
}

function complexFunction(c: Calculator28, name: string, z: C): Obj {
  const k = c.angleFactor
  const pair = ([a, b]: C) => cplx(a, b)
  const i: C = [0, 1]
  switch (name) {
    case 'NEG': return cplx(-z[0], -z[1])
    case 'CONJ': return cplx(z[0], -z[1])
    case 'ABS': return out(Math.hypot(...z))
    case 'ARG': return out(Math.atan2(z[1], z[0]) / k)
    case 'SIGN': {
      const r = Math.hypot(...z)
      return r === 0 ? cplx(0, 0) : cplx(z[0] / r, z[1] / r)
    }
    case 'INV': return pair(cdiv([1, 0], z))
    case 'SQ': return pair(cmul(z, z))
    case '√': return pair(csqrt(z))
    case 'EXP': return pair(cexp(z))
    case 'ALOG': return pair(cexp(cmul(z, [Math.LN10, 0])))
    case 'LN': return pair(cln(z))
    case 'LOG': return pair(cdiv(cln(z), [Math.LN10, 0]))
    case 'SIN': return pair(csin([z[0] * k, z[1] * k]))
    case 'COS': return pair(ccos([z[0] * k, z[1] * k]))
    case 'TAN': return pair(cdiv(csin([z[0] * k, z[1] * k]), ccos([z[0] * k, z[1] * k])))
    case 'ASIN': case 'ACOS': {
      // asin z = -i ln(iz + √(1 - z²)), taking the branch used for real arguments beyond ±1.
      const flip = z[1] === 0 && z[0] > 1
      const w: C = flip ? [-z[0], 0] : z
      const z2 = cmul(w, w)
      const root = csqrt([1 - z2[0], -z2[1]])
      const iz = cmul(i, w)
      const l = cln([iz[0] + root[0], iz[1] + root[1]])
      const asin: C = flip ? [-l[1], l[0]] : [l[1], -l[0]]
      return name === 'ASIN' ? cplx(asin[0] / k, asin[1] / k) : cplx((Math.PI / 2 - asin[0]) / k, -asin[1] / k)
    }
    default: return badType()
  }
}

/** A function of two objects, level 2 first. */
function two(c: Calculator28, name: string, y: Obj, x: Obj): Obj {
  if (name === '+') {
    if (y.t === 'str' && x.t === 'str') return { t: 'str', v: y.v + x.v }
    if (y.t === 'list' || x.t === 'list') return { t: 'list', v: [...(y.t === 'list' ? y.v : [y]), ...(x.t === 'list' ? x.v : [x])] }
  }
  const sy = symbolic(y)
  const sx = symbolic(x)
  if (sy || sx) {
    const a = node(y)
    const b = node(x)
    return algebraic(call(name, a, b))
  }
  if (y.t === 'arr' || x.t === 'arr') {
    if (y.t === 'arr' && x.t === 'arr') {
      if (name === '+' || name === '-') return { t: 'arr', v: matrix.zip(y.v, x.v, TWO[name]!) }
      if (name === '*') return { t: 'arr', v: matrix.times(y.v, x.v) }
      if (name === '/') return { t: 'arr', v: matrix.solve(x.v, y.v) }
      return badType()
    }
    const array = y.t === 'arr' ? y : (x as { t: 'arr'; v: number[] | number[][] })
    const scalar = y.t === 'arr' ? x : y
    if (scalar.t !== 'real') return badType()
    if (name === '*') return { t: 'arr', v: matrix.map(array.v, (v) => v * scalar.v) }
    if (name === '/' && y.t === 'arr') return { t: 'arr', v: matrix.map(array.v, (v) => TWO['/']!(v, scalar.v)) }
    return badType()
  }
  if (y.t === 'bin' || x.t === 'bin') {
    const whole = (o: Obj) => (o.t === 'bin' ? BigInt(o.v) : o.t === 'real' ? BigInt(Math.trunc(Math.abs(o.v))) : badType())
    const a = whole(y)
    const b = whole(x)
    switch (name) {
      case '+': return c.binary(a + b)
      case '-': return c.binary(a - b)
      case '*': return c.binary(a * b)
      case '/': return c.binary(b === 0n ? 0n : a / b)
      case 'AND': return c.binary(a & b)
      case 'OR': return c.binary(a | b)
      case 'XOR': return c.binary(a ^ b)
      default: return badType()
    }
  }
  if (name === 'AND' || name === 'OR' || name === 'XOR') {
    if (y.t !== 'real' || x.t !== 'real') return badType()
    const a = y.v !== 0
    const b = x.v !== 0
    return real(Number(name === 'AND' ? a && b : name === 'OR' ? a || b : a !== b))
  }
  if (y.t === 'cplx' || x.t === 'cplx') {
    const z = (o: Obj): C => (o.t === 'cplx' ? [o.re, o.im] : o.t === 'real' ? [o.v, 0] : badType())
    return complexPower(name, z(y), z(x))
  }
  if (y.t !== 'real' || x.t !== 'real') return badType()
  if (name === '^' && y.v < 0 && !Number.isInteger(x.v)) return complexPower(name, [y.v, 0], [x.v, 0])
  const f = TWO[name]
  return f ? out(f(y.v, x.v)) : badType()
}

function complexPower(name: string, a: C, b: C): Obj {
  switch (name) {
    case '+': return cplx(a[0] + b[0], a[1] + b[1])
    case '-': return cplx(a[0] - b[0], a[1] - b[1])
    case '*': return cplx(...cmul(a, b))
    case '/': return cplx(...cdiv(a, b))
    case '^':
      if (a[0] === 0 && a[1] === 0) return b[0] > 0 ? cplx(0, 0) : fail('Infinite Result')
      return cplx(...cexp(cmul(b, cln(a))))
    default: return badType()
  }
}

export const ONE = ['NEG', 'INV', 'SQ', '√', 'SIN', 'COS', 'TAN', 'ASIN', 'ACOS', 'ATAN', 'LN', 'LOG', 'EXP', 'ALOG', 'LNP1', 'EXPM', 'SINH', 'COSH', 'TANH', 'ASINH', 'ACOSH', 'ATANH', 'FACT', 'ABS', 'SIGN', 'IP', 'FP', 'FLOOR', 'CEIL', 'MANT', 'XPON', 'D→R', 'R→D', '→HMS', 'HMS→', 'NOT', 'CONJ', 'ARG']
export const BOTH = [...Object.keys(TWO), 'AND', 'OR', 'XOR']

export const apply1 = one
export const apply2 = two

const TESTS: Record<string, (y: number, x: number) => boolean> = {
  '<': (y, x) => y < x,
  '>': (y, x) => y > x,
  '≤': (y, x) => y <= x,
  '≥': (y, x) => y >= x,
}

export const COMMANDS: Record<string, Command> = {}
const define = (name: string, command: Command) => (COMMANDS[name] = command)

for (const name of ONE) define(name, (c) => c.push(one(c, name, c.pop())))
for (const name of BOTH) define(name, (c) => {
  const [y, x] = c.take(2) as [Obj, Obj]
  c.push(two(c, name, y, x))
})
for (const [name, test] of Object.entries(TESTS)) define(name, (c) => {
  const [y, x] = c.take(2) as [Obj, Obj]
  if (symbolic(y) || symbolic(x)) return c.push(algebraic(call(name, node(y), node(x))))
  if (y.t === 'real' && x.t === 'real') return c.push(real(Number(test(y.v, x.v))))
  badType()
})

const equal = (y: Obj, x: Obj) => JSON.stringify(y) === JSON.stringify(x)
define('SAME', (c) => {
  const [y, x] = c.take(2) as [Obj, Obj]
  c.push(real(Number(equal(y, x))))
})
define('==', (c) => {
  const [y, x] = c.take(2) as [Obj, Obj]
  if (symbolic(y) || symbolic(x)) return c.push(algebraic(call('==', node(y), node(x))))
  c.push(real(Number(equal(y, x))))
})
define('≠', (c) => {
  const [y, x] = c.take(2) as [Obj, Obj]
  if (symbolic(y) || symbolic(x)) return c.push(algebraic(call('≠', node(y), node(x))))
  c.push(real(Number(!equal(y, x))))
})
define('=', (c) => {
  const [y, x] = c.take(2) as [Obj, Obj]
  c.push(algebraic(call('=', node(y), node(x))))
})

// Stack.
define('DUP', (c) => c.push(c.peek(1)))
define('OVER', (c) => c.push(c.peek(2)))
define('DUP2', (c) => {
  const [y, x] = [c.peek(2), c.peek(1)]
  c.push(y, x)
})
define('DROP', (c) => void c.pop())
define('DROP2', (c) => void c.take(2))
define('SWAP', (c) => {
  const [y, x] = c.take(2) as [Obj, Obj]
  c.push(x, y)
})
define('ROT', (c) => {
  const [a, b, d] = c.take(3) as [Obj, Obj, Obj]
  c.push(b, d, a)
})
define('CLEAR', (c) => void c.stack.splice(0))
define('DEPTH', (c) => c.push(real(c.stack.length)))
define('ROLL', (c) => {
  const n = c.count()
  if (!n) return
  c.need(n)
  c.push(...c.stack.splice(c.stack.length - n, 1))
})
define('ROLLD', (c) => {
  const n = c.count()
  if (!n) return
  c.need(n)
  const top = c.stack.pop()!
  c.stack.splice(c.stack.length - (n - 1), 0, top)
})
define('PICK', (c) => c.push(c.peek(c.count())))
define('DUPN', (c) => {
  const n = c.count()
  c.need(n)
  c.push(...c.stack.slice(c.stack.length - n))
})
define('DROPN', (c) => void c.take(c.count()))

// Lists and strings.
const pack = (c: Calculator28) => {
  const n = c.count()
  c.push({ t: 'list', v: c.take(n) })
}
define('→LIST', pack)
define('LIST→', (c) => {
  const o = c.pop()
  if (o.t !== 'list') return badType()
  c.push(...o.v, real(o.v.length))
})
define('→STR', (c) => {
  const o = c.pop()
  c.push(o.t === 'str' ? o : { t: 'str', v: c.format(o) })
})
define('STR→', (c) => {
  const o = c.pop()
  if (o.t !== 'str') return badType()
  c.execute(c.parse(o.v))
})
define('CHR', (c) => c.push({ t: 'str', v: String.fromCharCode(c.integer() & 255) }))
define('NUM', (c) => {
  const o = c.pop()
  c.push(o.t === 'str' && o.v ? real(o.v.charCodeAt(0)) : badType())
})
const sized = (o: Obj): number => (o.t === 'str' ? o.v.length : o.t === 'list' ? o.v.length : badType())
define('SIZE', (c) => {
  const o = c.pop()
  if (o.t === 'arr') return c.push({ t: 'list', v: matrix.size(o.v).map(real) })
  c.push(real(o.t === 'alg' ? names(o.v).length : sized(o)))
})
define('SUB', (c) => {
  const to = c.integer()
  const from = Math.max(1, c.integer())
  const o = c.pop()
  if (o.t === 'str') return c.push({ t: 'str', v: o.v.slice(from - 1, Math.max(0, to)) })
  if (o.t === 'list') return c.push({ t: 'list', v: o.v.slice(from - 1, Math.max(0, to)) })
  badType()
})
define('POS', (c) => {
  const [hay, needle] = c.take(2) as [Obj, Obj]
  if (hay.t === 'str' && needle.t === 'str') return c.push(real(hay.v.indexOf(needle.v) + 1))
  if (hay.t === 'list') return c.push(real(hay.v.findIndex((o) => equal(o, needle)) + 1))
  badType()
})

/** The zero-based place a PUT or GET index names, in a list or an array of this shape. */
function place(index: Obj, o: Obj): number {
  const shape = o.t === 'arr' ? matrix.size(o.v) : [sized(o)]
  let parts: number[]
  if (index.t === 'real') parts = [index.v]
  else if (index.t === 'list') parts = index.v.map((x) => (x.t === 'real' ? x.v : badType()))
  else return badType()
  const total = shape.reduce((a, b) => a * b, 1)
  const at = parts.length === 1 ? Math.round(parts[0]!) - 1 : (Math.round(parts[0]!) - 1) * shape[1]! + Math.round(parts[1]!) - 1
  return at >= 0 && at < total ? at : fail('Bad Argument Value')
}
function element(o: Obj, at: number): Obj {
  if (o.t === 'list') return o.v[at]!
  if (o.t === 'arr') return real(matrix.flat(o.v)[at]!)
  return badType()
}
function replaced(o: Obj, at: number, value: Obj): Obj {
  if (o.t === 'list') return { t: 'list', v: o.v.map((x, i) => (i === at ? value : x)) }
  if (o.t === 'arr' && value.t === 'real') {
    const flat = matrix.flat(o.v)
    flat[at] = value.v
    return { t: 'arr', v: matrix.shaped(flat, matrix.size(o.v)) }
  }
  return badType()
}
define('GET', (c) => {
  const [o, index] = c.take(2) as [Obj, Obj]
  const source = c.contents(o)
  c.push(element(source, place(index, source)))
})
define('PUT', (c) => {
  const [o, index, value] = c.take(3) as [Obj, Obj, Obj]
  const source = c.contents(o)
  const result = replaced(source, place(index, source), value)
  if (o.t === 'name') c.store(o.v, result)
  else c.push(result)
})

// Arrays.
const dimensions = (o: Obj): number[] => (o.t === 'list' ? o.v.map((x) => (x.t === 'real' && x.v >= 1 && x.v <= 100 ? Math.round(x.v) : fail('Bad Argument Value'))) : o.t === 'real' ? [Math.round(o.v)] : badType())
define('→ARRY', (c) => {
  const shape = dimensions(c.pop())
  const items = c.take(shape.reduce((a, b) => a * b, 1))
  c.push({ t: 'arr', v: matrix.shaped(items.map((o) => (o.t === 'real' ? o.v : badType())), shape) })
})
define('ARRY→', (c) => {
  const o = c.pop()
  if (o.t !== 'arr') return badType()
  c.push(...matrix.flat(o.v).map(real), { t: 'list', v: matrix.size(o.v).map(real) })
})
const array = (c: Calculator28) => {
  const o = c.pop()
  return o.t === 'arr' ? o.v : badType()
}
define('DET', (c) => c.push(out(matrix.determinant(array(c)))))
define('TRN', (c) => c.push({ t: 'arr', v: matrix.transpose(array(c)) }))
define('RNRM', (c) => c.push(out(matrix.rowNorm(array(c)))))
define('CNRM', (c) => c.push(out(matrix.rowNorm(matrix.transpose(array(c))))))
define('DOT', (c) => {
  const b = array(c)
  c.push(out(matrix.dot(array(c), b)))
})
define('CROSS', (c) => {
  const b = array(c)
  c.push({ t: 'arr', v: matrix.cross(array(c), b) })
})
define('CON', (c) => {
  const value = c.number()
  const shape = dimensions(c.pop())
  c.push({ t: 'arr', v: matrix.shaped(Array(shape.reduce((a, b) => a * b, 1)).fill(value), shape) })
})
define('IDN', (c) => {
  const n = c.integer()
  if (n < 1 || n > 100) return fail('Bad Argument Value')
  c.push({ t: 'arr', v: Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => Number(i === j))) })
})

// Complex numbers.
define('R→C', (c) => {
  const [a, b] = c.take(2) as [Obj, Obj]
  c.push(a.t === 'real' && b.t === 'real' ? cplx(a.v, b.v) : badType())
})
define('C→R', (c) => {
  const o = c.pop()
  if (o.t !== 'cplx') return badType()
  c.push(real(o.re), real(o.im))
})
const part = (which: 're' | 'im') => (c: Calculator28) => {
  const o = c.pop()
  if (o.t === 'cplx') return c.push(real(o[which]))
  if (o.t === 'real') return c.push(real(which === 're' ? o.v : 0))
  badType()
}
define('RE', part('re'))
define('IM', part('im'))
define('R→P', (c) => {
  const o = c.pop()
  const [a, b] = o.t === 'cplx' ? [o.re, o.im] : o.t === 'real' ? [o.v, 0] : badType()
  c.push(cplx(Math.hypot(a, b), Math.atan2(b, a) / c.angleFactor))
})
define('P→R', (c) => {
  const o = c.pop()
  const [r, t] = o.t === 'cplx' ? [o.re, o.im] : o.t === 'real' ? [o.v, 0] : badType()
  c.push(cplx(r * Math.cos(t * c.angleFactor), r * Math.sin(t * c.angleFactor)))
})

// Real.
define('RND', (c) => {
  const x = c.number()
  const { format, digits } = c.modes
  c.push(out(format === 'STD' ? x : format === 'FIX' ? Number(x.toFixed(digits)) : Number(x.toPrecision(digits + 1))))
})
define('RAND', (c) => {
  c.seed = (c.seed * 16807) % 2147483647
  c.push(out(c.seed / 2147483647))
})
define('RDZ', (c) => {
  const x = Math.abs(c.number())
  c.seed = (Math.floor((x || Date.now()) * 1e6) % 2147483646) + 1
})
define('MAXR', (c) => c.push(real(9.99999999999e307)))
define('MINR', (c) => c.push(real(1e-307)))
define('π', (c) => c.push(out(Math.PI)))
define('e', (c) => c.push(out(Math.E)))
define('i', (c) => c.push({ t: 'cplx', re: 0, im: 1 }))

// Binary.
for (const base of ['DEC', 'HEX', 'OCT', 'BIN'] as const) define(base, (c) => void (c.modes.base = base))
define('STWS', (c) => void (c.modes.wordSize = Math.max(1, Math.min(64, c.integer() || 64))))
define('RCWS', (c) => c.push(real(c.modes.wordSize)))
define('R→B', (c) => c.push(c.binary(BigInt(Math.max(0, Math.round(c.number()))))))
define('B→R', (c) => {
  const o = c.pop()
  c.push(o.t === 'bin' ? out(Number(BigInt(o.v))) : badType())
})
const bits = (name: string, f: (v: bigint, size: bigint) => bigint) => define(name, (c) => {
  const o = c.pop()
  if (o.t !== 'bin') return badType()
  c.push(c.binary(f(BigInt(o.v), BigInt(c.modes.wordSize))))
})
bits('SL', (v) => v << 1n)
bits('SR', (v) => v >> 1n)
bits('SLB', (v) => v << 8n)
bits('SRB', (v) => v >> 8n)
bits('ASR', (v, n) => (v >> 1n) | (v & (1n << (n - 1n))))
bits('RL', (v, n) => (v << 1n) | (v >> (n - 1n)))
bits('RR', (v, n) => (v >> 1n) | ((v & 1n) << (n - 1n)))
bits('RLB', (v, n) => (v << (8n % n)) | (v >> (n - (8n % n))))
bits('RRB', (v, n) => (v >> (8n % n)) | (v << (n - (8n % n))))

// Modes.
define('DEG', (c) => void (c.radians = false))
define('RAD', (c) => void (c.radians = true))
define('STD', (c) => void (c.modes.format = 'STD'))
for (const style of ['FIX', 'SCI', 'ENG'] as const) define(style, (c) => {
  const n = Math.max(0, Math.min(11, c.integer()))
  c.modes.format = style
  c.modes.digits = n
})
define('RDX.', (c) => void (c.modes.comma = false))
define('RDX,', (c) => void (c.modes.comma = true))

// Flags.
const flag = (c: Calculator28) => {
  const n = c.integer()
  return n >= 1 && n <= 64 ? n : fail('Bad Argument Value')
}
define('SF', (c) => c.setFlag(flag(c), true))
define('CF', (c) => c.setFlag(flag(c), false))
define('FS?', (c) => c.push(real(Number(c.flag(flag(c))))))
define('FC?', (c) => c.push(real(Number(!c.flag(flag(c))))))
for (const [name, want] of [['FS?C', true], ['FC?C', false]] as const) define(name, (c) => {
  const n = flag(c)
  const was = c.flag(n)
  c.setFlag(n, false)
  c.push(real(Number(was === want)))
})

define('TYPE', (c) => {
  const o = c.pop()
  const types: Record<Obj['t'], number> = { real: 0, cplx: 1, str: 2, arr: 3, list: 5, name: 6, prog: 8, alg: 9, bin: 10, cmd: 8 }
  c.push(real(o.t === 'name' && !o.quoted ? 7 : types[o.t]))
})

// Algebra and calculus.
const expression = (c: Calculator28): Node => {
  const o = c.pop()
  return symbolic(o) ?? (o.t === 'real' ? num(o.v) : badType())
}
const tidy = (n: Node): Obj => ('n' in n ? real(n.n) : 'v' in n ? { t: 'name', v: n.v, quoted: true } : algebraic(n))
define('COLCT', (c) => c.push(tidy(collect(expression(c)))))
define('EXPAN', (c) => c.push(tidy(simplify(expand(expression(c))))))
define('∂', (c) => {
  const name = c.name()
  c.push(tidy(derivative(expression(c), name, c.angleFactor)))
})
