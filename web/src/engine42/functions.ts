// The functions that work on the stack, registers, flags, Alpha, statistics and modes.

import { apply1, apply2 } from '../engine28/commands'
import { gamma } from '../engine28/commands'
import type { Calculator28 } from '../engine28/calculator'
import type { Arg, Calculator42 } from './calculator'
import { err, formatReal, num, tidy, type Obj } from './value'

export type Param = 'register' | 'variable' | 'flag' | 'digits' | 'size' | 'label' | 'matrix'
export interface Fn {
  run: (c: Calculator42, arg: Arg, extra?: string) => boolean | void
  param?: Param
  test?: boolean
  /** Runs even in program-entry mode instead of being recorded. */
  immediate?: boolean
}

export const FUNCTIONS: Record<string, Fn> = {}
export function define(name: string, run: Fn['run'], options: Omit<Fn, 'run'> = {}): void {
  FUNCTIONS[name] = { run, ...options }
}

const name = (arg: Arg): string => ('name' in arg ? arg.name : 'n' in arg ? String(arg.n).padStart(2, '0') : err('Invalid Data'))
const number = (arg: Arg, c: Calculator42): number => {
  const a = c.target(arg)
  return 'n' in a ? a.n : err('Invalid Data')
}

// ----- one and two argument maths, shared with the 28S

/** What the 28S maths needs to know about the calculator. */
const host = (c: Calculator42) => ({ angleFactor: c.angleFactor, flag: () => true }) as unknown as Calculator28

/** Real results that are complex need CPXRES. */
function allowed(c: Calculator42, result: Obj, ...from: Obj[]): Obj {
  if (result.t === 'cplx' && !c.flag(74) && from.every((v) => v.t !== 'cplx' && !(v.t === 'arr' && v.im))) return err('Invalid Data')
  return result
}
function single(c: Calculator42, op: string, v: Obj): Obj {
  if (v.t === 'str') return err('Alpha Data is Invalid')
  if (v.t === 'arr') {
    // On the 42S a function of a matrix works on each element.
    const columns = (v.v[0] as number[]).length
    const flat = (v.v as number[][]).flat()
    const imag = v.im && (v.im as number[][]).flat()
    const out = flat.map((re, k) => single(c, op, imag ? { t: 'cplx', re, im: imag[k]! } : num(re)))
    const shape = (part: (o: Obj) => number) => Array.from({ length: flat.length / columns }, (_, r) => out.slice(r * columns, (r + 1) * columns).map(part))
    const re = shape((o) => (o.t === 'real' ? o.v : (o as { re: number }).re))
    return out.some((o) => o.t === 'cplx') ? { t: 'arr', v: re, im: shape((o) => (o.t === 'cplx' ? o.im : 0)) } : { t: 'arr', v: re }
  }
  return allowed(c, apply1(host(c), op, v), v)
}

const ONE_NAMES: Record<string, string> = {
  '1/X': 'INV', 'X↑2': 'SQ', SQRT: '√', SIN: 'SIN', COS: 'COS', TAN: 'TAN', ASIN: 'ASIN', ACOS: 'ACOS', ATAN: 'ATAN', LN: 'LN', LOG: 'LOG',
  'E↑X': 'EXP', '10↑X': 'ALOG', 'LN1+X': 'LNP1', 'E↑X-1': 'EXPM', SINH: 'SINH', COSH: 'COSH', TANH: 'TANH', ASINH: 'ASINH', ACOSH: 'ACOSH', ATANH: 'ATANH',
  'N!': 'FACT', IP: 'IP', FP: 'FP', SIGN: 'SIGN', '→DEG': 'R→D', '→RAD': 'D→R', '→HMS': '→HMS', '→HR': 'HMS→', '+/-': 'NEG',
}
for (const [key, op] of Object.entries(ONE_NAMES)) define(key, (c) => c.result(single(c, op, c.x)))
define('ABS', (c) => c.result(c.x.t === 'cplx' ? num(tidy(Math.hypot(c.x.re, c.x.im))) : single(c, 'ABS', c.x)))
define('GAMMA', (c) => {
  const x = c.real()
  if (x <= 0 && Number.isInteger(x)) return err('Invalid Data')
  c.result(num(tidy(gamma(x))))
})

