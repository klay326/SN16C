// HP-70-style engine, written from the HP-70 Owner's Handbook: four-level stack, the M and K
// memories, and the five money keys n, i, PMT, PV and FV with simple interest and discounts.

import { entryValue, formatValue, LARGEST, round10, type Entry, type Format } from '../classic/numeric'

export type Money = 'n' | 'i' | 'pmt' | 'pv' | 'fv'
export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
export type Key70 =
  | Money | Digit | 'int' | 'pct' | 'dpct' | 'pow' | 'clr' | 'swap' | 'rdn' | 'sto' | 'k' | 'dsp'
  | 'enter' | 'chs' | 'm' | 'mplus' | 'sub' | 'add' | 'mul' | 'div' | 'dot' | 'clx'

export interface Display70 { mantissa: string; exponent: string; blinking: boolean }

const MONEY: readonly Money[] = ['n', 'i', 'pmt', 'pv', 'fv']
const isMoney = (k: Key70): k is Money => (MONEY as readonly string[]).includes(k)
const digitOf = (k: Key70): number | null => (k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)
const zeros = (): Record<Money, number> => ({ n: 0, i: 0, pmt: 0, pv: 0, fv: 0 })
const none = (): Record<Money, boolean> => ({ n: false, i: false, pmt: false, pv: false, fv: false })

/** The fifth number from three that are stored, or null when they do not give one. `i` is a fraction. */
export function solve(want: Money, has: Record<Money, boolean>, v: Record<Money, number>): number | null {
  const { n, pmt, pv, fv } = v
  const i = v.i / 100
  const grow = () => Math.pow(1 + i, n)
  /** Present and future worth of one unit paid at the end of each period. */
  const annuity = (rate: number) => (rate === 0 ? n : -Math.expm1(-n * Math.log1p(rate)) / rate)
  const savings = (rate: number) => (rate === 0 ? n : Math.expm1(n * Math.log1p(rate)) / rate)
  if (want !== 'i' && has.i && i <= -1) return null
  switch (want) {
    case 'fv':
      if (has.n && has.i && has.pv) return pv * grow()
      if (has.n && has.i && has.pmt) return pmt * savings(i)
      return null
    case 'pv':
      if (has.n && has.i && has.pmt) return pmt * annuity(i)
      if (has.n && has.i && has.fv) return fv / grow()
      return null
    case 'pmt':
      if (has.n && has.i && has.pv) return pv / annuity(i)
      if (has.n && has.i && has.fv) return fv / savings(i)
      return null
    case 'n': {
      if (!has.i) return null
      const step = Math.log1p(i)
      if (has.pmt && has.pv) return i === 0 ? pv / pmt : -Math.log1p((-pv * i) / pmt) / step
      if (has.pmt && has.fv) return i === 0 ? fv / pmt : Math.log1p((fv * i) / pmt) / step
      if (has.pv && has.fv) return Math.log(fv / pv) / step
      return null
    }
    case 'i': {
      if (!has.n || n <= 0) return null
      if (has.pv && has.fv) return (Math.pow(fv / pv, 1 / n) - 1) * 100
      if (!has.pmt) return null
      // The worth of an annuity falls as the rate rises; that of savings grows.
      const target = (has.pv ? pv : fv) / pmt
      const short = (rate: number) => (has.pv ? annuity(rate) > target : savings(rate) < target)
      if (!(target > 0) || (has.pv ? target > n : target < n)) return null
      let low = 0
      let high = 1
      while (short(high) && high < 1e9) high *= 2
      for (let k = 0; k < 200; k++) {
        const mid = (low + high) / 2
        if (short(mid)) low = mid
        else high = mid
      }
      return high * 100
    }
  }
}

export class Calculator70 {
  x = 0
  y = 0
  z = 0
  t = 0
  m = 0
  k = 12
  money = zeros()
  /** Which of the money values were keyed in, as opposed to worked out. */
  given = none()
  format: Format = { style: 'fix', places: 2 }
  error = false
  armed: 'sto' | 'dsp' | null = null
  private entry: Entry | null = null
  private lift = false

