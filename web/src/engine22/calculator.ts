// HP-22-style engine, written from the HP-22 Owner's Handbook: four-level stack, ten registers,
// money keys that remember which values have been entered, amortisation and statistics.

import { entryValue, LARGEST, type Entry } from '../classic/numeric'
import { cap, format21, type Format21 } from '../engine21/calculator'
import { solve, type Money } from '../engine70/calculator'

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
export type Key22 =
  | Money | Digit | 'swap' | 'rdn' | 'sto' | 'rcl' | 'shift' | 'enter' | 'chs' | 'pct' | 'clx'
  | 'sub' | 'add' | 'mul' | 'div' | 'dot' | 'splus'

const MONEY: readonly Money[] = ['n', 'i', 'pmt', 'pv', 'fv']
const isMoney = (k: Key22): k is Money => (MONEY as readonly string[]).includes(k)
const digitOf = (k: Key22): number | null => (k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)
const zeroed = () => ({ n: 0, i: 0, pmt: 0, pv: 0, fv: 0 }) as Record<Money, number>
const off = () => ({ n: false, i: false, pmt: false, pv: false, fv: false }) as Record<Money, boolean>

/** The interest rate, in percent, when payments fall at the start of each period. */
function dueRate(n: number, pmt: number, value: number, loan: boolean): number | null {
  const worth = (r: number) => ((loan ? -Math.expm1(-n * Math.log1p(r)) : Math.expm1(n * Math.log1p(r))) / r) * (1 + r)
  const target = value / pmt
  if (!(target > 0) || (loan ? target >= n || target <= 1 : target <= n)) return null
  let low = 0
  let high = 1
  const short = (r: number) => (loan ? worth(r) > target : worth(r) < target)
  while (short(high) && high < 1e9) high *= 2
  for (let k = 0; k < 200; k++) {
    const mid = (low + high) / 2
    if (short(mid)) low = mid
    else high = mid
  }
  return high * 100
}

export class Calculator22 {
  x = 0
  y = 0
  z = 0
  t = 0
  memory = Array<number>(10).fill(0)
  money = zeroed()
  entered = off()
  begin = false
  format: Format21 = { style: 'fix', places: 2 }
  error = false
  shift = false
  private pending: { op: 'sto' | 'rcl'; arithmetic: 'add' | 'sub' | 'mul' | 'div' | null } | null = null
  private entry: Entry | null = null
  private lift = false

  get armed(): 'shift' | 'sto' | 'rcl' | null {
    return this.shift ? 'shift' : this.pending?.op ?? null
  }

  press(key: Key22): void {
    if (this.error) {
      if (key !== 'clx' && digitOf(key) === null && key !== 'dot') return
      this.error = this.shift = false
      this.pending = null
      this.x = 0
      this.lift = false
      if (key === 'clx') return
    }
    if (key === 'shift') {
      this.shift = !this.shift
      return
    }
    const shift = this.shift
    this.shift = false
    const digit = digitOf(key)
    const pending = this.pending
    this.pending = null
    if (pending) {
      if (digit !== null && !shift) return this.register(pending, digit)
      if (pending.op === 'sto' && !shift && (key === 'add' || key === 'sub' || key === 'mul' || key === 'div')) {
        this.pending = { op: 'sto', arithmetic: key }
        return
      }
      if (pending.op === 'rcl' && !shift && isMoney(key)) {
        this.put(this.money[key])
        return
      }
    }
    if (shift) return this.gold(key)
    if (digit !== null) return this.type(String(digit))
    if (key === 'dot') return this.type('.')
    if (key === 'chs') {
      if (this.entry) {
        this.entry.negative = !this.entry.negative
        this.x = entryValue(this.entry)
      } else this.x = -this.x
      return
    }
    this.entry = null
    if (isMoney(key)) return this.financial(key)
    switch (key) {
      case 'sto': case 'rcl':
        this.pending = { op: key, arithmetic: null }
        return
      case 'enter':
        this.push()
        this.lift = false
        return
      case 'clx':
        this.x = 0
        this.lift = false
        return
      case 'swap': [this.x, this.y] = [this.y, this.x]; break
      case 'rdn': [this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]; break
      case 'add': this.drop(this.y + this.x); break
      case 'sub': this.drop(this.y - this.x); break
      case 'mul': this.drop(this.y * this.x); break
      case 'div':
        if (this.x === 0) return this.fail()
        this.drop(this.y / this.x)
        break
      case 'pct': this.x = cap((this.y * this.x) / 100); break
      case 'splus': return this.accumulate(1)
    }
    this.lift = true
  }