const TWO_NAMES: Record<string, string> = { '+': '+', '-': '-', '×': '*', '÷': '/', 'Y↑X': '^', MOD: 'MOD', COMB: 'COMB', PERM: 'PERM', 'HMS+': 'HMS+', 'HMS-': 'HMS-', AND: 'AND', OR: 'OR', XOR: 'XOR' }
function pair(c: Calculator42, op: string, y: Obj, x: Obj): Obj {
  if (y.t === 'str' || x.t === 'str') return err('Alpha Data is Invalid')
  const bits = op === 'AND' || op === 'OR' || op === 'XOR'
  if (bits || (c.modes.base !== 10 && '+-*/'.includes(op))) {
    const whole = (v: Obj) => BigInt(Math.trunc(c.real(v)))
    const [a, b] = [whole(y), whole(x)]
    if (op === '/' && b === 0n) return err('Divide by 0')
    const r = op === 'AND' ? a & b : op === 'OR' ? a | b : op === 'XOR' ? a ^ b : op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b
    return num(Number(BigInt.asIntN(36, r)))
  }
  if (op === '/' && x.t === 'real' && x.v === 0 && y.t !== 'arr') return err('Divide by 0')
  return allowed(c, apply2(host(c), op, y, x), y, x)
}
for (const [key, op] of Object.entries(TWO_NAMES)) define(key, (c) => c.combine(pair(c, op, c.y, c.x)))
define('%', (c) => c.result(num(tidy((c.real(c.y) * c.real()) / 100))))
define('%CH', (c) => {
  const y = c.real(c.y)
  if (y === 0) return err('Divide by 0')
  c.result(num(tidy(((c.real() - y) * 100) / y)))
})
define('PI', (c) => c.push(num(3.14159265359)))
define('RND', (c) => {
  const round = (v: number) => {
    const m = c.modes
    if (m.format === 'FIX') return Number(v.toFixed(m.digits))
    if (m.format === 'ALL') return v
    return Number(v.toPrecision(m.digits + 1))
  }
  if (c.x.t === 'cplx') c.result({ t: 'cplx', re: round(c.x.re), im: round(c.x.im) })
  else c.result(num(round(c.real())))
})
define('RAN', (c) => {
  c.seed = (c.seed * 9821 + 0.211327) % 1
  c.push(num(tidy(c.seed)))
})
define('SEED', (c) => void (c.seed = Math.abs(c.real()) % 1 || 0.5284163))
define('→POL', (c) => {
  const x = c.real()
  const y = c.real(c.y)
  c.lastx = c.x
  c.x = num(tidy(Math.hypot(x, y)))
  c.y = num(tidy(Math.atan2(y, x) / c.angleFactor))
  c.lift = true
})
define('→REC', (c) => {
  const r = c.real()
  const a = c.real(c.y) * c.angleFactor
  const clean = (v: number) => tidy(Math.abs(v) < Math.abs(r) * 1e-11 ? 0 : v)
  c.lastx = c.x
  c.x = num(clean(r * Math.cos(a)))
  c.y = num(clean(r * Math.sin(a)))
  c.lift = true
})
define('COMPLEX', (c) => {
  const k = c.angleFactor
  if (c.x.t === 'cplx') {
    const { re, im } = c.x
    const [a, b] = c.modes.polar ? [Math.hypot(re, im), Math.atan2(im, re) / k] : [re, im]
    c.lastx = c.x
    c.t = c.z
    c.z = c.y
    c.y = num(tidy(a))
    c.x = num(tidy(b))
  } else if (c.x.t === 'arr') {
    const x = c.x
    if (x.im) {
      c.t = c.z
      c.z = c.y
      c.y = { t: 'arr', v: x.v }
      c.x = { t: 'arr', v: x.im }
    } else {
      if (c.y.t !== 'arr' || c.y.im) return err('Invalid Type')
      c.combine({ t: 'arr', v: c.y.v, im: x.v })
    }
  } else {
    const a = c.real(c.y)
    const b = c.real()
    const [re, im] = c.modes.polar ? [a * Math.cos(b * k), a * Math.sin(b * k)] : [a, b]
    c.combine({ t: 'cplx', re: tidy(re), im: tidy(im) })
  }
  c.lift = true
})

// ----- stack

