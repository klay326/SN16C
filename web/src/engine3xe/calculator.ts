// HP-31E and HP-32E style engine, written from their owner's handbooks: the four-level stack with
// gold (and on the 32E blue) shifted functions, conversions, and on the 32E statistics and the
// normal distribution.

import { entryValue, LARGEST, type Entry } from '../classic/numeric'
import { cap, format21 } from '../engine21/calculator'
import { format67 } from '../engine67/calculator'

export type Model = '31E' | '32E'
export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
/** Keys are named for their place: the top two rows as k11-k25, the rest by what they print. */
export type KeyE =
  | Digit | 'k11' | 'k12' | 'k13' | 'k14' | 'k15' | 'k21' | 'k22' | 'sto' | 'rcl' | 'k25'
  | 'enter' | 'chs' | 'eex' | 'clx' | 'sub' | 'add' | 'mul' | 'div' | 'dot' | 'pct' | 'f' | 'g'

export type Angle = 'deg' | 'rad' | 'grd'
export interface FormatE { style: 'fix' | 'sci' | 'eng'; places: number }
export interface DisplayE { mantissa: string; exponent: string; blinking: boolean }

type Op = () => void
type Table = Partial<Record<KeyE, Op>>

const digitOf = (k: KeyE): number | null => (k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)
const ARITHMETIC: readonly KeyE[] = ['add', 'sub', 'mul', 'div']

/** A decimal hour as hours, minutes and seconds (H.MMSSss), and back. */
function toHMS(v: number): number {
  const a = Math.abs(v)
  const h = Math.floor(a)
  const minutes = cap((a - h) * 60)
  const m = Math.floor(minutes)
  return Math.sign(v) * (h + m / 100 + cap((minutes - m) * 60) / 10000)
}

function toHours(v: number): number {
  const a = Math.abs(v)
  const h = Math.floor(a)
  const hundredths = cap((a - h) * 100)
  const m = Math.floor(hundredths)
  return Math.sign(v) * (h + m / 60 + cap((hundredths - m) * 100) / 3600)
}

/** The area under the standard normal curve to the left of x. */
export function normal(x: number): number {
  const z = Math.abs(x) / Math.SQRT2
  let tail: number
  if (z < 2) {
    let term = z
    let sum = z
    for (let n = 1; n < 60; n++) {
      term *= (-z * z) / n
      sum += term / (2 * n + 1)
    }
    tail = 1 - (2 / Math.sqrt(Math.PI)) * sum
  } else {
    let d = z
    for (let n = 80; n > 0; n--) d = z + n / 2 / d
    tail = Math.exp(-z * z) / Math.sqrt(Math.PI) / d
  }
  return x < 0 ? tail / 2 : 1 - tail / 2
}