  private gold(key: Key22): void {
    this.entry = null
    const digit = digitOf(key)
    if (digit !== null) {
      this.format = { style: 'fix', places: digit }
      this.lift = true
      return
    }
    const [sxy, sy, count, sxx, sx] = this.memory.slice(5) as [number, number, number, number, number]
    const slope = () => (count * sxy - sx * sy) / (count * sxx - sx * sx)
    const intercept = () => (sy - slope() * sx) / count
    const fits = count >= 2 && count * sxx !== sx * sx
    switch (key) {
      case 'dot': this.format = { style: 'sci', places: 7 }; break
      case 'n': return this.store('n', cap(this.x * 12))
      case 'i': return this.store('i', cap(this.x / 12))
      case 'pmt': return this.accumulated()
      case 'pv': return this.simple()
      case 'fv': return this.balance()
      case 'swap':
        if (!fits) return this.fail()
        this.push()
        this.push()
        this.y = cap(slope())
        this.x = cap(intercept())
        break
      case 'rdn':
        if (!fits) return this.fail()
        this.x = cap(intercept() + slope() * this.x)
        break
      case 'sto':
        if (count === 0) return this.fail()
        this.put(cap(sx / count))
        break
      case 'rcl': {
        const spread = sxx - (sx * sx) / count
        if (count < 2 || spread < 0) return this.fail()
        this.put(cap(Math.sqrt(spread / (count - 1))))
        break
      }
      case 'enter':
        this.entered = off()
        this.memory.fill(0, 5)
        break
      case 'chs':
        if (sx === 0) return this.fail()
        this.x = cap((this.x / sx) * 100)
        break
      case 'pct':
        if (this.y === 0) return this.fail()
        this.x = cap(((this.x - this.y) / this.y) * 100)
        break
      case 'clx':
        this.x = this.y = this.z = this.t = 0
        this.memory.fill(0)
        this.entered = off()
        this.lift = false
        return
      case 'sub':
        if (this.x <= 0) return this.fail()
        this.x = cap(Math.log(this.x))
        break
      case 'add': this.x = cap(Math.exp(this.x)); break
      case 'mul':
        if ((this.y < 0 && !Number.isInteger(this.x)) || (this.y === 0 && this.x <= 0)) return this.fail()
        this.drop(Math.pow(this.y, this.x))
        break
      case 'div':
        if (this.x < 0) return this.fail()
        this.x = cap(Math.sqrt(this.x))
        break
      case 'splus': return this.accumulate(-1)
      default: return
    }
    this.lift = true
  }

  /** A money key stores until three values are in, then works out one of the others. */
  private financial(key: Money): void {
    const count = MONEY.filter((k) => this.entered[k]).length
    if (this.entered[key] || count < 3) return this.store(key, this.x)
    const answer = this.solveFor(key)
    if (answer === null || !Number.isFinite(answer)) return this.fail()
    this.money[key] = cap(answer)
    this.put(this.money[key])
    this.lift = true
  }

  private solveFor(want: Money): number | null {
    const v = { ...this.money }
    const has = this.entered
    if (!this.begin) return solve(want, has, v)
    const grow = 1 + v.i / 100
    if (want === 'i') {
      if (!has.pmt) return solve(want, has, v)
      return dueRate(v.n, v.pmt, has.pv ? v.pv : v.fv, has.pv)
    }
    // A payment at the start of a period is worth one period's interest more.
    v.pmt *= grow
    const answer = solve(want, has, v)
    return want === 'pmt' && answer !== null ? answer / grow : answer
  }

