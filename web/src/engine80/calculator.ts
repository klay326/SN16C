// HP-80-style engine, written from the HP-80 Owner's Handbook: four-level stack, one constant,
// money keys that work out the missing value, bonds, dates, statistics, trend lines,
// sum-of-the-digits schedules, accumulated interest and discounted cash flows.

import { solve, type Money } from '../engine70/calculator'
import { entryValue, formatValue, LARGEST, round10, type Entry, type Format } from '../classic/numeric'

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
export type Key80 =
  | Money | Digit | 'gold' | 'pct' | 'tl' | 'sod' | 'day' | 'swap' | 'rdn' | 'sto' | 'pow' | 'mean'
  | 'save' | 'rcl' | 'chs' | 'clx' | 'sub' | 'add' | 'mul' | 'div' | 'dot' | 'sigma'

export interface Display80 { mantissa: string; exponent: string; blinking: boolean }

/** Values loaded by the top row and not yet used. n and PV can each hold two. */
interface Loaded { n: number[]; pv: number[]; i?: number; pmt?: number; fv?: number }

const MONEY: readonly Money[] = ['n', 'i', 'pmt', 'pv', 'fv']
const isMoney = (k: Key80): k is Money => (MONEY as readonly string[]).includes(k)
const digitOf = (k: Key80): number | null => (k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)
const none = (): Loaded => ({ n: [], pv: [] })
const DAY_MS = 86_400_000

/** A date keyed as month.ddyyyy, as days since 1970, or null if there is no such day. */
export function dateDays(v: number): number | null {
  if (!(v > 0)) return null
  const all = Math.round(v * 1e6)
  const month = Math.floor(all / 1e6)
  const day = Math.floor(all / 1e4) % 100
  const year = all % 1e4
  if (year < 1900 || year > 2099) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return date.getTime() / DAY_MS
}

function daysDate(days: number): number | null {
  const d = new Date(days * DAY_MS)
  const year = d.getUTCFullYear()
  if (year < 1900 || year > 2099) return null
  return round10(d.getUTCMonth() + 1 + d.getUTCDate() / 100 + year / 1e6)
}

/** Price, per 100 of face, of a bond paying `coupon` percent half-yearly that yields `yld` percent. */
export function bondPrice(days: number, yld: number, coupon: number): number {
  const y = yld / 100
  const c = coupon / 100
  const halves = days / 182.5
  if (days <= 182.5) return (200 + 100 * c) / (2 + halves * y) - (1 - halves) * 50 * c
  const j = 1 - (halves % 1)
  const rate = 1 + y / 2
  const maturity = Math.pow(rate, -halves)
  return 100 * maturity + 100 * (c / y) * (Math.pow(rate, j) - maturity) - 50 * c * j
}

function bondYield(days: number, price: number, coupon: number): number | null {
  let low = 1e-7
  let high = 1000
  if (!(price > 0) || bondPrice(days, low, coupon) < price || bondPrice(days, high, coupon) > price) return null
  for (let k = 0; k < 200; k++) {
    const mid = (low + high) / 2
    if (bondPrice(days, mid, coupon) > price) low = mid
    else high = mid
  }
  return high
}

export class Calculator80 {
  x = 0
  y = 0
  z = 0
  t = 0
  constant = 0
  loaded = none()
  format: Format = { style: 'fix', places: 2 }
  gold = false
  error = false
  private entry: Entry | null = null
  private lift = false
  /** The money key just pressed, which CLx can still take back. */
  private last: Money | null = null
  private term: number | null = null
  private sums = { sum: 0, count: 0, squares: 0 }
  private trend = { count: 0, sy: 0, sky: 0, k: 0 }
  private flows: { i: number; value: number; k: number } | null = null
  private digits: { k: number; life: number; amount: number } | null = null

  press(key: Key80): void {
    if (this.error) {
      if (key === 'clx') {
        this.error = this.gold = false
        this.x = 0
        this.lift = false
      }
      return
    }
    if (key === 'gold') {
      this.gold = !this.gold
      return
    }
    const gold = this.gold
    this.gold = false
    const digit = digitOf(key)
    if (digit !== null) {
      if (!gold) return this.type(String(digit))
      this.entry = null
      this.format = digit <= 6 ? { style: 'fix', places: digit } : { style: 'sci', places: 9 }
      return
    }
    if (key === 'dot') return this.type('.')
    if (key === 'chs') {
      if (this.entry) {
        this.entry.negative = !this.entry.negative
        this.x = entryValue(this.entry)
      } else this.x = -this.x
      return
    }
    const typed = this.entry !== null
    const last = this.last
    this.entry = null
    this.last = null
    if (gold) return this.golden(key)
    if (isMoney(key)) return this.money(key, typed)
    switch (key) {
      case 'save':
        this.push()
        this.lift = false
        return
      case 'clx':
        if (last) this.unload(last)
        this.x = 0
        this.lift = false
        return
      case 'sto':
        this.constant = this.x
        this.lift = false
        return
      case 'rcl':
        if (this.lift) this.push()
        this.x = this.constant
        break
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
      case 'swap': [this.x, this.y] = [this.y, this.x]; break
      case 'rdn': [this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]; break
      case 'sigma': this.summation(1); break
      case 'mean': this.mean(); break
      case 'tl': this.line(typed); break
      case 'sod': this.nextYear(); break
      case 'day': {
        const from = dateDays(this.y)
        const to = dateDays(this.x)
        if (from === null || to === null) return this.fail()
        this.term = to - from
        this.drop(this.term)
        break
      }
    }
    this.lift = true
  }