export function inverseNormal(p: number): number {
  let lo = -40
  let hi = 40
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2
    if (normal(mid) < p) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export class CalculatorE {
  x = 0
  y = 0
  z = 0
  t = 0
  lastX = 0
  memory: number[]
  format: FormatE = { style: 'fix', places: 4 }
  angle: Angle = 'deg'
  /** Shows all ten digits until the next key. */
  mantissa = false
  private failure: number | null = null
  /** Keys of an unfinished instruction. */
  private keys: KeyE[] = []
  private entry: Entry | null = null
  private lift = false

  constructor(readonly model: Model) {
    this.memory = Array<number>(model === '31E' ? 4 : 15).fill(0)
  }

  get armed(): KeyE | null {
    return this.keys[0] ?? null
  }

  get error(): boolean {
    return this.failure !== null
  }

  press(key: KeyE): void {
    this.mantissa = false
    if (this.failure !== null) {
      this.failure = null
      return
    }
    const held = this.keys
    if (held.length) return this.complete(held, key)
    if (key === 'f' || (key === 'g' && this.model === '32E') || key === 'sto' || key === 'rcl') {
      this.keys = [key]
      return
    }
    const digit = digitOf(key)
    if (digit !== null) return this.type(String(digit))
    if (key === 'dot') return this.type('.')
    if (key === 'eex') return this.exponent()
    if (key === 'chs') return this.changeSign()
    this.run(this.plain(), key)
  }

  private complete(held: KeyE[], key: KeyE): void {
    const [a, b] = held
    const digit = digitOf(key)
    this.keys = []
    if (a === 'f' || a === 'g') {
      if (b) {
        // FIX, SCI or ENG, waiting for its digit.
        if (digit === null) return this.press(key)
        this.entry = null
        this.format = { style: b === 'k11' ? 'fix' : b === 'k12' ? 'sci' : 'eng', places: digit }
        return
      }
      if (a === 'f' && (key === 'k11' || key === 'k12' || (key === 'k13' && this.model === '32E'))) {
        this.keys = [a, key]
        return
      }
      if (a === 'f' && key === 'enter' && this.model === '32E') return
      if (key === 'f' || key === 'g') {
        this.keys = [key]
        return
      }
      return this.run(a === 'f' ? this.gold() : this.blue(), key)
    }
    // STO and RCL: an arithmetic sign, a decimal point, then the register.
    if (a === 'sto' && !b && ARITHMETIC.includes(key)) {
      this.keys = [a, key]
      return
    }
    if (key === 'dot' && this.model === '32E' && held[held.length - 1] !== 'dot') {
      this.keys = [...held, key]
      return
    }
    if (digit === null) return this.press(key)
    const dotted = held[held.length - 1] === 'dot'
    const at = dotted ? 9 + digit : digit
    if ((dotted && digit > 5) || at >= this.memory.length) return this.fail(2)
    this.entry = null
    if (a === 'rcl') return this.put(this.memory[at]!)
    const op = b && ARITHMETIC.includes(b) ? b : null
    if (op === null) this.memory[at] = this.x
    else {
      const m = this.memory[at]!
      if (op === 'div' && this.x === 0) return this.fail(0)
      const v = op === 'add' ? m + this.x : op === 'sub' ? m - this.x : op === 'mul' ? m * this.x : m / this.x
      if (Math.abs(v) > LARGEST) return this.fail(1)
      this.memory[at] = cap(v)
    }
    this.lift = true
  }

  private run(table: Table, key: KeyE): void {
    const op = table[key]
    if (!op) return
    this.entry = null
    this.lift = true
    op()
  }

  private plain(): Table {
    const shared: Table = {
      k21: () => ([this.x, this.y] = [this.y, this.x]),
      k22: () => ([this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]),
      enter: () => {
        this.push()
        this.lift = false
      },
      clx: () => {
        this.x = 0
        this.lift = false
      },
      add: () => this.two(this.y + this.x),
      sub: () => this.two(this.y - this.x),
      mul: () => this.two(this.y * this.x),
      div: () => (this.x === 0 ? this.fail(0) : this.two(this.y / this.x)),
      pct: () => this.one((this.y * this.x) / 100),
      k11: () => this.root(),
      k12: () => this.reciprocal(),
      k13: () => this.power(),
    }
    if (this.model === '31E') return { ...shared, k14: () => this.one(Math.exp(this.x)), k15: () => this.log(Math.log) }
    return { ...shared, k25: () => this.sum(1) }
  }

  private gold(): Table {
    const inches = () => this.one(this.x / 25.4)
    const fahrenheit = () => this.one((this.x * 9) / 5 + 32)
    const pounds = () => this.one(this.x / 0.45359237)
    const trig = (fn: (a: number) => number) => () => this.one(clean(fn(this.radians(this.x))))
    const tan = () => {
      const a = this.radians(this.x)
      this.one(clean(Math.cos(a)) === 0 ? LARGEST : clean(Math.tan(a)))
    }
    if (this.model === '31E') {
      return {
        k13: () => this.put(Math.PI), k14: () => this.one(Math.pow(10, this.x)), k15: () => this.log(Math.log10),
        k21: () => (this.angle = 'deg'), k22: () => (this.angle = 'rad'), sto: () => (this.angle = 'grd'), rcl: () => this.put(this.lastX),
        enter: () => (this.mantissa = true),
        chs: () => this.clearAll(), eex: () => this.memory.fill(0), clx: () => this.clearStack(),
        sub: () => this.rectangular(), add: () => this.polar(),
        mul: () => this.one(this.angleOf(this.x)), div: () => this.one(this.radians(this.x)),
        d7: trig(Math.sin), d8: trig(Math.cos), d9: tan,
        d4: () => this.arc(Math.asin), d5: () => this.arc(Math.acos), d6: () => this.one(this.angleOf(Math.atan(this.x))),
        d1: inches, d2: fahrenheit, d3: pounds,
        d0: () => this.one(this.x * 25.4), dot: () => this.one(((this.x - 32) * 5) / 9), pct: () => this.one(this.x * 0.45359237),
      }
    }
    return {
      k21: () => this.one(normal(this.x)), k22: () => this.estimate('y'), sto: () => this.line(), rcl: () => this.means(), k25: () => this.sum(-1),
      chs: () => this.clearAll(), eex: () => this.memory.fill(0, 0, 9), clx: () => this.memory.fill(0, 9),
      sub: inches, add: fahrenheit, mul: pounds, div: () => this.one(this.x / 3.785411784),
      d7: trig(Math.sin), d8: trig(Math.cos), d9: tan,
      d4: () => this.rectangular(), d5: () => this.one((this.x / 180) * Math.PI), d6: () => this.one(toHMS(this.x)),
      d1: () => this.one(Math.sinh(this.x)), d2: () => this.one(Math.cosh(this.x)), d3: () => this.one(Math.tanh(this.x)),
      d0: () => this.log(Math.log), dot: () => this.log(Math.log10),
      pct: () => (this.memory[10] === 0 ? this.fail(0) : this.one((100 * this.x) / this.memory[10]!)),
    }
  }

  private blue(): Table {
    return {
      k11: () => this.one(this.x * this.x), k12: () => this.put(Math.PI), k13: () => this.put(this.lastX),
      k21: () => (this.x <= 0 || this.x >= 1 ? this.fail(0) : this.one(inverseNormal(this.x))),
      k22: () => this.estimate('x'), sto: () => this.correlation(), rcl: () => this.deviations(), k25: () => this.factorial(),
      enter: () => (this.mantissa = true),
      chs: () => (this.angle = 'rad'), eex: () => (this.angle = 'grd'), clx: () => (this.angle = 'deg'),
      sub: () => this.one(this.x * 25.4), add: () => this.one(((this.x - 32) * 5) / 9), mul: () => this.one(this.x * 0.45359237), div: () => this.one(this.x * 3.785411784),
      d7: () => this.arc(Math.asin), d8: () => this.arc(Math.acos), d9: () => this.one(this.angleOf(Math.atan(this.x))),
      d4: () => this.polar(), d5: () => this.one((this.x / Math.PI) * 180), d6: () => this.one(toHours(this.x)),
      d1: () => this.one(Math.asinh(this.x)),
      d2: () => (this.x < 1 ? this.fail(0) : this.one(Math.acosh(this.x))),
      d3: () => (Math.abs(this.x) >= 1 ? this.fail(0) : this.one(Math.atanh(this.x))),
      d0: () => this.one(Math.exp(this.x)), dot: () => this.one(Math.pow(10, this.x)),
      pct: () => (this.y === 0 ? this.fail(0) : this.one((100 * (this.x - this.y)) / this.y)),
    }
  }

  private one(v: number): void {
    this.lastX = this.x
    this.x = cap(v)
  }

  private two(v: number): void {
    this.lastX = this.x
    this.x = cap(v)
    this.y = this.z
    this.z = this.t
  }

  private put(v: number): void {
    if (this.lift) this.push()
    this.x = cap(v)
    this.lift = true
  }

  private push(): void {
    this.t = this.z
    this.z = this.y
    this.y = this.x
  }

  private fail(code: number): void {
    this.entry = null
    this.keys = []
    this.failure = code
  }

  private root(): void {
    if (this.x < 0) return this.fail(0)
    this.one(Math.sqrt(this.x))
  }

  private reciprocal(): void {
    if (this.x === 0) return this.fail(0)
    this.one(1 / this.x)
  }

  private power(): void {
    if ((this.y === 0 && this.x <= 0) || (this.y < 0 && !Number.isInteger(this.x))) return this.fail(0)
    this.two(Math.pow(this.y, this.x))
  }

  private log(fn: (v: number) => number): void {
    if (this.x <= 0) return this.fail(0)
    this.one(fn(this.x))
  }

  private arc(fn: (v: number) => number): void {
    if (fn !== Math.atan && Math.abs(this.x) > 1) return this.fail(0)
    this.one(this.angleOf(fn(this.x)))
  }

  private rectangular(): void {
    const a = this.radians(this.y)
    const r = this.x
    this.lastX = r
    this.x = cap(r * clean(Math.cos(a)))
    this.y = cap(r * clean(Math.sin(a)))
  }

  private polar(): void {
    const { x, y } = this
    this.lastX = x
    this.x = cap(Math.hypot(x, y))
    this.y = cap(this.angleOf(Math.atan2(y, x)))
  }

  private clearStack(): void {
    this.x = this.y = this.z = this.t = 0
    this.lift = false
  }

  private clearAll(): void {
    this.clearStack()
    this.lastX = 0
    this.memory.fill(0)
  }

  private factorial(): void {
    if (this.x < 0 || !Number.isInteger(this.x)) return this.fail(0)
    let v = 1
    for (let i = 2; i <= this.x && v <= LARGEST; i++) v *= i
    this.one(v)
  }

  private radians(v: number): number {
    if (this.angle === 'rad') return v
    const turn = this.angle === 'deg' ? 360 : 400
    return ((v % turn) / turn) * 2 * Math.PI
  }

  private angleOf(radians: number): number {
    return this.angle === 'rad' ? radians : (radians / Math.PI) * (this.angle === 'deg' ? 180 : 200)
  }

  // Statistics, kept in R.0 to R.5.

  private sum(sign: 1 | -1): void {
    const { x, y } = this
    const add = (i: number, v: number) => (this.memory[i] = cap(this.memory[i]! + sign * v))
    add(9, 1)
    add(10, x)
    add(11, x * x)
    add(12, y)
    add(13, y * y)
    add(14, x * y)
    this.lastX = x
    this.x = this.memory[9]!
    this.lift = false
  }

  private sums(): { n: number; sx: number; sy: number; dx: number; dy: number; dxy: number } {
    const [n, sx, sxx, sy, syy, sxy] = this.memory.slice(9) as [number, number, number, number, number, number]
    return { n, sx, sy, dx: n * sxx - sx * sx, dy: n * syy - sy * sy, dxy: n * sxy - sx * sy }
  }

  /** Puts a pair of answers in X and Y, lifting what was there. */
  private pair(x: number, y: number): void {
    if (this.lift) {
      this.push()
      this.push()
    }
    this.x = cap(x)
    this.y = cap(y)
  }

  private means(): void {
    const { n, sx, sy } = this.sums()
    if (n === 0) return this.fail(3)
    this.pair(sx / n, sy / n)
  }

  private deviations(): void {
    const { n, dx, dy } = this.sums()
    if (n < 2 || dx < 0 || dy < 0) return this.fail(3)
    this.pair(Math.sqrt(dx / (n * (n - 1))), Math.sqrt(dy / (n * (n - 1))))
  }

  private fit(): { slope: number; intercept: number } | null {
    const { n, sx, sy, dx, dxy } = this.sums()
    if (n < 2 || dx === 0) return null
    const slope = dxy / dx
    return { slope, intercept: (sy - slope * sx) / n }
  }

  private line(): void {
    const fit = this.fit()
    if (!fit) return this.fail(3)
    this.pair(fit.intercept, fit.slope)
  }

  private estimate(of: 'x' | 'y'): void {
    const fit = this.fit()
    if (!fit || (of === 'x' && fit.slope === 0)) return this.fail(3)
    this.one(of === 'y' ? fit.intercept + fit.slope * this.x : (this.x - fit.intercept) / fit.slope)
  }

  private correlation(): void {
    const { n, dx, dy, dxy } = this.sums()
    if (n < 2 || dx <= 0 || dy <= 0) return this.fail(3)
    this.put(dxy / Math.sqrt(dx * dy))
  }

  // Keying in.

  private changeSign(): void {
    const e = this.entry
    if (!e) {
      this.x = -this.x
      return
    }
    if (e.exponent !== null) e.exponentNegative = !e.exponentNegative
    else e.negative = !e.negative
    this.x = entryValue(e)
  }

  private begin(digits: string): void {
    if (this.lift) this.push()
    this.entry = { digits, negative: false, exponent: null, exponentNegative: false }
    this.lift = true
  }

  private exponent(): void {
    if (!this.entry) this.begin('1')
    const e = this.entry!
    if (e.exponent === null) e.exponent = '00'
    this.x = entryValue(e)
  }

  private type(c: string): void {
    const e = this.entry
    if (!e) this.begin(c === '.' ? '0.' : c)
    else if (e.exponent !== null) {
      if (c === '.') return
      e.exponent = (e.exponent + c).slice(-2)
    } else {
      if (c === '.' && e.digits.includes('.')) return
      if (c !== '.' && e.digits.replace('.', '').length >= 10) return
      e.digits = e.digits === '0' && c !== '.' ? c : e.digits + c
    }
    this.x = entryValue(this.entry!)
  }

  get display(): DisplayE {
    const d = (mantissa: string, exponent = '') => ({ mantissa, exponent, blinking: false })
    if (this.failure !== null) return d(`Error ${this.failure}`)
    if (this.mantissa) {
      const [m = '0'] = Math.abs(this.x).toExponential(9).split('e')
      return d(m.replace('.', ''))
    }
    const e = this.entry
    if (e) {
      const digits = e.digits.includes('.') ? e.digits : `${e.digits}.`
      return d((e.negative ? '-' : '') + digits, e.exponent === null ? '' : (e.exponentNegative ? '-' : '') + e.exponent)
    }
    const { style, places } = this.format
    const shown = style === 'eng' ? format67(this.x, { style, places: Math.min(places, 7) }) : format21(this.x, { style, places })
    return d(shown.mantissa, shown.exponent)
  }

  get displayText(): string {
    const d = this.display
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  toJSON() {
    const { x, y, z, t, lastX, memory, format, angle } = this
    return { x, y, z, t, lastX, memory, format, angle }
  }

  static fromJSON(model: Model, raw: unknown): CalculatorE {
    const c = new CalculatorE(model)
    const s = (raw ?? {}) as Record<string, unknown>
    const ok = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= LARGEST
    for (const key of ['x', 'y', 'z', 't', 'lastX'] as const) if (ok(s[key])) c[key] = s[key]
    if (Array.isArray(s.memory) && s.memory.length === c.memory.length && s.memory.every(ok)) c.memory = [...s.memory]
    const f = s.format as FormatE | undefined
    if (f && ['fix', 'sci', 'eng'].includes(f.style) && Number.isInteger(f.places) && f.places >= 0 && f.places <= 9) c.format = { ...f }
    if (s.angle === 'rad' || s.angle === 'grd') c.angle = s.angle
    c.lift = true
    return c
  }
}

/** Cosines and sines that should be zero come out as tiny remainders. */
function clean(v: number): number {
  return Math.abs(v) < 1e-12 ? 0 : v
}
