// HP-27-style engine, written from the HP-27 Owner's Handbook. It shares the 25's stack and
// scientific functions, and adds money keys, cash flows, two-variable statistics and the normal curve.

import { fromDms, LARGEST, toDms } from '../classic/numeric'
import { cap } from '../engine21/calculator'
import { Calculator25, type Digit, type Key25 } from '../engine25/calculator'
import { solve, type Money } from '../engine70/calculator'

export type Key27 =
  | Exclude<Key25, 'sst' | 'bst' | 'gto' | 'rs'>
  | 'yhat' | 'xbar' | 'pct' | 'yx'

type Key = Key27 | Key25
type Pending = { op: 'sto' | 'rcl' | 'fix' | 'sci' | 'eng'; arithmetic: 'add' | 'sub' | 'mul' | 'div' | null }

const MONEY: readonly Money[] = ['n', 'i', 'pmt', 'pv', 'fv']
/** The money registers sit, in gold, on the second row of keys. */
const MONEY_KEYS: Partial<Record<Key, Money>> = { swap: 'n', rdn: 'i', sto: 'pmt', rcl: 'pv', yx: 'fv' }
const digitOf = (k: Key): number | null => (k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)

export class Calculator27 extends Calculator25 {
  money = { n: 0, i: 0, pmt: 0, pv: 0, fv: 0 } as Record<Money, number>
  entered = { n: false, i: false, pmt: false, pv: false, fv: false } as Record<Money, boolean>
  private shift: 'f' | 'g' | null = null
  private waiting: Pending | null = null

  constructor() {
    super()
    this.memory = Array<number>(10).fill(0)
  }

  override get armed(): Key25 | null {
    return this.shift ?? (this.waiting?.op === 'sto' || this.waiting?.op === 'rcl' ? this.waiting.op : null)
  }

  override press(key: Key): void {
    if (this.error) {
      this.error = false
      this.shift = this.waiting = null
      if (key === 'clx') return
    }
    if (key === 'f' || key === 'g') {
      this.shift = key
      return
    }
    const shift = this.shift
    this.shift = null
    const waiting = this.waiting
    this.waiting = null
    const digit = digitOf(key)
    if (waiting) {
      if (digit !== null && !shift) return this.complete(waiting, digit)
      if (waiting.op === 'sto' && !shift && (key === 'add' || key === 'sub' || key === 'mul' || key === 'div')) {
        this.waiting = { op: 'sto', arithmetic: key }
        return
      }
      const money = MONEY_KEYS[key]
      if (waiting.op === 'rcl' && shift === 'f' && money) return this.put(this.money[money])
    }
    if (shift === 'f') this.goldKey(key)
    else if (shift === 'g') this.blueKey(key)
    else this.plain(key)
  }

  private complete(waiting: Pending, digit: number): void {
    this.entry = null
    if (waiting.op === 'sto') {
      const a = waiting.arithmetic
      const m = this.memory[digit]!
      if (a === null) this.memory[digit] = this.x
      else {
        if (a === 'div' && this.x === 0) return this.fail()
        const v = a === 'add' ? m + this.x : a === 'sub' ? m - this.x : a === 'mul' ? m * this.x : m / this.x
        if (Math.abs(v) > LARGEST) return this.fail()
        this.memory[digit] = cap(v)
      }
      this.lift = true
    } else if (waiting.op === 'rcl') this.put(this.memory[digit]!)
    else {
      this.format = { style: waiting.op, places: digit }
      this.lift = true
    }
  }