  private store(key: Money, value: number): void {
    const others = MONEY.filter((k) => k !== key && this.entered[k])
    if (!this.entered[key] && others.length >= 3) return this.fail()
    this.money[key] = this.x = value
    this.entered[key] = true
    this.lift = true
  }

  private simple(): void {
    const { n, i, pv } = this.money
    if (!(this.entered.n && this.entered.i && this.entered.pv)) return this.fail()
    this.put(pv)
    this.lift = true
    this.put(cap((pv * n * i) / 36000))
  }

  /** The loan's balance after a payment, and its full term in the n register. */
  private owed(): ((k: number) => number) | null {
    const { pmt, pv } = this.money
    const i = this.money.i / 100
    if (!(this.entered.i && this.entered.pmt && this.entered.pv) || i <= 0 || pmt <= pv * i) return null
    this.money.n = cap(-Math.log1p((-pv * i) / pmt) / Math.log1p(i))
    return (k) => pv * Math.pow(1 + i, k) - pmt * (Math.expm1(k * Math.log1p(i)) / i)
  }

  private accumulated(): void {
    const owed = this.owed()
    const first = this.y
    const last = this.x
    if (!owed || first < 1 || last < first) return this.fail()
    this.x = cap(this.money.pmt * (last - first + 1) - (owed(first - 1) - owed(last)))
    this.lift = true
  }

  private balance(): void {
    const owed = this.owed()
    if (!owed || this.x < 0) return this.fail()
    this.x = cap(owed(this.x))
    this.lift = true
  }

  private accumulate(sign: 1 | -1): void {
    const { x, y, memory: m } = this
    const add = (i: number, v: number) => (m[i] = cap(m[i]! + sign * v))
    add(5, x * y)
    add(6, y)
    add(7, 1)
    add(8, x * x)
    add(9, x)
    this.x = m[7]!
    this.lift = false
  }

  private register(pending: NonNullable<Calculator22['pending']>, at: number): void {
    this.entry = null
    if (pending.op === 'rcl') return this.put(this.memory[at]!)
    const a = pending.arithmetic
    const m = this.memory[at]!
    if (a === 'div' && this.x === 0) return this.fail()
    this.memory[at] = a === null ? this.x : cap(a === 'add' ? m + this.x : a === 'sub' ? m - this.x : a === 'mul' ? m * this.x : m / this.x)
    this.lift = true
  }

  private put(v: number): void {
    this.entry = null
    if (this.lift) this.push()
    this.x = v
    this.lift = true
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

  private drop(v: number): void {
    this.x = cap(v)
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

  get display() {
    if (this.error) return { mantissa: 'Error', exponent: '', blinking: false }
    const e = this.entry
    if (e) {
      const digits = e.digits.includes('.') ? e.digits : `${e.digits}.`
      return { mantissa: (e.negative ? '-' : '') + digits, exponent: '', blinking: false }
    }
    return { ...format21(this.x, this.format), blinking: false }
  }

  get displayText(): string {
    const d = this.display
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  toJSON() {
    const { x, y, z, t, memory, money, entered, begin, format } = this
    return { x, y, z, t, memory, money, entered, begin, format }
  }

  static fromJSON(raw: unknown): Calculator22 {
    const c = new Calculator22()
    const s = (raw ?? {}) as Record<string, unknown>
    const ok = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= LARGEST
    for (const key of ['x', 'y', 'z', 't'] as const) if (ok(s[key])) c[key] = s[key]
    if (Array.isArray(s.memory) && s.memory.length === 10 && s.memory.every(ok)) c.memory = [...s.memory]
    for (const k of MONEY) {
      const v = (s.money as Record<string, unknown> | undefined)?.[k]
      if (ok(v)) c.money[k] = v
      c.entered[k] = (s.entered as Record<string, unknown> | undefined)?.[k] === true
    }
    c.begin = s.begin === true
    const f = s.format as Format21 | undefined
    if (f && (f.style === 'fix' || f.style === 'sci') && Number.isInteger(f.places) && f.places >= 0 && f.places <= 9) c.format = { ...f }
    c.lift = true
    return c
  }
}