define('ENTER', (c) => {
  if (c.alphaMode) return
  c.t = c.z
  c.z = c.y
  c.y = c.x
  c.lift = false
})
define('X<>Y', (c) => {
  ;[c.x, c.y] = [c.y, c.x]
  c.lift = true
})
define('R↓', (c) => {
  ;[c.x, c.y, c.z, c.t] = [c.y, c.z, c.t, c.x]
  c.lift = true
})
define('R↑', (c) => {
  ;[c.x, c.y, c.z, c.t] = [c.t, c.x, c.y, c.z]
  c.lift = true
})
define('LASTX', (c) => c.push(c.lastx))
define('CLX', (c) => {
  c.x = num(0)
  c.lift = false
})
define('CLST', (c) => {
  c.x = c.y = c.z = c.t = num(0)
})

// ----- storage

define('STO', (c, arg) => c.write(arg, c.x), { param: 'register' })
define('RCL', (c, arg) => c.push(c.read(arg)), { param: 'register' })
for (const [mark, op] of [['+', '+'], ['-', '-'], ['×', '*'], ['÷', '/']] as const) {
  define(`STO${mark}`, (c, arg) => c.write(arg, pair(c, op, c.read(arg), c.x)), { param: 'register' })
  define(`RCL${mark}`, (c, arg) => c.result(pair(c, op, c.x, c.read(arg))), { param: 'register' })
}
define('X<>', (c, arg) => {
  const other = c.read(arg)
  c.write(arg, c.x)
  c.x = other
  c.lift = true
}, { param: 'register' })
define('SIZE', (c, arg) => {
  const n = number(arg, c)
  while (c.registers.length < n) c.registers.push(num(0))
  c.registers.length = n
}, { param: 'size' })
define('CLRG', (c) => void c.registers.fill(num(0)))
define('CLV', (c, arg) => void (c.vars.delete(name(arg)) || err('Nonexistent')), { param: 'variable' })

// ----- display and modes

for (const format of ['FIX', 'SCI', 'ENG'] as const) define(format, (c, arg) => {
  const n = number(arg, c)
  if (n > 11) return err('Invalid Data')
  c.modes = { ...c.modes, format, digits: n }
}, { param: 'digits' })
define('ALL', (c) => void (c.modes = { ...c.modes, format: 'ALL' }))
define('RDX.', (c) => void (c.modes = { ...c.modes, comma: false }))
define('RDX,', (c) => void (c.modes = { ...c.modes, comma: true }))
for (const angle of ['DEG', 'RAD', 'GRAD'] as const) define(angle, (c) => void (c.modes = { ...c.modes, angle }))
define('RECT', (c) => void (c.modes = { ...c.modes, polar: false }))
define('POLAR', (c) => void (c.modes = { ...c.modes, polar: true }))
define('CPXRE', (c) => c.setFlag(74, true))
define('REALR', (c) => c.setFlag(74, false))
define('QUIET', (c) => c.setFlag(26, !c.flag(26)))
for (const [key, base] of [['HEXM', 16], ['DECM', 10], ['OCTM', 8], ['BINM', 2]] as const) define(key, (c) => void (c.modes = { ...c.modes, base }))
for (const digit of 'ABCDEF') define(`HEX${digit}`, (c) => {
  if (c.modes.base !== 16) return err('Invalid Data')
  if (c.entry === null) {
    if (c.lift) c.push(c.x)
    c.entry = ''
  }
  c.entry += digit
  c.x = num(Number(BigInt.asIntN(36, BigInt(`0x${c.entry}`))))
}, { immediate: true })
// HEX digits stay part of the number being keyed in.
for (const digit of 'ABCDEF') FUNCTIONS[`HEX${digit}`]!.immediate = true
define('NOT', (c) => c.result(num(Number(BigInt.asIntN(36, ~BigInt(Math.trunc(c.real())))))))
define('BIT?', (c) => Boolean((BigInt.asUintN(36, BigInt(Math.trunc(c.real(c.y)))) >> BigInt(c.integer())) & 1n), { test: true })
define('ROTXY', (c) => {
  const by = ((Math.trunc(c.real()) % 36) + 36) % 36
  const v = BigInt.asUintN(36, BigInt(Math.trunc(c.real(c.y))))
  c.combine(num(Number(BigInt.asIntN(36, (v >> BigInt(by)) | (v << BigInt(36 - by))))))
})

// ----- flags

