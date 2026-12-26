// HP-21-style engine, written from the HP-21 Owner's Handbook: four-level stack, one storage
// register with arithmetic, scientific functions and fixed or scientific display.

import { entryValue, formatValue, LARGEST, round10, type Entry } from '../classic/numeric'

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
export type Key21 =
  | Digit | 'recip' | 'sin' | 'cos' | 'tan' | 'shift' | 'swap' | 'rdn' | 'exp' | 'sto' | 'rcl'
  | 'enter' | 'chs' | 'eex' | 'clx' | 'sub' | 'add' | 'mul' | 'div' | 'dot' | 'dsp'

export interface Display21 { mantissa: string; exponent: string; blinking: boolean }
export interface Format21 { style: 'fix' | 'sci'; places: number }
export type Angle = 'deg' | 'rad'

const digitOf = (k: Key21): number | null => (k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)

export function format21(v: number, f: Format21): { mantissa: string; exponent: string } {
  if (f.style === 'fix') {
    // Ten digits are shown at most, so large numbers give up decimal places.
    const whole = Math.abs(v) >= 1 ? Math.floor(Math.log10(Math.abs(v))) + 1 : 1
    const shown = formatValue(v, { style: 'fix', places: Math.max(0, Math.min(f.places, 10 - whole)) })
    const fits = !shown.exponent && !(v !== 0 && Number(shown.mantissa) === 0)
    return fits ? shown : format21(v, { style: 'sci', places: 7 })
  }
  const d = formatValue(v, f)
  // An overflow is held at all nines, which must not round up to a three-digit exponent.
  if (d.exponent === '100') return { mantissa: `${v < 0 ? '-' : ''}9.9999999`, exponent: '99' }
  // Only seven decimals fit, though the rounding may be further along.
  return { mantissa: d.mantissa.replace(/(\.\d{7})\d+$/, '$1'), exponent: d.exponent }
}

export class Calculator21 {
  x = 0
  y = 0
  z = 0
  t = 0
  memory = 0
  format: Format21 = { style: 'fix', places: 2 }
  angle: Angle = 'deg'
  error = false
  shift = false
  /** 'dsp' waits for a digit or the point; 'fix' for the digit after the point. */
  private pending: 'dsp' | 'fix' | null = null
  private entry: Entry | null = null
  private lift = false

  get armed(): 'shift' | 'dsp' | null {
    return this.shift ? 'shift' : this.pending ? 'dsp' : null
  }

  press(key: Key21): void {
    if (this.error) {
      const number = digitOf(key) !== null || key === 'dot' || key === 'eex'
      if (key !== 'clx' && !number) return
      this.error = this.shift = false
      this.pending = null
      this.x = 0
      this.lift = false
      if (!number) return
    }
    if (key === 'shift') {
      this.shift = !this.shift
      this.pending = null
      return
    }
    const shift = this.shift
    this.shift = false
    const pending = this.pending
    this.pending = null
    const digit = digitOf(key)
    if (pending && !shift) {
      if (digit !== null) {
        this.entry = null
        this.format = { style: pending === 'fix' ? 'fix' : 'sci', places: digit }
        return
      }
      if (pending === 'dsp' && key === 'dot') {
        this.pending = 'fix'
        return
      }
    }
    if (shift) return this.shifted(key)
    if (digit !== null) return this.type(String(digit))
    if (key === 'dot') return this.type('.')
    if (key === 'eex') return this.exponent()
    if (key === 'chs') {
      const e = this.entry
      if (!e) {
        this.x = -this.x
        return
      }
      if (e.exponent !== null) e.exponentNegative = !e.exponentNegative
      else e.negative = !e.negative
      this.x = entryValue(e)
      return
    }
    this.entry = null
    switch (key) {
      case 'dsp':
        this.pending = 'dsp'
        return
      case 'enter':
        this.push()
        this.lift = false
        return
      case 'clx':
        this.x = 0
        this.lift = false
        return
      case 'sto':
        this.memory = this.x
        break
      case 'rcl':
        if (this.lift) this.push()
        this.x = this.memory
        break
      case 'swap': [this.x, this.y] = [this.y, this.x]; break
      case 'rdn': [this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]; break
      case 'add': this.drop(this.y + this.x); break
      case 'sub': this.drop(this.y - this.x); break
      case 'mul': this.drop(this.y * this.x); break
      case 'div':
        if (this.x === 0) return this.fail()
        this.drop(this.y / this.x)
        break
      case 'recip':
        if (this.x === 0) return this.fail()
        this.unary(1 / this.x)
        break
      case 'exp': this.unary(Math.exp(this.x)); break
      case 'sin': this.unary(clean(Math.sin(this.radians(this.x)))); break
      case 'cos': this.unary(clean(Math.cos(this.radians(this.x)))); break
      case 'tan': {
        const a = this.radians(this.x)
        this.unary(clean(Math.cos(a)) === 0 ? LARGEST : clean(Math.tan(a)))
        break
      }
    }
    this.lift = true
  }