  private plain(key: Key): void {
    if (key === 'sto' || key === 'rcl') {
      this.entry = null
      this.waiting = { op: key, arithmetic: null }
      return
    }
    if (key === 'splus') return this.sum(1)
    if (key !== 'yhat' && key !== 'xbar' && key !== 'pct' && key !== 'yx') return this.execute([key as Key25])
    this.entry = null
    if (key === 'pct') {
      this.lastX = this.x
      this.x = cap((this.y * this.x) / 100)
    } else if (key === 'yx') {
      if ((this.y < 0 && !Number.isInteger(this.x)) || (this.y === 0 && this.x <= 0)) return this.fail()
      this.drop(Math.pow(this.y, this.x))
    } else {
      const s = this.sums()
      if (key === 'xbar') {
        if (s.n === 0) return this.fail()
        this.pair(s.sx / s.n, s.sy / s.n)
      } else {
        const line = this.line()
        if (!line) return this.fail()
        this.unary(line.a + line.b * this.x)
      }
    }
    this.lift = true
  }

  private goldKey(key: Key): void {
    const money = MONEY_KEYS[key]
    if (money) return this.financial(money)
    this.entry = null
    switch (key) {
      case 'yhat': this.waiting = { op: 'fix', arithmetic: null }; return
      case 'xbar': this.waiting = { op: 'sci', arithmetic: null }; return
      case 'pct': this.waiting = { op: 'eng', arithmetic: null }; return
      case 'enter': return
      case 'chs':
        this.memory.fill(0, 4)
        break
      case 'splus': return this.sum(-1)
      case 'd1': this.drop(toDms(fromDms(this.y) + fromDms(this.x))); break
      case 'd3': {
        if (!Number.isInteger(this.x) || this.x < 0 || this.x > 69) return this.fail()
        let v = 1
        for (let i = 2; i <= this.x; i++) v *= i
        this.unary(v)
        break
      }
      case 'add': case 'sub': case 'mul': case 'div': return
      default: return this.execute(['f', key as Key25])
    }
    this.lift = true
  }

  private blueKey(key: Key): void {
    this.entry = null
    const s = this.sums()
    switch (key) {
      case 'yhat': {
        const line = this.line()
        if (!line) return this.fail()
        this.pair(line.a, line.b)
        break
      }
      case 'xbar': case 'rdn': {
        const vx = (s.sxx - (s.sx * s.sx) / s.n) / (s.n - 1)
        const vy = (s.syy - (s.sy * s.sy) / s.n) / (s.n - 1)
        if (s.n < 2 || vx < 0) return this.fail()
        if (key === 'xbar') this.pair(Math.sqrt(vx), Math.sqrt(Math.max(0, vy)))
        else this.pair(vx, Math.max(0, vy))
        break
      }
      case 'swap': {
        const top = s.n * s.sxy - s.sx * s.sy
        const under = (s.n * s.sxx - s.sx * s.sx) * (s.n * s.syy - s.sy * s.sy)
        if (s.n < 2 || under <= 0) return this.fail()
        this.put(cap(top / Math.sqrt(under)))
        break
      }
      case 'pct':
        if (this.y === 0) return this.fail()
        this.lastX = this.x
        this.x = cap(((this.x - this.y) / this.y) * 100)
        break
      case 'sto': {
        this.lastX = this.x
        const z = this.x
        this.push()
        this.y = cap(density(z))
        this.x = cap(upperTail(z))
        break
      }
      case 'rcl': return this.netPresentValue()
      case 'yx': return this.rateOfReturn()
      case 'enter':
        for (const k of MONEY) this.entered[k] = false
        break
      case 'splus':
        if (s.sx === 0) return this.fail()
        this.unary((this.x / s.sx) * 100)
        break
      case 'd1': this.drop(toDms(fromDms(this.y) - fromDms(this.x))); break
      case 'd3':
        if (this.x === 0) return this.fail()
        this.unary(1 / this.x)
        break
      case 'add': case 'sub': case 'mul': case 'div': return
      default: return this.execute(['g', key as Key25])
    }
    this.lift = true
  }

  /** A money key stores until three values are in, then works out one of the others. */
  private financial(key: Money): void {
    this.entry = null
    const count = MONEY.filter((k) => this.entered[k]).length
    if (this.entered[key] || count < 3) {
      this.money[key] = this.x
      this.entered[key] = true
    } else {
      const answer = solve(key, this.entered, this.money)
      if (answer === null || !Number.isFinite(answer)) return this.fail()
      this.money[key] = cap(answer)
      this.put(this.money[key])
    }
    this.lift = true
  }