const flag = (arg: Arg, c: Calculator42) => {
  const n = number(arg, c)
  return n <= 99 ? n : err('Nonexistent')
}
const settable = (arg: Arg, c: Calculator42) => {
  const n = flag(arg, c)
  return n <= 35 || n >= 81 ? n : err('Restricted Operation')
}
define('SF', (c, arg) => c.setFlag(settable(arg, c), true), { param: 'flag' })
define('CF', (c, arg) => c.setFlag(settable(arg, c), false), { param: 'flag' })
define('FS?', (c, arg) => c.flag(flag(arg, c)), { param: 'flag', test: true })
define('FC?', (c, arg) => !c.flag(flag(arg, c)), { param: 'flag', test: true })
for (const [key, want] of [['FS?C', true], ['FC?C', false]] as const) define(key, (c, arg) => {
  const n = settable(arg, c)
  const passed = c.flag(n) === want
  c.setFlag(n, false)
  return passed
}, { param: 'flag', test: true })

// ----- tests

const compare: [string, (a: number, b: number) => boolean][] = [['=', (a, b) => a === b], ['≠', (a, b) => a !== b], ['<', (a, b) => a < b], ['>', (a, b) => a > b], ['≤', (a, b) => a <= b], ['≥', (a, b) => a >= b]]
for (const [mark, f] of compare) {
  define(`X${mark}0?`, (c) => f(c.real(), 0), { test: true })
  define(`X${mark}Y?`, (c) => f(c.real(), c.real(c.y)), { test: true })
}
define('REAL?', (c) => c.x.t === 'real', { test: true })
define('CPX?', (c) => c.x.t === 'cplx', { test: true })
define('MAT?', (c) => c.x.t === 'arr', { test: true })
define('STR?', (c) => c.x.t === 'str', { test: true })

// ----- Alpha

const append = (c: Calculator42, text: string) => void (c.alpha = (c.alpha + text).slice(-44))
const text = (c: Calculator42, v: Obj) => (v.t === 'str' ? v.v : c.format(v))
define('"', (c, _, extra) => void (c.alpha = extra ?? ''))
define('├', (c, _, extra) => append(c, extra ?? ''))
define('CLA', (c) => void (c.alpha = ''))
define('ASTO', (c, arg) => c.write(arg, { t: 'str', v: c.alpha.slice(0, 6) }), { param: 'register' })
define('ARCL', (c, arg) => append(c, text(c, c.read(arg))), { param: 'register' })
define('AIP', (c) => append(c, String(Math.trunc(Math.abs(c.real())))))
define('ALENG', (c) => c.push(num(c.alpha.length)))
define('ASHF', (c) => void (c.alpha = c.alpha.slice(6)))
define('AROT', (c) => {
  if (!c.alpha) return
  const by = ((Math.trunc(c.real()) % c.alpha.length) + c.alpha.length) % c.alpha.length
  c.alpha = c.alpha.slice(by) + c.alpha.slice(0, by)
})
define('ATOX', (c) => {
  const code = c.alpha ? c.alpha.charCodeAt(0) : 0
  c.alpha = c.alpha.slice(1)
  c.push(num(code))
})
define('XTOA', (c) => append(c, c.x.t === 'str' ? c.x.v : String.fromCharCode(c.integer())))
define('POSA', (c) => c.result(num(c.alpha.indexOf(c.x.t === 'str' ? c.x.v : String.fromCharCode(c.integer())))))
define('AVIEW', (c) => {
  c.message = c.alpha
  if (c.flag(21) && c.flag(55)) c.paper.push(c.alpha)
})
define('CLD', (c) => void (c.message = null))
define('VIEW', (c, arg) => void (c.message = `${name(c.target(arg))}=${c.format(c.read(arg))}`), { param: 'register' })

// ----- statistics

