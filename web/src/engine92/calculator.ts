// HP-92-style calculator, from the HP-92 Owner's Handbook: a desktop financial machine with a
// printer. Money is keyed without signs, except cash flows for NPV and IRR.

import { cap } from '../engine21/calculator'
import { LARGEST } from '../classic/numeric'
import { Calculator91, type PrintMode } from '../engine91/calculator'
import { Calculator34, type Key34 } from '../engine34/calculator'
import type { Key25 } from '../engine25/calculator'
import { bondPrice, bondYield, dateFromDays, days, days360, daysInMonth, encodeDate, parseDate, type DateParts } from '../engine12c/calendar'
import { depreciation, irr, npv, solveTvm, type TvmTarget } from '../engine12c/finance'

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
export type Key92 =
  | Digit | 'f' | 'g' | 'n' | 'i' | 'pv' | 'fv' | 'pmt' | 'amort' | 'price' | 'yield' | 'clfin' | 'sl' | 'soyd' | 'db'
  | 'yhat' | 'pctsum' | 'swap' | 'rdn' | 'rup' | 'print' | 'enter' | 'chs' | 'pct' | 'div' | 'sto' | 'mul'
  | 'rcl' | 'sub' | 'clx' | 'add' | 'dot' | 'splus'

const MONEY = ['n', 'i', 'pv', 'pmt', 'fv'] as const
const EXTRAS = ['p1', 'p2', 'life', 'n1', 'n2', 'book', 'sal', 'fact', 'cpn', 'call', 'st', 'mt', 'price', 'yield'] as const
export type Field = TvmTarget | (typeof EXTRAS)[number]
const blank = (): Record<Field, number> => Object.fromEntries([...MONEY, ...EXTRAS].map((f) => [f, 0])) as Record<Field, number>

/** Keys that only put a number into a named register. */
const STORES: Partial<Record<string, [Field, string]>> = {
  'f:amort': ['p1', 'P1'], 'g:amort': ['p2', 'P2'], 'f:sl': ['life', 'LIFE'], 'g:sl': ['n1', 'N1'], 'f:soyd': ['book', 'BOOK'],
  'g:soyd': ['n2', 'N2'], 'f:db': ['sal', 'SAL'], 'g:db': ['fact', 'FACT'], 'g:price': ['mt', 'MT'], 'f:price': ['st', 'ST'],
  'f:yield': ['call', 'CALL'], 'g:yield': ['cpn', 'CPN'],
}

/** Functions shared with the 34C: its keys, and the tape's name. */
const SHARED: Record<string, [Key34[], string]> = {
  'f:pmt': [['h', 'd2'], '1/X'], 'f:chs': [['eex'], 'EEX'], 'f:pct': [['h', 'd7'], 'Δ%'], 'f:div': [['h', 'd3'], 'Yˣ'],
  'f:mul': [['f', 'd3'], '√X'], 'f:sub': [['g', 'd1'], 'eˣ'], 'f:add': [['f', 'd1'], 'LN'], 'f:yhat': [['h', 'd6'], 'L.R.'],
  'g:yhat': [['h', 'd5'], 'r'], 'f:pctsum': [['h', 'd8'], 'x̄'], 'g:pctsum': [['h', 'd9'], 's'], 'f:splus': [['g', 'rs'], 'Σ−'],
  ':splus': [['f', 'rs'], 'Σ+'], ':yhat': [['h', 'd4'], 'ŷ'], ':pct': [['h', 'sub'], '%'], ':swap': [['swap'], 'X⇄Y'],
  ':rdn': [['g', 'gto'], 'R↓'], ':rup': [['f', 'gto'], 'R↑'], ':enter': [['enter'], 'ENT↑'], ':chs': [['chs'], 'CHS'],
  ':div': [['div'], '÷'], ':mul': [['mul'], '×'], ':sub': [['sub'], '−'], ':add': [['add'], '+'], ':clx': [['clx'], 'CLX'],
}

const addMonths = (d: DateParts, months: number, endOfMonth: boolean): DateParts => {
  const at = d.year * 12 + d.month - 1 + months
  const year = Math.floor(at / 12)
  const month = at - year * 12 + 1
  const last = daysInMonth(year, month)
  return { year, month, day: endOfMonth ? last : Math.min(d.day, last) }
}