  private golden(key: Key80): void {
    switch (key) {
      case 'clx':
        this.x = this.y = this.z = this.t = 0
        this.loaded = none()
        this.term = this.flows = this.digits = null
        this.sums = { sum: 0, count: 0, squares: 0 }
        this.trend = { count: 0, sy: 0, sky: 0, k: 0 }
        this.lift = false
        return
      case 'pct':
        if (this.y === 0) return this.fail()
        this.x = round10(((this.x - this.y) / this.y) * 100)
        break
      case 'pow':
        if (this.x < 0) return this.fail()
        this.x = round10(Math.sqrt(this.x))
        break
      case 'sigma': this.summation(-1); break
      case 'mean': {
        const { sum, count, squares } = this.sums
        this.x = sum
        this.y = count
        this.z = squares
        this.t = 0
        break
      }
      case 'day': {
        const from = dateDays(this.y)
        const date = from === null ? null : daysDate(from + Math.trunc(this.x))
        if (date === null) return this.fail()
        this.drop(date)
        break
      }
      case 'i': this.bond('yield'); break
      case 'pv': this.bond('price'); break
      case 'pmt': this.interest(); break
      case 'tl': this.intercept(); break
      case 'sod': this.schedule(); break
      default: return
    }
    this.lift = true
  }

  /** A top-row key loads what is shown; after three kinds are loaded, a fourth is worked out. */
  private money(key: Money, typed: boolean): void {
    const l = this.loaded
    const have = MONEY.filter((k) => (k === 'n' || k === 'pv' ? l[k].length > 0 : l[k] !== undefined))
    // n, i and then i again: an add-on rate turned into the true annual rate.
    if (key === 'i' && !typed && have.length === 2 && l.n.length && l.i !== undefined) return this.addOn()
    if (have.includes(key) || have.length < 3) {
      if (key === 'n' || key === 'pv') l[key] = [...l[key], this.x].slice(-2)
      else l[key] = this.x
      this.last = key
      this.lift = false
      return
    }
    const has = { n: false, i: false, pmt: false, pv: false, fv: false }
    for (const k of have) has[k] = true
    const value = solve(key, has, { n: l.n.at(-1) ?? 0, i: l.i ?? 0, pmt: l.pmt ?? 0, pv: l.pv.at(-1) ?? 0, fv: l.fv ?? 0 })
    this.answer(value)
  }

  private answer(value: number | null): void {
    this.loaded = none()
    if (value === null || !Number.isFinite(value)) return this.fail()
    this.x = round10(value)
    this.lift = true
  }

  private unload(key: Money): void {
    if (key === 'n' || key === 'pv') this.loaded[key] = this.loaded[key].slice(0, -1)
    else delete this.loaded[key]
  }

  private addOn(): void {
    const n = this.loaded.n.at(-1)!
    const owed = 1 + (n / 12) * (this.loaded.i! / 100)
    const rate = solve('i', { n: true, i: false, pmt: true, pv: true, fv: false }, { n, i: 0, pmt: 1, pv: n / owed, fv: 0 })
    if (rate === null) return this.fail()
    this.answer(rate * 12)
    this.y = round10(owed / n)
  }

  private bond(want: 'price' | 'yield'): void {
    const { i, pmt, pv, n } = this.loaded
    const days = n.at(-1) ?? this.term
    const given = want === 'price' ? i : pv.at(-1)
    if (days === null || !(days > 0) || pmt === undefined || given === undefined) return this.fail()
    this.answer(want === 'price' ? (given > 0 ? bondPrice(days, given, pmt) : null) : bondYield(days, given, pmt))
  }

  /** Accrued interest on a principal, or the discount on a note, for n days at i percent a year. */
  private interest(): void {
    const { i, pv, fv } = this.loaded
    const n = this.loaded.n.at(-1)
    if (n === undefined || i === undefined) return this.fail()
    const yearly = (n * i) / 100
    this.loaded = none()
    if (fv !== undefined) {
      const d360 = (fv * yearly) / 360
      const d365 = (fv * yearly) / 365
      if (n === 0 || fv === d360 || fv === d365) return this.fail()
      this.x = round10(d360)
      this.y = round10((d360 * 36000) / (n * (fv - d360)))
      this.z = round10(d365)
      this.t = round10((d365 * 36500) / (n * (fv - d365)))
    } else if (pv.length) {
      this.x = round10((pv.at(-1)! * yearly) / 360)
      this.y = round10((pv.at(-1)! * yearly) / 365)
    } else this.fail()
  }