  private shifted(key: Key21): void {
    this.entry = null
    switch (key) {
      case 'recip':
        if (this.y < 0 || (this.y === 0 && this.x <= 0)) return this.fail()
        this.drop(Math.pow(this.y, this.x))
        break
      case 'sin': case 'cos':
        if (Math.abs(this.x) > 1) return this.fail()
        this.unary(this.angleOf((key === 'sin' ? Math.asin : Math.acos)(this.x)))
        break
      case 'tan': this.unary(this.angleOf(Math.atan(this.x))); break
      case 'swap': {
        const a = this.radians(this.y)
        const r = this.x
        this.x = cap(r * clean(Math.cos(a)))
        this.y = cap(r * clean(Math.sin(a)))
        break
      }
      case 'rdn': {
        const { x, y } = this
        this.x = cap(Math.hypot(x, y))
        this.y = cap(this.angleOf(Math.atan2(y, x)))
        break
      }
      case 'exp':
        if (this.x <= 0) return this.fail()
        this.unary(Math.log(this.x))
        break
      case 'sto':
        if (this.x <= 0) return this.fail()
        this.unary(Math.log10(this.x))
        break
      case 'rcl': this.unary(Math.pow(10, this.x)); break
      case 'chs':
        if (this.x < 0) return this.fail()
        this.unary(Math.sqrt(this.x))
        break
      case 'eex':
        if (this.lift) this.push()
        this.x = cap(Math.PI)
        break
      case 'clx':
        this.x = this.y = this.z = this.t = 0
        this.lift = false
        return
      case 'add': this.memory = cap(this.memory + this.x); break
      case 'sub': this.memory = cap(this.memory - this.x); break
      case 'mul': this.memory = cap(this.memory * this.x); break
      case 'div':
        if (this.x === 0) return this.fail()
        this.memory = cap(this.memory / this.x)
        break
      default: return
    }
    this.lift = true
  }

  private radians(v: number): number {
    return this.angle === 'deg' ? ((v % 360) / 180) * Math.PI : v
  }

  private angleOf(radians: number): number {
    return this.angle === 'deg' ? (radians / Math.PI) * 180 : radians
  }

  private fail(): void {
    this.entry = null
    this.error = true
  }

  private push(): void {
    this.t = this.z
    this.z = this.y
    this.y = this.x
  }

  private unary(v: number): void {
    this.x = cap(v)
  }

  private drop(v: number): void {
    this.x = cap(v)
    this.y = this.z
    this.z = this.t
  }

  private begin(digits: string): void {
    if (this.lift) this.push()
    this.entry = { digits, negative: false, exponent: null, exponentNegative: false }
    this.lift = true
  }

  private exponent(): void {
    if (!this.entry) this.begin('1')
    const e = this.entry!
    if (e.exponent === null) {
      // The exponent cannot be added if the number's digits would not stay in the eight shown.
      const [whole = '', fraction = ''] = e.digits.split('.')
      const first = `${whole}${fraction}`.search(/[1-9]/)
      if (whole.length > 8 || first >= 8) return
      e.exponent = '00'
    }
    this.x = entryValue(e)
  }

  private type(c: string): void {
    const e = this.entry
    if (!e) this.begin(c)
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

  get display(): Display21 {
    if (this.error) return { mantissa: 'Error', exponent: '', blinking: false }
    const e = this.entry
    if (e) {
      const digits = e.digits.includes('.') ? e.digits : `${e.digits}.`
      const exponent = e.exponent === null ? '' : (e.exponentNegative ? '-' : '') + e.exponent
      return { mantissa: (e.negative ? '-' : '') + digits, exponent, blinking: false }
    }
    return { ...format21(this.x, this.format), blinking: false }
  }

  get displayText(): string {
    const d = this.display
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  toJSON() {
    const { x, y, z, t, memory, format, angle } = this
    return { x, y, z, t, memory, format, angle }
  }

  static fromJSON(raw: unknown): Calculator21 {
    const c = new Calculator21()
    const s = (raw ?? {}) as Record<string, unknown>
    for (const key of ['x', 'y', 'z', 't', 'memory'] as const) {
      const v = s[key]
      if (typeof v === 'number' && Math.abs(v) <= LARGEST) c[key] = v
    }
    const f = s.format as Format21 | undefined
    if (f && (f.style === 'fix' || f.style === 'sci') && Number.isInteger(f.places) && f.places >= 0 && f.places <= 9) c.format = { ...f }
    if (s.angle === 'rad') c.angle = 'rad'
    c.lift = true
    return c
  }
}

/** Ten digits, held at all nines when the answer is past the display. */
export function cap(v: number): number {
  return Math.abs(v) > LARGEST ? Math.sign(v) * LARGEST : round10(v)
}

/** Cosines and sines that should be zero come out as tiny remainders. */
function clean(v: number): number {
  return Math.abs(v) < 1e-12 ? 0 : v
}