/** A semiannual bond on a 30/360 basis, per 100 of face. */
export function price360(settle: DateParts, maturity: DateParts, yld: number, coupon: number, redeem = 100): { price: number; accrued: number } | null {
  if (days(settle) >= days(maturity)) return null
  const end = maturity.day === daysInMonth(maturity.year, maturity.month)
  let k = 1
  while (days(addMonths(maturity, -6 * k, end)) > days(settle)) k++
  const a = days360(addMonths(maturity, -6 * k, end), settle)
  const left = (180 - a) / 180
  const half = coupon / 2
  const per = 1 + yld / 200
  const accrued = (half * a) / 180
  if (k === 1) return { price: (redeem + half) / (1 + (left * yld) / 200) - accrued, accrued }
  let total = redeem / Math.pow(per, k - 1 + left)
  for (let j = 0; j < k; j++) total += half / Math.pow(per, j + left)
  return { price: total - accrued, accrued }
}

export class Calculator92 extends Calculator91 {
  money = blank()
  /** The payment-mode and day-basis switches. */
  atStart = false
  actual = false
  private prefix: 'f' | 'g' | null = null
  private waiting: { op: 'sto' | 'rcl'; arith?: 'add' | 'sub' | 'mul' | 'div'; bank: number } | null = null
  /** True just after a money key, so the next one works its value out. */
  private stored = false
  private dated = false

  constructor() {
    super()
    this.statBase = 20
    this.memory = Array<number>(30).fill(0)
  }

  override get registerCount(): number {
    return 30
  }

  override get armed(): Key25 | null {
    return (this.prefix ?? this.waiting?.op ?? null) as Key25 | null
  }

  private send(keys: Key34[]): void {
    for (const k of keys) Calculator34.prototype.press.call(this, k)
  }

  override press(k: Key92 | Parameters<Calculator91['press']>[0]): void {
    const key = k as Key92
    if (this.error) {
      this.prefix = this.waiting = null
      return this.send(['clx'])
    }
    if (key === 'f' || key === 'g') {
      this.prefix = this.prefix === key ? null : key
      return
    }
    if (this.waiting) return this.register(key)
    const shift = this.prefix ?? ''
    this.prefix = null
    const stored = this.stored
    this.stored = false
    this.dated = false
    const at = `${shift}:${key}`

    if (/^d\d$/.test(key)) {
      if (shift === 'g') {
        this.entry = null
        this.format = { style: 'fix', places: Number(key[1]) }
        return
      }
      if (shift === 'f' && key === 'd0') return this.dateAdd()
      return this.send([key as Key34])
    }
    if (at === ':dot') return this.send(['dot'])
    if (at === 'f:dot') return this.dateSpan()
    if ((MONEY as readonly string[]).includes(key) && !shift) return this.work(key as TvmTarget, stored)
    if (at === 'f:n' || at === 'f:i') {
      const v = key === 'n' ? this.x * 12 : this.x / 12
      this.put34(v)
      return this.keep(key as Field, v, key === 'n' ? '12×' : '12÷')
    }
    if (at === ':price' || at === ':yield') return this.bond(key as 'price' | 'yield', stored)
    const store = STORES[at]
    if (store) return this.keep(store[0], this.x, store[1])
    const shared = SHARED[at]
    if (shared) {
      const given = this.x
      this.send(shared[0])
      return this.note(shared[1], given, key)
    }
    switch (at) {
      case ':sto': case ':rcl':
        this.entry = null
        this.waiting = { op: key as 'sto' | 'rcl', bank: 0 }
        return
      case ':print': return this.jot(this.x, '***')
      case ':clfin': this.money = blank(); this.paperLine('CL FIN'); return
      case ':amort': return this.schedule()
      case ':sl': return this.depreciate(0)
      case ':soyd': return this.depreciate(1)
      case ':db': return this.depreciate(2)
      case ':pctsum': {
        this.entry = null
        const total = this.memory[21]!
        if (total === 0) return this.fail()
        this.lastX = this.x
        this.x = cap((this.x / total) * 100)
        this.lift = true
        return
      }
      case 'f:fv': return this.rate()
      case 'f:pv': return this.present()
      case 'g:pmt': this.entry = null; this.x = Number(this.x.toFixed(this.format.places)); this.lift = true; return
      case 'f:enter': return this.send(['h', 'd0'])
      case 'f:sto': this.entry = null; this.memory.fill(0, 0, 20); return
      case 'f:rcl': this.entry = null; this.memory.fill(0, 20); return
      case 'f:clx':
        this.entry = null
        this.x = this.y = this.z = this.t = 0
        this.memory.fill(0)
        this.money = blank()
        this.lift = false
        return
      case 'f:swap': return (['t', 'z', 'y', 'x'] as const).forEach((n) => this.jot(this[n], n.toUpperCase()))
      case 'f:rdn': return this.memory.slice(0, 20).forEach((v, i) => this.jot(v, i < 10 ? `R${i}` : `R.${i - 10}`))
      case 'f:rup': return this.memory.slice(20).forEach((v, i) => this.jot(v, `RΣ${i}`))
      case 'f:print': return MONEY.forEach((n) => this.jot(this.money[n], n.toUpperCase()))
    }
  }

