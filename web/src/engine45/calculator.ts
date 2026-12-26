// HP-45-style engine, written from the HP-45 Owner's Handbook: four-level stack with LAST X, nine
// registers, FIX/SCI display, three angle modes, polar, degrees-minutes-seconds and statistics.

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'

export type Key45 =
  | 'recip' | 'ln' | 'exp' | 'fix' | 'gold'
  | 'sq' | 'topolar' | 'sin' | 'cos' | 'tan'
  | 'swap' | 'roll' | 'sto' | 'rcl' | 'pct'
  | 'enter' | 'chs' | 'eex' | 'clx'
  | 'sub' | 'add' | 'mul' | 'div' | 'dot' | 'sigma'
  | Digit

export type AngleMode = 'deg' | 'rad' | 'grd'
export interface Format { style: 'fix' | 'sci'; places: number }
export interface Display45 { mantissa: string; exponent: string; blinking: boolean }

type Op = 'add' | 'sub' | 'mul' | 'div'
type Pending = { kind: 'fix' } | { kind: 'sci' } | { kind: 'sto' | 'rcl'; op: Op | null }

const LARGEST = 9.999999999e99
/** Units in half a turn, per angle mode. */
const HALF_TURN: Record<AngleMode, number> = { deg: 180, rad: Math.PI, grd: 200 }
const isOp = (k: string): k is Op => k === 'add' || k === 'sub' || k === 'mul' || k === 'div'

interface Entry { digits: string; negative: boolean; exponent: string | null; exponentNegative: boolean }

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

function apply(op: Op, a: number, b: number): number | null {
  if (op === 'add') return a + b
  if (op === 'sub') return a - b
  if (op === 'mul') return a * b
  return b === 0 ? null : a / b
}

export class Calculator45 {
  x = 0
  y = 0
  z = 0
  t = 0
  lastX = 0
  /** R1 to R9; index 0 is unused. */
  r: number[] = new Array<number>(10).fill(0)
  angle: AngleMode = 'deg'
  format: Format = { style: 'fix', places: 2 }
  error = false
  private entry: Entry | null = null
  private lift = false
  private gold = false
  private pending: Pending | null = null

  /** The prefix key waiting for the rest of its sequence. */
  get armed(): Key45 | null {
    if (this.gold) return 'gold'
    const p = this.pending
    return p === null ? null : p.kind === 'sto' || p.kind === 'rcl' ? p.kind : 'fix'
  }