/** The order the summations take in the registers. */
const SUMS = ['x', 'x2', 'y', 'y2', 'xy', 'n', 'lx', 'lx2', 'ly', 'ly2', 'lxly', 'xly', 'ylx'] as const
type Sum = (typeof SUMS)[number]
function sums(c: Calculator42): Record<Sum, number> {
  const count = c.sigmaSix ? 6 : 13
  if (c.sigmaReg + count > c.registers.length) return err('Nonexistent')
  return Object.fromEntries(SUMS.map((key, k) => [key, k < count ? c.real(c.registers[c.sigmaReg + k]!) : 0])) as Record<Sum, number>
}
function accumulate(c: Calculator42, x: number, y: number, sign: number): number {
  const s = sums(c)
  const lx = x > 0 ? Math.log(x) : 0
  const ly = y > 0 ? Math.log(y) : 0
  const add: Record<Sum, number> = { x, x2: x * x, y, y2: y * y, xy: x * y, n: 1, lx, lx2: lx * lx, ly, ly2: ly * ly, lxly: lx * ly, xly: x * ly, ylx: y * lx }
  SUMS.slice(0, c.sigmaSix ? 6 : 13).forEach((key, k) => (c.registers[c.sigmaReg + k] = num(tidy(s[key] + sign * add[key]))))
  return s.n + sign
}
for (const [key, sign] of [['Σ+', 1], ['Σ-', -1]] as const) define(key, (c) => {
  let n = 0
  if (c.x.t === 'arr') {
    const rows = c.x.v as number[][]
    if (rows[0]!.length !== 2) return err('Dimension Error')
    for (const [x, y] of rows) n = accumulate(c, x!, y!, sign)
  } else n = accumulate(c, c.real(), c.real(c.y), sign)
  c.result(num(n))
  c.lift = false
})
define('CLΣ', (c) => {
  for (let k = 0; k < (c.sigmaSix ? 6 : 13) && c.sigmaReg + k < c.registers.length; k++) c.registers[c.sigmaReg + k] = num(0)
})
define('ALLΣ', (c) => void (c.sigmaSix = false))
define('LINΣ', (c) => void (c.sigmaSix = true))
define('ΣREG', (c, arg) => void (c.sigmaReg = number(arg, c)), { param: 'digits' })
define('ΣREG?', (c) => c.push(num(c.sigmaReg)))
const both = (c: Calculator42, x: number, y: number) => {
  c.lastx = c.x
  c.y = num(tidy(y))
  c.x = num(tidy(x))
  c.lift = true
}
define('SUM', (c) => { const s = sums(c); both(c, s.x, s.y) })
define('MEAN', (c) => {
  const s = sums(c)
  if (s.n === 0) return err('Stat Math Error')
  both(c, s.x / s.n, s.y / s.n)
})
define('WMN', (c) => {
  const s = sums(c)
  if (s.y === 0) return err('Stat Math Error')
  c.result(num(tidy(s.xy / s.y)))
})
define('SDEV', (c) => {
  const s = sums(c)
  if (s.n < 2) return err('Stat Math Error')
  const sd = (sum: number, squares: number) => Math.sqrt(Math.max(0, squares - (sum * sum) / s.n) / (s.n - 1))
  both(c, sd(s.x, s.x2), sd(s.y, s.y2))
})

type Fit = Calculator42['fit']
/** The straight line through the data as the chosen model sees it. */
function line(c: Calculator42, fit: Fit = c.fit): { m: number; b: number; r: number } {
  const s = sums(c)
  if (c.sigmaSix && fit !== 'LIN') return err('Invalid Forecast Model')
  const [sx, sxx, sy, syy, sxy] = fit === 'LIN' ? [s.x, s.x2, s.y, s.y2, s.xy] : fit === 'LOG' ? [s.lx, s.lx2, s.y, s.y2, s.ylx] : fit === 'EXP' ? [s.x, s.x2, s.ly, s.ly2, s.xly] : [s.lx, s.lx2, s.ly, s.ly2, s.lxly]
  const vx = s.n * sxx - sx * sx
  const vy = s.n * syy - sy * sy
  if (s.n < 2 || vx === 0) return err('Stat Math Error')
  const m = (s.n * sxy - sx * sy) / vx
  return { m, b: (sy - m * sx) / s.n, r: vy === 0 ? 1 : (s.n * sxy - sx * sy) / Math.sqrt(vx * vy) }
}
const logX = (f: Fit) => f === 'LOG' || f === 'PWR'
const logY = (f: Fit) => f === 'EXP' || f === 'PWR'
define('CORR', (c) => c.push(num(tidy(line(c).r))))
define('SLOPE', (c) => c.push(num(tidy(line(c).m))))
define('YINT', (c) => { const { b } = line(c); c.push(num(tidy(logY(c.fit) ? Math.exp(b) : b))) })
define('FCSTY', (c) => {
  const { m, b } = line(c)
  const x = logX(c.fit) ? Math.log(c.real()) : c.real()
  const y = m * x + b
  c.result(num(tidy(logY(c.fit) ? Math.exp(y) : y)))
})
define('FCSTX', (c) => {
  const { m, b } = line(c)
  const y = logY(c.fit) ? Math.log(c.real()) : c.real()
  const x = (y - b) / m
  c.result(num(tidy(logX(c.fit) ? Math.exp(x) : x)))
})
for (const fit of ['LIN', 'LOG', 'EXP', 'PWR'] as const) define(`${fit}F`, (c) => {
  c.fit = fit
  c.message = `${fit} model`
})
define('BEST', (c) => {
  let best: [Fit, number] = ['LIN', -1]
  for (const fit of ['LIN', 'LOG', 'EXP', 'PWR'] as const) {
    try {
      const r = Math.abs(line(c, fit).r)
      if (r > best[1]) best = [fit, r]
    } catch {
      /* this model doesn't fit the data */
    }
  }
  c.fit = best[0]
  c.message = `${best[0]} model`
})