  /** Each press adds one more year's flow to the present value and shows what is still to recover. */
  private netPresentValue(): void {
    if (!this.entered.i || !this.entered.pv) return this.fail()
    this.memory[8] = this.memory[8]! + 1
    this.memory[9] = cap(this.memory[9]! + this.x / Math.pow(1 + this.money.i / 100, this.memory[8]!))
    this.unary(this.memory[9]! - this.money.pv)
    this.lift = true
  }

  private rateOfReturn(): void {
    const { n, pv } = this.money
    if (!this.entered.n || !this.entered.pv || !Number.isInteger(n) || n < 1 || n > 10) return this.fail()
    const flows = this.memory.slice(0, n)
    const worth = (r: number) => flows.reduce((sum, v, k) => sum + v / Math.pow(1 + r, k + 1), -pv)
    let low = -0.99
    let high = 1
    while (worth(high) > 0 && high < 1e6) high *= 2
    if (flows.every((v) => v === 0) || !(worth(low) > 0) || !(worth(high) <= 0)) return this.fail()
    for (let k = 0; k < 200; k++) {
      const mid = (low + high) / 2
      if (worth(mid) > 0) low = mid
      else high = mid
    }
    this.put(cap(high * 100))
  }

  private sum(sign: 1 | -1): void {
    this.entry = null
    const { x, y } = this
    const add = (i: number, v: number) => (this.memory[i] = cap(this.memory[i]! + sign * v))
    add(4, 1)
    add(5, x)
    add(6, x * x)
    add(7, y)
    add(8, y * y)
    add(9, x * y)
    this.lastX = x
    this.x = this.memory[4]!
    this.lift = false
  }

  private sums() {
    const [n, sx, sxx, sy, syy, sxy] = this.memory.slice(4) as [number, number, number, number, number, number]
    return { n, sx, sxx, sy, syy, sxy }
  }

  private line(): { a: number; b: number } | null {
    const s = this.sums()
    const spread = s.n * s.sxx - s.sx * s.sx
    if (s.n < 2 || spread === 0) return null
    const b = (s.n * s.sxy - s.sx * s.sy) / spread
    return { a: (s.sy - b * s.sx) / s.n, b }
  }

  /** Puts two answers in X and Y. */
  private pair(x: number, y: number): void {
    this.lastX = this.x
    if (this.lift) this.push()
    this.x = cap(x)
    this.y = cap(y)
  }

  override toJSON() {
    const { money, entered } = this
    return { ...super.toJSON(), money, entered }
  }

  static override fromJSON(raw: unknown): Calculator27 {
    const s = (raw ?? {}) as Record<string, unknown>
    const c = new Calculator27()
    const base = Calculator25.fromJSON({ ...s, memory: undefined, program: undefined })
    for (const key of ['x', 'y', 'z', 't', 'lastX', 'angle', 'format'] as const) Object.assign(c, { [key]: base[key] })
    const ok = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= LARGEST
    if (Array.isArray(s.memory) && s.memory.length === 10 && s.memory.every(ok)) c.memory = [...s.memory]
    for (const k of MONEY) {
      const v = (s.money as Record<string, unknown> | undefined)?.[k]
      if (ok(v)) c.money[k] = v
      c.entered[k] = (s.entered as Record<string, unknown> | undefined)?.[k] === true
    }
    c.lift = true
    return c
  }
}

const density = (z: number) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)

/** The area under the standard normal curve to the right of `z`. */
function upperTail(z: number): number {
  if (z < 0) return 1 - upperTail(-z)
  if (z > 4) {
    let tail = z
    for (let k = 60; k > 0; k--) tail = z + k / tail
    return density(z) / tail
  }
  let term = z
  let total = z
  for (let k = 1; k < 80; k++) {
    term *= (z * z) / (2 * k + 1)
    total += term
  }
  return 0.5 - density(z) * total
}

export type { Digit }