  private summation(sign: 1 | -1): void {
    const l = this.loaded
    if (sign === 1 && l.n.length === 2 && l.i !== undefined && l.pmt !== undefined) return this.accumulated()
    if (sign === 1 && l.pv.length) return this.cashFlow()
    const v = this.x
    ;[this.x, this.y, this.z, this.t] = [round10(this.y + sign * v), this.z + sign, round10(this.t + sign * v * v), 0]
  }

  /** Interest paid after payment `constant` up to payment k, and what is then still owed. */
  private accumulated(): void {
    const [k, n] = this.loaded.n as [number, number]
    const i = this.loaded.i! / 100
    const pmt = this.loaded.pmt!
    const j = this.constant
    this.loaded = none()
    if (!(i > 0)) return this.fail()
    const owed = (after: number) => (pmt * -Math.expm1((after - n) * Math.log1p(i))) / i
    this.x = round10(pmt * (k - j) - (owed(j) - owed(k)))
    this.y = round10(owed(k))
  }

  private cashFlow(): void {
    const { i, pv } = this.loaded
    if (pv.length === 2 && i !== undefined) this.flows = { i: i / 100, value: pv[0]!, k: 0 }
    const flows = this.flows
    this.loaded = none()
    if (!flows) return this.fail()
    flows.k += 1
    flows.value += pv.at(-1)! / Math.pow(1 + flows.i, flows.k)
    this.x = round10(flows.value)
  }

  private mean(): void {
    const sum = this.x
    const count = this.y
    const squares = this.z
    if (count < 2) return this.fail()
    this.sums = { sum, count, squares }
    this.x = round10(sum / count)
    this.y = round10(Math.sqrt(Math.max(0, (squares - (sum * sum) / count) / (count - 1))))
    this.t = count
  }

  private fit(): { slope: number; start: number } | null {
    const { count, sy, sky } = this.trend
    if (count < 2) return null
    const sk = (count * (count + 1)) / 2
    const skk = (count * (count + 1) * (2 * count + 1)) / 6
    const slope = (count * sky - sk * sy) / (count * skk - sk * sk)
    return { slope, start: (sy - slope * sk) / count }
  }

  /** TL: take the next point, or read the line at a time period. */
  private line(typed: boolean): void {
    const asked = this.loaded.n.at(-1)
    if (asked === undefined && typed) {
      this.trend.count += 1
      this.trend.sy += this.x
      this.trend.sky += this.trend.count * this.x
      this.x = this.trend.count
      return
    }
    this.loaded = none()
    this.trend.k = asked ?? this.trend.k + 1
    this.onLine()
  }

  private intercept(): void {
    this.trend.k = 0
    this.onLine()
  }

  private onLine(): void {
    const line = this.fit()
    if (!line) return this.fail()
    this.x = round10(line.start + line.slope * this.trend.k)
    this.y = this.trend.k
    this.z = round10(line.slope)
    this.t = round10(line.start)
  }

  private schedule(): void {
    const [k, life] = this.loaded.n
    const amount = this.loaded.pv.at(-1)
    this.loaded = none()
    if (k === undefined || life === undefined || amount === undefined || !(life >= 1) || k < 1 || k > life) return this.fail()
    this.digits = { k, life, amount }
    this.year()
  }

  private nextYear(): void {
    if (!this.digits || this.digits.k >= this.digits.life) return this.fail()
    this.digits.k += 1
    this.year()
  }

  /** This year's share by the sum of the digits, and what remains after it. */
  private year(): void {
    const { k, life, amount } = this.digits!
    const share = (2 * (life - k + 1) * amount) / (life * (life + 1))
    this.x = round10(share)
    this.y = round10((share * (life - k)) / 2)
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
    this.gold = false
    this.last = null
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

  get display(): Display80 {
    if (this.error) return { mantissa: '0.00', exponent: '', blinking: true }
    const e = this.entry
    if (e) {
      const digits = e.digits.includes('.') ? e.digits : `${e.digits}.`
      return { mantissa: (e.negative ? '-' : '') + digits, exponent: '', blinking: false }
    }
    const d = formatValue(this.x, this.format)
    return { mantissa: d.mantissa, exponent: d.exponent, blinking: false }
  }

  get displayText(): string {
    const d = this.display
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  toJSON() {
    const { x, y, z, t, constant, format } = this
    return { x, y, z, t, constant, format }
  }

  static fromJSON(raw: unknown): Calculator80 {
    const c = new Calculator80()
    const s = (raw ?? {}) as Record<string, unknown>
    for (const key of ['x', 'y', 'z', 't', 'constant'] as const) {
      const v = s[key]
      if (typeof v === 'number' && Math.abs(v) <= LARGEST) c[key] = v
    }
    const f = s.format as Format | undefined
    if (f && (f.style === 'fix' || f.style === 'sci') && Number.isInteger(f.places) && f.places >= 0 && f.places <= 9) c.format = { ...f }
    c.lift = true
    return c
  }
}
