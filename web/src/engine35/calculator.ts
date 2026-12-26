// HP-35-style engine, written from the HP-35 Operating Manual: a four-level RPN stack, one memory,
// degrees only, ten significant digits and a floating display.

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'

export type Key35 =
  | 'pow' | 'log' | 'ln' | 'exp' | 'clr'
  | 'sqrt' | 'arc' | 'sin' | 'cos' | 'tan'
  | 'recip' | 'swap' | 'roll' | 'sto' | 'rcl'
  | 'enter' | 'chs' | 'eex' | 'clx'
  | 'sub' | 'add' | 'mul' | 'div' | 'dot' | 'pi'
  | Digit

export interface Display35 {
  /** Sign, digits and point, e.g. "-.5075383628" or "9.754604237". */
  mantissa: string
  /** "" in fixed notation, else two digits with an optional "-", e.g. "11" or "-12". */
  exponent: string
  /** True after an improper calculation. */
  blinking: boolean
}

const LARGEST = 9.999999999e99
const DEGREE = Math.PI / 180

interface Entry {
  digits: string
  negative: boolean
  /** null until EEX is pressed. */
  exponent: string | null
  exponentNegative: boolean
}

function round10(v: number): number {
  if (!Number.isFinite(v)) return v > 0 ? LARGEST : -LARGEST
  const r = Number(v.toPrecision(10))
  if (Math.abs(r) >= 1e100) return r > 0 ? LARGEST : -LARGEST
  return Math.abs(r) < 1e-99 ? 0 : r
}

function entryValue(e: Entry): number {
  const m = Number(e.digits === '' || e.digits === '.' ? '0' : e.digits)
  const exp = Number(e.exponent ?? '0') * (e.exponentNegative ? -1 : 1)
  return round10(Number(`${e.negative ? -m : m}e${exp}`))
}

/** Sine, cosine and tangent in degrees, exact at the multiples of 90. */
function trig(fn: 'sin' | 'cos' | 'tan', degrees: number): number {
  const d = degrees % 360
  if (fn === 'tan') {
    if (d % 180 === 0) return 0
    if (Math.abs(d % 180) === 90) return LARGEST
    return Math.tan(d * DEGREE)
  }
  const a = fn === 'cos' ? d + 90 : d
  if (a % 180 === 0) return 0
  return Math.sin(a * DEGREE)
}

export class Calculator35 {
  x = 0
  y = 0
  z = 0
  t = 0
  memory = 0
  private entry: Entry | null = null
  /** Whether the next number keyed (or RCL, or π) pushes X up first. */
  private lift = false
  /** CHS was pressed before the digits of a number that will replace X. */
  private negateNext = false
  private arc = false
  error = false

  press(key: Key35): void {
    if (this.error) {
      if (key !== 'clx' && key !== 'clr') return
      this.error = false
    }
    const digit = key.length === 2 && key[0] === 'd' ? key[1]! : null
    if (digit !== null) return this.type(digit)
    if (key === 'dot') return this.type('.')
    const arc = this.arc
    this.arc = false
    switch (key) {
      case 'eex':
        if (!this.entry) this.begin('1')
        this.entry!.exponent ??= '00'
        this.x = entryValue(this.entry!)
        return
      case 'chs':
        if (this.entry) {
          if (this.entry.exponent !== null) this.entry.exponentNegative = !this.entry.exponentNegative
          else this.entry.negative = !this.entry.negative
          this.x = entryValue(this.entry)
        } else {
          this.x = -this.x
          if (!this.lift) this.negateNext = !this.negateNext
        }
        return
      case 'arc':
        this.arc = !arc
        return
    }
    this.entry = null
    this.negateNext = false
    switch (key) {
      case 'enter':
        this.push()
        this.lift = false
        return
      case 'clx':
        this.x = 0
        this.lift = false
        return
      case 'clr':
        this.x = this.y = this.z = this.t = this.memory = 0
        this.lift = false
        return
      case 'sto':
        this.memory = this.x
        break
      case 'rcl':
        this.enterValue(this.memory)
        break
      case 'pi':
        this.enterValue(round10(Math.PI))
        break
      case 'swap':
        ;[this.x, this.y] = [this.y, this.x]
        break
      case 'roll':
        ;[this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]
        break
      case 'add': this.binary(this.y + this.x); break
      case 'sub': this.binary(this.y - this.x); break
      case 'mul': this.binary(this.y * this.x); break
      case 'div': this.x === 0 ? this.fail() : this.binary(this.y / this.x); break
      // The displayed number is the base and the number entered before it is the power.
      case 'pow': this.x <= 0 ? this.fail() : this.binary(Math.pow(this.x, this.y)); break
      case 'sqrt': this.x < 0 ? this.fail() : this.unary(Math.sqrt(this.x)); break
      case 'recip': this.x === 0 ? this.fail() : this.unary(1 / this.x); break
      case 'ln': this.x <= 0 ? this.fail() : this.unary(Math.log(this.x)); break
      case 'log': this.x <= 0 ? this.fail() : this.unary(Math.log10(this.x)); break
      case 'exp': this.unary(Math.exp(this.x)); break
      case 'sin':
      case 'cos':
      case 'tan':
        if (arc && key !== 'tan' && Math.abs(this.x) > 1) {
          this.fail()
          break
        }
        this.unary(
          arc
            ? (key === 'sin' ? Math.asin : key === 'cos' ? Math.acos : Math.atan)(this.x) / DEGREE
            : trig(key, this.x),
        )
        // Trigonometry borrows the T register.
        this.t = this.z
        break
    }
    this.lift = true
  }