  private paperLine(text: string): void {
    this.paper = [...this.paper, text].slice(-300)
  }

  private note(name: string, given: number, key: string): void {
    if (this.printMode === 'man') return
    this.jot(key === 'enter' || key === 'chs' ? this.x : given, name)
    if (this.printMode === 'all' && !['enter', 'chs', 'clx'].includes(key)) this.jot(this.x, '***')
  }

  /** A new result in X. */
  private put34(v: number): void {
    this.entry = null
    if (!(Math.abs(v) <= LARGEST)) return this.fail()
    this.x = cap(v)
    this.lift = true
  }

  private keep(field: Field, v: number, name: string): void {
    this.entry = null
    this.money[field] = v
    this.lift = true
    this.stored = true
    if (this.printMode !== 'man') this.jot(v, name)
  }

  private register(key: Key92): void {
    const w = this.waiting!
    const digit = /^d\d$/.test(key) ? Number(key[1]) : null
    if (w.op === 'sto' && !w.arith && !w.bank && (key === 'add' || key === 'sub' || key === 'mul' || key === 'div')) return void (w.arith = key)
    if (key === 'dot' && !w.bank) return void (w.bank = 10)
    if (key === 'splus' && !w.bank) return void (w.bank = 20)
    this.waiting = null
    if (digit === null) return
    const at = w.bank + digit
    if (w.op === 'rcl') {
      if (this.lift) [this.t, this.z, this.y] = [this.z, this.y, this.x]
      this.x = this.memory[at]!
    } else {
      const m = this.memory[at]!
      const v = w.arith === 'add' ? m + this.x : w.arith === 'sub' ? m - this.x : w.arith === 'mul' ? m * this.x : w.arith === 'div' ? m / this.x : this.x
      if (!(Math.abs(v) <= LARGEST)) return this.fail()
      this.memory[at] = cap(v)
    }
    this.lift = true
  }

  // Compound interest.

  private work(target: TvmTarget, stored: boolean): void {
    if (this.entry || !stored) return this.keep(target, this.x, target.toUpperCase())
    const m = this.money
    // With a present value the other two flow the other way; without one a future value is received.
    const against = target === 'pv' || m.pv !== 0
    const result = solveTvm(target, m.n, m.i, m.pv, -m.pmt, against ? -m.fv : m.fv, this.atStart)
    if (result === null) return this.fail()
    const v = target === 'i' || target === 'n' ? result : Math.abs(result)
    this.put34(v)
    m[target] = this.x
    this.stored = true
    this.jot(this.x, target.toUpperCase())
  }

  private schedule(): void {
    const { p1, p2, pv, pmt, i } = this.money
    if (!(Number.isInteger(p1) && Number.isInteger(p2) && p1 >= 1 && p2 >= p1 && p2 <= 1200 && pv > 0 && pmt > 0)) return this.fail()
    const round = (v: number) => Number(v.toFixed(this.format.places))
    let balance = pv
    let interest = 0
    let principal = 0
    for (let j = 1; j <= p2; j++) {
      // A payment at the start of the first period carries no interest.
      const int = this.atStart && j === 1 ? 0 : round((balance * i) / 100)
      const prn = round(pmt - int)
      balance = round(balance - prn)
      if (j < p1) continue
      interest += int
      principal += prn
      this.jot(j, 'P')
      this.jot(int, 'INT')
      this.jot(prn, 'PRN')
      this.jot(balance, 'BAL')
    }
    this.jot(principal, 'ΣPRN')
    this.jot(interest, 'ΣINT')
    this.entry = null
    this.z = round(principal)
    this.y = round(interest)
    this.x = balance
    this.lift = true
  }

  private depreciate(method: number): void {
    const { life, n1, n2, book, sal, fact } = this.money
    if (!(n1 >= 1 && n2 >= n1 && n2 <= 200 && life > 0 && book >= sal && (method < 2 || fact > 0))) return this.fail()
    let total = 0
    let left = 0
    for (let year = Math.trunc(n1); year <= n2 && year <= Math.ceil(life); year++) {
      const d = depreciation(method, book, sal, life, year, fact)
      if (!d) return this.fail()
      total += d.amount
      left = d.remaining
      this.jot(year, 'N')
      this.jot(d.amount, 'DEP')
      this.jot(left, 'RDV')
    }
    this.jot(total, 'ΣDEP')
    this.entry = null
    this.y = cap(total)
    this.x = cap(left)
    this.lift = true
  }

  // Cash flows: PV is the first, then n of them from R0 upward.