// ----- clearing, sound and printing

define('CLALL', (c) => {
  c.program = [{ op: 'END' }]
  c.pc = 0
  c.vars.clear()
  c.registers = Array.from({ length: 25 }, () => num(0))
  c.alpha = ''
}, { immediate: true })
define('CLKEY', (c) => void (c.custom = []))
define('CLMEN', (c) => {
  c.keyMenu = []
  c.menuLabels = []
})
define('CLLCD', (c) => void (c.pixels = null))
define('BEEP', (c) => {
  if (c.flag(26)) for (const f of [523, 784, 523, 1047]) c.beeps.push([f, 0.09])
})
define('TONE', (c, arg) => {
  if (c.flag(26)) c.beeps.push([220 * 2 ** (number(arg, c) / 6), 0.2])
}, { param: 'digits' })

const print = (c: Calculator42, line: string) => {
  for (let k = 0; k === 0 || k < line.length; k += 24) c.paper.push(line.slice(k, k + 24))
  if (c.paper.length > 500) c.paper.splice(0, c.paper.length - 500)
}
define('PRX', (c) => print(c, c.format(c.x)))
define('PRA', (c) => print(c, c.alpha))
define('PRSTK', (c) => {
  for (const [label, v] of [['T=', c.t], ['Z=', c.z], ['Y=', c.y], ['X=', c.x]] as const) print(c, `${label} ${c.format(v)}`)
})
define('PRΣ', (c) => {
  const s = sums(c)
  for (const key of SUMS.slice(0, c.sigmaSix ? 6 : 13)) print(c, `Σ${key}= ${formatReal(s[key], c.modes)}`)
})
define('PRV', (c, arg) => print(c, `${name(c.target(arg))}= ${c.format(c.read(arg))}`), { param: 'variable' })
define('PRUSR', (c) => {
  for (const [key, v] of c.vars) print(c, `${key}= ${c.format(v)}`)
  for (const label of c.labels()) print(c, `LBL "${label}"`)
})
define('PRLCD', (c) => c.display().forEach((l) => print(c, l)))
define('ADV', (c) => print(c, ''))
define('PRON', (c) => void (c.setFlag(21, true), c.setFlag(55, true)))
define('PROFF', (c) => void (c.setFlag(21, false), c.setFlag(55, false)))

// ----- graphics: 131 dots by 16

const WIDE = 131
const screen = (c: Calculator42) => (c.pixels ??= new Uint8Array(WIDE * 16))
function dot(c: Calculator42, col: number, row: number): void {
  if (col >= 1 && col <= WIDE && row >= 1 && row <= 16) screen(c)[(row - 1) * WIDE + col - 1] = 1
}
define('PIXEL', (c) => {
  const x = Math.round(c.real())
  const y = Math.round(c.real(c.y))
  // A negative number draws a whole line.
  if (y < 0) for (let col = 1; col <= WIDE; col++) dot(c, col, -y)
  if (x < 0) for (let row = 1; row <= 16; row++) dot(c, -x, row)
  screen(c)
  if (x > 0 && y > 0) dot(c, x, y)
})
define('AGRAP', (c) => {
  const x = Math.round(c.real())
  const y = Math.round(c.real(c.y))
  screen(c)
  Array.from(c.alpha).forEach((ch, k) => {
    for (let bit = 0; bit < 8; bit++) if ((ch.charCodeAt(0) >> bit) & 1) dot(c, x + k, y + bit)
  })
})