  private fail(): void {
    this.error = true
  }

  private push(): void {
    this.t = this.z
    this.z = this.y
    this.y = this.x
  }

  private enterValue(v: number): void {
    if (this.lift) this.push()
    this.x = v
  }

  private unary(v: number): void {
    this.x = round10(v)
  }

  private binary(v: number): void {
    this.x = round10(v)
    this.y = this.z
    this.z = this.t
  }

  private begin(digits: string): void {
    if (this.lift) this.push()
    this.entry = { digits, negative: this.negateNext, exponent: null, exponentNegative: false }
    this.negateNext = false
    this.lift = true
  }

  private type(c: string): void {
    this.arc = false
    const e = this.entry
    if (!e) {
      this.begin(c)
    } else if (e.exponent !== null) {
      if (c === '.') return
      e.exponent = (e.exponent + c).slice(-2)
    } else {
      if (c === '.' && e.digits.includes('.')) return
      if (e.digits.replace('.', '').length >= 10 && c !== '.') return
      e.digits = e.digits === '0' && c !== '.' ? c : e.digits + c
    }
    this.x = entryValue(this.entry!)
  }

  get display(): Display35 {
    if (this.error) return { mantissa: '0.', exponent: '', blinking: true }
    const e = this.entry
    if (e) {
      const digits = e.digits.includes('.') ? e.digits : `${e.digits}.`
      const exponent = e.exponent === null ? '' : (e.exponentNegative ? '-' : '') + e.exponent
      return { mantissa: (e.negative ? '-' : '') + digits, exponent, blinking: false }
    }
    return { ...format(this.x), blinking: false }
  }

  /** Mantissa and exponent as one string, for tests and screen readers. */
  get displayText(): string {
    const d = this.display
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  toJSON() {
    return { x: this.x, y: this.y, z: this.z, t: this.t, memory: this.memory }
  }

  static fromJSON(raw: unknown): Calculator35 {
    const c = new Calculator35()
    const r = (raw ?? {}) as Record<string, unknown>
    for (const k of ['x', 'y', 'z', 't', 'memory'] as const) {
      const v = r[k]
      if (typeof v === 'number' && Number.isFinite(v)) c[k] = v
    }
    c.lift = true
    return c
  }
}

/** The floating display: fixed from .01 up to ten digits, scientific outside that, no trailing zeros. */
function format(v: number): { mantissa: string; exponent: string } {
  if (v === 0) return { mantissa: '0.', exponent: '' }
  const sign = v < 0 ? '-' : ''
  const a = Math.abs(v)
  const [m = '', e = '0'] = a.toExponential(9).split('e')
  const exp = Number(e)
  const digits = m.replace('.', '').replace(/0+$/, '')
  if (a >= 1e10 || a < 1e-2) {
    const exponent = (exp < 0 ? '-' : '') + String(Math.abs(exp)).padStart(2, '0')
    return { mantissa: `${sign}${digits[0]}.${digits.slice(1)}`, exponent }
  }
  if (exp >= 0) {
    const whole = digits.slice(0, exp + 1).padEnd(exp + 1, '0')
    return { mantissa: `${sign}${whole}.${digits.slice(exp + 1)}`, exponent: '' }
  }
  // Below one the leading zero is not shown; ten places in all, so small values lose their last digit.
  const fraction = ('0'.repeat(-exp - 1) + digits).slice(0, 10).replace(/0+$/, '')
  return { mantissa: `${sign}.${fraction}`, exponent: '' }
}