  private flows(): { amount: number; count: number }[] | null {
    const n = this.money.n
    if (!Number.isInteger(n) || n < 1 || n > 30) return null
    return this.memory.slice(0, n).map((amount) => ({ amount, count: 1 }))
  }

  private present(): void {
    const flows = this.flows()
    if (!flows) return this.fail()
    this.put34(npv(this.money.pv, flows, this.money.i))
    this.jot(this.x, 'NPV')
  }

  private rate(): void {
    const flows = this.flows()
    const v = flows && irr(this.money.pv, flows)
    if (v === null) return this.fail()
    this.put34(v)
    this.money.i = this.x
    this.jot(this.x, 'IRR')
  }

  // Bonds.

  private quote(yld: number): { price: number; accrued: number } | null {
    const settle = parseDate(this.money.st, false)
    const maturity = parseDate(this.money.mt, false)
    if (!settle || !maturity) return null
    const { cpn, call } = this.money
    if (!call || call === 100) return this.actual ? bondPrice(settle, maturity, yld, cpn) : price360(settle, maturity, yld, cpn)
    return price360(settle, maturity, yld, cpn, call)
  }

  private bond(target: 'price' | 'yield', stored: boolean): void {
    if (this.entry || !stored) {
      this.keep(target, this.x, target === 'price' ? 'PRC' : 'YLD')
      this.stored = true
      return
    }
    const m = this.money
    if (target === 'price') {
      const q = this.quote(m.yield)
      if (!q) return this.fail()
      m.price = cap(q.price)
      this.entry = null
      this.y = cap(q.accrued)
      this.x = m.price
      this.jot(this.y, 'AI')
      this.jot(this.x, 'PRC')
    } else {
      const settle = parseDate(m.st, false)
      const maturity = parseDate(m.mt, false)
      let found: number | null = null
      if (settle && maturity && this.actual && (!m.call || m.call === 100)) found = bondYield(settle, maturity, m.price, m.cpn)
      else {
        // Price falls as yield rises, so halve the range until it closes.
        let low = 0
        let high = 100
        for (let i = 0; i < 100; i++) {
          const mid = (low + high) / 2
          const q = this.quote(mid)
          if (!q) return this.fail()
          if (q.price > m.price) low = mid
          else high = mid
        }
        if (low > 0 && high < 100) found = low
      }
      if (found === null) return this.fail()
      m.yield = cap(found)
      this.put34(m.yield)
      this.jot(this.x, 'YLD')
    }
    this.lift = true
    this.stored = true
  }

  // Calendar, with dates as mm.ddyyyy.

  private dateAdd(): void {
    const from = parseDate(this.y, false)
    if (!from || !Number.isInteger(this.x)) return this.fail()
    const to = dateFromDays(days(from) + this.x)
    this.entry = null
    this.lastX = this.x
    this.x = encodeDate(to, false)
    this.y = this.z
    this.z = this.t
    this.lift = true
    this.dated = true
  }

  private dateSpan(): void {
    const from = parseDate(this.y, false)
    const to = parseDate(this.x, false)
    if (!from || !to) return this.fail()
    this.entry = null
    this.lastX = this.x
    this.x = this.actual ? days(to) - days(from) : days360(from, to)
    this.y = this.z
    this.z = this.t
    this.lift = true
  }

  override get display() {
    if (!this.dated || this.error) return super.display
    const format = this.format
    this.format = { style: 'fix', places: 6 }
    const shown = super.display
    this.format = format
    return shown
  }

  static override fromJSON(raw: unknown): Calculator92 {
    const c = new Calculator92()
    const s = (raw ?? {}) as Record<string, unknown>
    const ok = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= LARGEST
    for (const key of ['x', 'y', 'z', 't', 'lastX'] as const) if (ok(s[key])) c[key] = s[key]
    if (Array.isArray(s.memory) && s.memory.length === 30 && s.memory.every(ok)) c.memory = [...s.memory]
    const money = (s.money ?? {}) as Record<string, unknown>
    for (const f of [...MONEY, ...EXTRAS]) if (ok(money[f])) c.money[f] = money[f]
    const format = s.format as { style?: unknown; places?: unknown } | undefined
    if (format?.style === 'fix' && ok(format.places) && format.places >= 0 && format.places <= 9) c.format = { style: 'fix', places: Math.trunc(format.places) }
    c.atStart = s.atStart === true
    c.actual = s.actual === true
    c.printMode = (s.printMode === 'norm' || s.printMode === 'all' ? s.printMode : 'man') as PrintMode
    c.paper = Array.isArray(s.paper) ? s.paper.filter((l): l is string => typeof l === 'string').slice(-300) : []
    c.lift = true
    return c
  }

  override toJSON() {
    const { money, atStart, actual } = this
    return { ...super.toJSON(), money, atStart, actual }
  }
}