  press(key: Key70): void {
    if (this.error) {
      if (key === 'clx') {
        this.error = false
        this.x = 0
        this.lift = false
      }
      return
    }
    const armed = this.armed
    this.armed = null
    const digit = digitOf(key)
    if (armed === 'dsp') {
      if (digit !== null) return this.show({ style: 'fix', places: digit })
      if (key === 'dot') return this.show({ style: 'sci', places: 9 })
      if (isMoney(key)) return this.recall(this.money[key])
    }
    if (armed === 'sto' && (key === 'm' || key === 'k')) {
      this.end()
      this[key] = this.x
      this.lift = false
      return
    }
    if (key === 'sto' || key === 'dsp') {
      this.armed = key
      return
    }
    if (digit !== null) return this.type(String(digit))
    if (key === 'dot') return this.type('.')
    if (key === 'chs') {
      if (this.entry) {
        this.entry.negative = !this.entry.negative
        this.x = entryValue(this.entry)
      } else this.x = -this.x
      return
    }
    this.end()
    if (isMoney(key)) return this.money_(key)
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
        this.x = this.y = this.z = this.t = 0
        this.money = zeros()
        this.given = none()
        this.lift = false
        return
      case 'mplus':
        this.m = round10(this.m + this.x)
        this.lift = false
        return
      case 'm': return this.recall(this.m)
      case 'k': return this.recall(this.k)
    }
    switch (key) {
      case 'add': this.drop(this.y + this.x); break
      case 'sub': this.drop(this.y - this.x); break
      case 'mul': this.drop(this.y * this.x); break
      case 'div':
        if (this.x === 0) return this.fail()
        this.drop(this.y / this.x)
        break
      case 'pow':
        if (this.y <= 0) return this.fail()
        this.drop(Math.pow(this.y, this.x))
        break
      case 'pct': this.x = round10((this.y * this.x) / 100); break
      case 'dpct':
        if (this.y === 0) return this.fail()
        this.x = round10(((this.x - this.y) / this.y) * 100)
        break
      case 'swap': [this.x, this.y] = [this.y, this.x]; break
      case 'rdn': [this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]; break
      case 'int': this.interest(); break
    }
    this.lift = true
  }

  /** A top-row key stores what is shown, unless three others are already stored. */
  private money_(key: Money): void {
    const stored = MONEY.filter((k) => this.given[k]).length
    if (this.given[key] || stored < 3) {
      this.money[key] = this.x
      this.given[key] = true
      this.lift = false
      return
    }
    const value = solve(key, this.given, this.money)
    if (value === null || !Number.isFinite(value)) return this.fail()
    this.x = this.money[key] = round10(value)
    this.lift = true
  }

  /** Simple interest on a principal, or the discount on a note, for n days at i percent a year. */
  private interest(): void {
    const { n, i, pv, fv } = this.money
    if (!this.given.n || !this.given.i || !(this.given.pv || this.given.fv)) return this.fail()
    const yearly = (n * i) / 100
    if (this.given.fv) {
      const d360 = (fv * yearly) / 360
      const d365 = (fv * yearly) / 365
      if (n === 0 || fv === d360 || fv === d365) return this.fail()
      this.x = round10(d360)
      this.y = round10((d360 * 36000) / (n * (fv - d360)))
      this.z = round10(d365)
      this.t = round10((d365 * 36500) / (n * (fv - d365)))
      return
    }
    this.t = this.y
    this.x = round10((pv * yearly) / 360)
    this.y = pv
    this.z = round10((pv * yearly) / 365)
  }

  private show(format: Format): void {
    this.end()
    this.format = format
  }

  private recall(v: number): void {
    this.end()
    if (this.lift) this.push()
    this.x = v
    this.lift = true
  }

  private end(): void {
    this.entry = null
  }

  private fail(): void {
    this.error = true
  }

  private push(): void {
    this.t = this.z
    this.z = this.y
    this.y = this.x
  }

  private drop(v: number): void {
    this.x = round10(v)
    this.y = this.z
    this.z = this.t
  }

  private type(c: string): void {
    const e = this.entry
    if (!e) {
      if (this.lift) this.push()
      this.entry = { digits: c, negative: false, exponent: null, exponentNegative: false }
      this.lift = true
    } else {
      if (c === '.' && e.digits.includes('.')) return
      if (c !== '.' && e.digits.replace('.', '').length >= 10) return
      e.digits = e.digits === '0' && c !== '.' ? c : e.digits + c
    }
    this.x = entryValue(this.entry!)
  }

  get display(): Display70 {
    if (this.error) return { mantissa: '0.00', exponent: '', blinking: true }
    const e = this.entry
    if (e) {
      const digits = e.digits.includes('.') ? e.digits : `${e.digits}.`
      return { mantissa: (e.negative ? '-' : '') + digits, exponent: '', blinking: false }
    }
    const d = formatValue(this.x, this.format)
    // Scientific notation drops the zeros at the end.
    const mantissa = d.exponent ? d.mantissa.replace(/(\.\d*?)0+$/, '$1') : d.mantissa
    return { mantissa, exponent: d.exponent, blinking: false }
  }

  get displayText(): string {
    const d = this.display
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  toJSON() {
    const { x, y, z, t, m, k, money, given, format } = this
    return { x, y, z, t, m, k, money, given, format }
  }

  static fromJSON(raw: unknown): Calculator70 {
    const c = new Calculator70()
    const s = (raw ?? {}) as Record<string, unknown>
    const num = (v: unknown, or = 0) => (typeof v === 'number' && Math.abs(v) <= LARGEST ? v : or)
    for (const key of ['x', 'y', 'z', 't', 'm'] as const) c[key] = num(s[key])
    c.k = num(s.k, 12)
    const money = (s.money ?? {}) as Record<string, unknown>
    const given = (s.given ?? {}) as Record<string, unknown>
    for (const key of MONEY) {
      c.money[key] = num(money[key])
      c.given[key] = given[key] === true
    }
    const f = s.format as Format | undefined
    if (f && (f.style === 'fix' || f.style === 'sci') && Number.isInteger(f.places) && f.places >= 0 && f.places <= 9) c.format = { ...f }
    c.lift = true
    return c
  }
}