  press(key: Key45): void {
    if (this.error) {
      this.error = false
      if (key === 'clx') return
    }
    if (key === 'gold') {
      this.gold = !this.gold
      return
    }
    const digit = key.length === 2 && key[0] === 'd' ? Number(key[1]) : null
    const pending = this.pending
    if (pending) {
      this.pending = null
      if (pending.kind === 'fix' || pending.kind === 'sci') {
        if (digit !== null) this.format = { style: pending.kind, places: digit }
        if (digit !== null) return
      } else if (digit !== null && digit >= 1) {
        return this.register(pending.kind, pending.op, digit)
      } else if (isOp(key) && pending.op === null && !this.gold) {
        this.pending = { kind: pending.kind, op: key }
        return
      } else if (pending.kind === 'rcl' && pending.op === null && key === 'sigma' && !this.gold) {
        this.enterValue(this.r[8]!)
        this.lift = true
        this.enterValue(this.r[7]!)
        return
      }
      // Any other key abandons the prefix and does its own job.
    }
    if (this.gold) {
      this.gold = false
      return this.shifted(key)
    }
    if (digit !== null) return this.type(String(digit))
    switch (key) {
      case 'dot': return this.type('.')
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
        } else this.x = -this.x
        return
    }
    this.entry = null
    switch (key) {
      case 'fix': this.pending = { kind: 'fix' }; return
      case 'sto': this.pending = { kind: 'sto', op: null }; return
      case 'rcl': this.pending = { kind: 'rcl', op: null }; return
      case 'enter':
        this.push()
        this.lift = false
        return
      case 'clx':
        this.x = 0
        this.lift = false
        return
      case 'sigma': return this.accumulate(1)
      case 'swap': [this.x, this.y] = [this.y, this.x]; break
      case 'roll': [this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]; break
      case 'add': case 'sub': case 'mul': case 'div': {
        const v = apply(key, this.y, this.x)
        if (v === null) return this.fail()
        this.drop(v)
        break
      }
      case 'recip': if (this.x === 0) return this.fail(); this.unary(1 / this.x); break
      case 'ln': if (this.x <= 0) return this.fail(); this.unary(Math.log(this.x)); break
      case 'exp': this.unary(Math.exp(this.x)); break
      case 'sq': this.unary(this.x * this.x); break
      case 'pct': this.unary((this.x * this.y) / 100); break
      case 'sin': case 'cos': case 'tan': this.unary(this.trig(key, this.x)); this.r[9] = 0; break
      case 'topolar': {
        const x = this.x
        const y = this.y
        this.lastX = x
        this.x = round10(Math.hypot(x, y))
        this.y = round10((Math.atan2(y, x) / Math.PI) * HALF_TURN[this.angle])
        this.r[9] = 0
        break
      }
    }
    this.lift = true
  }

  /** The gold legend above a key. */
  private shifted(key: Key45): void {
    this.entry = null
    switch (key) {
      case 'fix': this.pending = { kind: 'sci' }; return
      case 'enter': this.angle = 'deg'; return
      case 'chs': this.angle = 'rad'; return
      case 'eex': this.angle = 'grd'; return
      case 'clx':
        this.x = this.y = this.z = this.t = 0
        this.r.fill(0, 5)
        this.lift = false
        return
      case 'd7': this.enterValue(2.54); break
      case 'd8': this.enterValue(0.45359237); break
      case 'd9': this.enterValue(3.785411784); break
      case 'dot': this.enterValue(round10(Math.PI)); break
      case 'd0': this.enterValue(this.lastX); break
      case 'sigma': return this.accumulate(-1)
      case 'recip': if (this.y <= 0) return this.fail(); this.drop(Math.pow(this.y, this.x)); break
      case 'ln': if (this.x <= 0) return this.fail(); this.unary(Math.log10(this.x)); break
      case 'exp': this.unary(Math.pow(10, this.x)); break
      case 'sq': if (this.x < 0) return this.fail(); this.unary(Math.sqrt(this.x)); break
      case 'topolar': {
        const radians = (this.y / HALF_TURN[this.angle]) * Math.PI
        const r = this.x
        this.lastX = r
        this.x = round10(r * this.clean(Math.cos(radians)))
        this.y = round10(r * this.clean(Math.sin(radians)))
        this.r[9] = 0
        break
      }
      case 'sin': case 'cos': case 'tan': {
        if (key !== 'tan' && Math.abs(this.x) > 1) return this.fail()
        const f = key === 'sin' ? Math.asin : key === 'cos' ? Math.acos : Math.atan
        this.unary((f(this.x) / Math.PI) * HALF_TURN[this.angle])
        this.r[9] = 0
        break
      }
      case 'swap':
        if (this.x < 0 || !Number.isInteger(this.x) || this.x > 69) return this.fail()
        this.unary(factorial(this.x))
        break
      case 'roll': {
        const [n, squares, sum] = [this.r[5]!, this.r[6]!, this.r[7]!]
        if (n < 2) return this.fail()
        this.lastX = this.x
        this.x = round10(sum / n)
        this.y = round10(Math.sqrt(Math.max(0, (squares - (sum * sum) / n) / (n - 1))))
        break
      }
      case 'sto': {
        const degrees = (this.x / HALF_TURN[this.angle]) * 180
        if (Math.abs(degrees) >= 1e5) return this.fail()
        this.unary(toDms(degrees))
        this.format = { style: 'fix', places: 4 }
        break
      }
      case 'rcl': {
        if (Math.abs(this.x) >= 1e5) return this.fail()
        this.unary((fromDms(this.x) / 180) * HALF_TURN[this.angle])
        break
      }
      case 'pct': if (this.y === 0) return this.fail(); this.unary((100 * (this.x - this.y)) / this.y); break
      default: return
    }
    this.lift = true
  }

  private register(kind: 'sto' | 'rcl', op: Op | null, n: number): void {
    this.entry = null
    if (kind === 'sto') {
      const v = op === null ? this.x : apply(op, this.r[n]!, this.x)
      if (v === null) return this.fail()
      this.r[n] = round10(v)
    } else if (op === null) {
      this.enterValue(this.r[n]!)
    } else {
      const v = apply(op, this.x, this.r[n]!)
      if (v === null) return this.fail()
      this.unary(v)
    }
    this.lift = true
  }

  private accumulate(sign: 1 | -1): void {
    const { x, y, r } = this
    r[5] = round10(r[5]! + sign)
    r[6] = round10(r[6]! + sign * x * x)
    r[7] = round10(r[7]! + sign * x)
    r[8] = round10(r[8]! + sign * y)
    this.lastX = x
    this.x = r[5]
    this.lift = false
  }

  /** Cosines and sines that should be zero come out as tiny remainders. */
  private clean(v: number): number {
    return Math.abs(v) < 1e-12 ? 0 : v
  }

  private trig(fn: 'sin' | 'cos' | 'tan', angle: number): number {
    const radians = ((angle % (2 * HALF_TURN[this.angle])) / HALF_TURN[this.angle]) * Math.PI
    if (fn === 'sin') return this.clean(Math.sin(radians))
    if (fn === 'cos') return this.clean(Math.cos(radians))
    return this.clean(Math.cos(radians)) === 0 ? LARGEST : this.clean(Math.tan(radians))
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
    this.lastX = this.x
    this.x = round10(v)
  }

  /** A two-number result: X takes it and the stack drops, keeping T. */
  private drop(v: number): void {
    this.lastX = this.x
    this.x = round10(v)
    this.y = this.z
    this.z = this.t
  }

  private begin(digits: string): void {
    if (this.lift) this.push()
    this.entry = { digits, negative: false, exponent: null, exponentNegative: false }
    this.lift = true
  }

  private type(c: string): void {
    const e = this.entry
    if (!e) {
      this.begin(c)
    } else if (e.exponent !== null) {
      if (c === '.') return
      e.exponent = (e.exponent + c).slice(-2)
    } else {
      if (c === '.' && e.digits.includes('.')) return
      if (c !== '.' && e.digits.replace('.', '').length >= 10) return
      e.digits = e.digits === '0' && c !== '.' ? c : e.digits + c
    }
    this.x = entryValue(this.entry!)
  }

  get display(): Display45 {
    const e = this.entry
    if (e && !this.error) {
      const digits = e.digits.includes('.') ? e.digits : `${e.digits}.`
      const exponent = e.exponent === null ? '' : (e.exponentNegative ? '-' : '') + e.exponent
      return { mantissa: (e.negative ? '-' : '') + digits, exponent, blinking: false }
    }
    return { ...formatValue(this.x, this.format), blinking: this.error }
  }

  /** Mantissa and exponent as one string, for tests and screen readers. */
  get displayText(): string {
    const d = this.display
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  toJSON() {
    return { x: this.x, y: this.y, z: this.z, t: this.t, lastX: this.lastX, r: this.r, angle: this.angle, format: this.format }
  }

  static fromJSON(raw: unknown): Calculator45 {
    const c = new Calculator45()
    const s = (raw ?? {}) as Record<string, unknown>
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
    for (const k of ['x', 'y', 'z', 't', 'lastX'] as const) c[k] = num(s[k])
    if (Array.isArray(s.r)) c.r = c.r.map((_, i) => num((s.r as unknown[])[i]))
    if (s.angle === 'rad' || s.angle === 'grd') c.angle = s.angle
    const f = s.format as Partial<Format> | undefined
    if (f && (f.style === 'fix' || f.style === 'sci') && typeof f.places === 'number') c.format = { style: f.style, places: f.places }
    c.lift = true
    return c
  }
}

function factorial(n: number): number {
  let v = 1
  for (let i = 2; i <= n; i++) v *= i
  return v
}

/** Decimal degrees to dd.mmss. */
function toDms(degrees: number): number {
  const seconds = Math.round(Math.abs(degrees) * 3600 * 1e5) / 1e5
  const d = Math.floor(seconds / 3600)
  const m = Math.floor((seconds - d * 3600) / 60)
  const s = seconds - d * 3600 - m * 60
  return Math.sign(degrees) * (d + m / 100 + s / 10000)
}

/** dd.mmss to decimal degrees. */
function fromDms(v: number): number {
  const units = Math.round(Math.abs(v) * 1e8)
  const d = Math.floor(units / 1e8)
  const rest = units - d * 1e8
  const m = Math.floor(rest / 1e6)
  const s = (rest - m * 1e6) / 1e4
  return Math.sign(v) * (d + m / 60 + s / 3600)
}

function scientific(v: number, places: number): { mantissa: string; exponent: string } {
  const [m = '', e = '0'] = v.toExponential(places).split('e')
  const exp = Number(e)
  return { mantissa: m.includes('.') ? m : `${m}.`, exponent: (exp < 0 ? '-' : '') + String(Math.abs(exp)).padStart(2, '0') }
}

/** FIX n or SCI n. A number too long for FIX is shown in full scientific notation. */
function formatValue(v: number, f: Format): { mantissa: string; exponent: string } {
  if (f.style === 'sci') return scientific(v, f.places)
  // Round half up on the decimal digits, not on the binary value.
  const a = Math.abs(v)
  const [m = '0', e = '0'] = a.toExponential(9).split('e')
  const rounded = Number(`${Math.round(Number(`${m}e${Number(e) + f.places}`))}e-${f.places}`)
  if (rounded >= 1e10) return scientific(v, 9)
  const text = rounded.toFixed(f.places)
  if (text.replace('.', '').length > 10) return scientific(v, 9)
  const sign = v < 0 && rounded !== 0 ? '-' : ''
  return { mantissa: sign + (text.includes('.') ? text : `${text}.`), exponent: '' }
}
