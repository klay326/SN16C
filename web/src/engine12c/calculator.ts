// HP-12C-style engine: four-level RPN stack with LSTx, twenty storage registers, financial
// registers, statistics, cash flows, dates, bonds, FIX display and 99-line programming.
// Port of SN16C/HP12C/Engine12C.swift; behaviour is mirrored line by line.
import type { LcdCell } from '../shared/lcd'
import { bondPrice, bondYield, dateFromDays, days, days360, encodeDate, parseDate, weekday } from './calendar'
import { depreciation, irr, npv, solveTvm, type CashFlow, type TvmTarget } from './finance'
import { digitOf, KEYS_12C, type Key12 } from './layout'
import { entryDigitCount, entryValue, fixedDigits, newEntry, overflows, round10, roundToDecimals, toExp, type Entry } from './number'

export type Prefix = 'none' | 'f' | 'g'

export interface Step12 {
  prefix: Prefix
  key: Key12
}

/** STO or RCL waiting for its register number, with an optional arithmetic modifier. */
export interface Memory {
  store: boolean
  op: string | null
  dot: boolean
}

export interface Lcd12 {
  cells: LcdCell[]
  f: boolean
  g: boolean
  carry: boolean
  outOfRange: boolean
  prgm: boolean
}

export const CELL_COUNT = 11

export function blankLcd(): Lcd12 {
  return {
    cells: Array.from({ length: CELL_COUNT }, () => ({ char: ' ', dot: false, comma: false })),
    f: false,
    g: false,
    carry: false,
    outOfRange: false,
    prgm: false,
  }
}

const ZERO20 = (): number[] => new Array<number>(20).fill(0)

export class Calculator12C {
  // Stack and registers
  x = 0
  y = 0
  z = 0
  t = 0
  lastX = 0
  registers: number[] = ZERO20()

  // Financial registers
  n = 0
  i = 0
  pv = 0
  pmt = 0
  fv = 0
  begin = false
  cashFlow0 = 0
  flows: CashFlow[] = []
  /** Payments already amortized in the current schedule (needed for BEGIN mode). */
  amortized = 0
  /** A value was just stored in a financial register, so the next financial key computes. */
  finStored = false
  /** The "C" indicator: compound rather than simple interest for an odd period. */
  compoundOdd = false

  // Keyboard state
  fix = 2
  prefix: Prefix = 'none'
  memory: Memory | null = null
  entry: Entry | null = null
  liftEnabled = true
  error: number | null = null
  isOn = true
  /** True in D.MY mode (dates keyed day first). */
  dayFirst = false
  /** Weekday (1 = Monday) shown beside a date result, until the next key. */
  dateWeekday: number | null = null

  // Programming: one line per keystroke (a shift and its key share a line).
  program: Step12[] = []
  /** The current line: lines at or before it have run; the next to run is line `pc + 1`. */
  pc = 0
  programMode = false
  running = false
  /** Set by a running PSE; the page shows X for a moment, then resumes. */
  pausing = false
  /** Digits of a GTO line number being keyed in run mode. */
  gotoDigits: string | null = null

  /** X as the display shows it, including a number still being keyed in. */
  get liveX(): number {
    return this.entry ? entryValue(this.entry) : this.x
  }

  // ---- Persistence

  toJSON(): Record<string, unknown> {
    return {
      x: this.x, y: this.y, z: this.z, t: this.t, lastX: this.lastX, registers: this.registers,
      n: this.n, i: this.i, pv: this.pv, pmt: this.pmt, fv: this.fv, begin: this.begin,
      cashFlow0: this.cashFlow0, flows: this.flows, amortized: this.amortized,
      finStored: this.finStored, compoundOdd: this.compoundOdd,
      fix: this.fix, prefix: this.prefix, memory: this.memory, entry: this.entry,
      liftEnabled: this.liftEnabled, error: this.error, isOn: this.isOn, dayFirst: this.dayFirst,
      dateWeekday: this.dateWeekday, program: this.program, pc: this.pc, programMode: this.programMode,
      running: this.running, pausing: this.pausing, gotoDigits: this.gotoDigits,
    }
  }

  static fromJSON(raw: Record<string, unknown>): Calculator12C {
    const c = new Calculator12C()
    const num = (k: string): number => (typeof raw[k] === 'number' && Number.isFinite(raw[k]) ? (raw[k] as number) : 0)
    c.x = num('x'); c.y = num('y'); c.z = num('z'); c.t = num('t'); c.lastX = num('lastX')
    if (Array.isArray(raw.registers) && raw.registers.length === 20) c.registers = raw.registers.map((v) => (typeof v === 'number' ? v : 0))
    c.n = num('n'); c.i = num('i'); c.pv = num('pv'); c.pmt = num('pmt'); c.fv = num('fv')
    c.begin = raw.begin === true
    c.cashFlow0 = num('cashFlow0')
    if (Array.isArray(raw.flows)) c.flows = (raw.flows as CashFlow[]).map((f) => ({ amount: Number(f.amount) || 0, count: Math.max(1, Number(f.count) || 1) }))
    c.amortized = num('amortized')
    c.finStored = raw.finStored === true
    c.compoundOdd = raw.compoundOdd === true
    c.fix = Math.min(9, Math.max(0, num('fix')))
    c.liftEnabled = raw.liftEnabled !== false
    c.isOn = raw.isOn !== false
    c.dayFirst = raw.dayFirst === true
    if (Array.isArray(raw.program)) {
      c.program = (raw.program as Step12[])
        .filter((s) => s && typeof s.key === 'string' && KEYS_12C.some((k) => k.key === s.key))
        .map((s): Step12 => ({ prefix: s.prefix === 'f' || s.prefix === 'g' ? s.prefix : 'none', key: s.key }))
        .slice(0, 99)
    }
    c.pc = Math.min(Math.max(0, num('pc')), c.program.length)
    c.programMode = raw.programMode === true
    c.error = typeof raw.error === 'number' ? raw.error : null
    c.dateWeekday = typeof raw.dateWeekday === 'number' ? raw.dateWeekday : null
    // Like the real machine it wakes up with no key half-pressed and nothing running.
    return c
  }

  // ---- Keys

  /** Presses a key. Returns false if nothing happened (a key the machine lacks or can't use here). */
  press(key: Key12): boolean {
    // Any key stops a running program and does nothing else.
    if (this.running) {
      this.running = false
      this.pausing = false
      return true
    }
    return this.dispatch(key)
  }

  private dispatch(key: Key12): boolean {
    if (key === 'on') {
      this.isOn = !this.isOn
      this.prefix = 'none'
      this.memory = null
      return true
    }
    if (!this.isOn) return true
    this.dateWeekday = null
    if (this.error !== null) {
      // Any key clears the error display and is otherwise ignored.
      this.error = null
      this.prefix = 'none'
      this.memory = null
      return true
    }
    if (this.gotoDigits !== null) return this.pressGoto(key)
    if (this.memory === null) {
      const handled = this.programKey(key)
      if (handled !== null) return handled
    }
    if (this.memory !== null) return this.pressMemory(this.memory, key)
    if (key === 'shiftF') {
      this.prefix = 'f'
      return true
    }
    if (key === 'shiftG') {
      this.prefix = 'g'
      return true
    }
    const p = this.prefix
    this.prefix = 'none'
    const stored = this.finStored
    this.finStored = false
    switch (p) {
      case 'none': return this.unshifted(key, stored)
      case 'f': return this.shiftedF(key)
      case 'g': return this.shiftedG(key)
    }
  }

  private fail(code: number): void {
    this.error = code
    this.entry = null
    this.finStored = false
  }

  // ---- Stack helpers

  private endEntry(): void {
    if (!this.entry) return
    this.x = entryValue(this.entry)
    this.entry = null
  }

  /** Lifts the stack if lift is enabled, ready for a new value in X. */
  private pushForNewValue(): void {
    if (this.liftEnabled) {
      this.t = this.z
      this.z = this.y
      this.y = this.x
    }
  }

  private setX(value: number): boolean {
    if (overflows(value)) {
      this.fail(0)
      return false
    }
    this.x = round10(value)
    this.liftEnabled = true
    return true
  }

  private unary(f: (v: number) => number | null): boolean {
    this.endEntry()
    const r = f(this.x)
    if (r === null) {
      this.fail(0)
      return false
    }
    const old = this.x
    if (!this.setX(r)) return false
    this.lastX = old
    return true
  }

  protected binary(f: (a: number, b: number) => number | null): boolean {
    this.endEntry()
    const r = f(this.y, this.x)
    if (r === null || overflows(r)) {
      this.fail(0)
      return false
    }
    this.lastX = this.x
    this.x = round10(r)
    this.y = this.z
    this.z = this.t
    this.liftEnabled = true
    return true
  }

  // ---- Unshifted

  private unshifted(key: Key12, stored: boolean): boolean {
    const d = digitOf(key)
    if (d !== null) {
      this.keyDigit(d)
      return true
    }
    switch (key) {
      case 'dot': this.keyPoint(); break
      case 'eex': this.keyEEX(); break
      case 'chs':
        if (this.entry) {
          if (this.entry.exponent !== null) this.entry.exponentNegative = !this.entry.exponentNegative
          else this.entry.negative = !this.entry.negative
        } else {
          this.x = -this.x
        }
        break
      case 'enter':
        this.endEntry()
        this.t = this.z
        this.z = this.y
        this.y = this.x
        this.liftEnabled = false
        break
      case 'clx':
        this.x = 0
        this.entry = null
        this.liftEnabled = false
        break
      case 'swap': {
        this.endEntry()
        const s = this.x
        this.x = this.y
        this.y = s
        this.liftEnabled = true
        break
      }
      case 'rollDown': {
        this.endEntry()
        const bottom = this.x
        this.x = this.y
        this.y = this.z
        this.z = this.t
        this.t = bottom
        this.liftEnabled = true
        break
      }
      case 'add': return this.binary((a, b) => a + b)
      case 'subtract': return this.binary((a, b) => a - b)
      case 'multiply': return this.binary((a, b) => a * b)
      case 'divide': return this.binary((a, b) => (b === 0 ? null : a / b))
      case 'yx': return this.binary(Calculator12C.power)
      case 'recip': return this.unary((v) => (v === 0 ? null : 1 / v))
      case 'pct': {
        this.endEntry()
        const old = this.x
        if (!this.setX((this.y * this.x) / 100)) return false
        this.lastX = old
        break
      }
      case 'pctT': {
        this.endEntry()
        if (this.y === 0) {
          this.fail(0)
          return false
        }
        const old = this.x
        if (!this.setX((this.x / this.y) * 100)) return false
        this.lastX = old
        break
      }
      case 'deltaPct': {
        this.endEntry()
        if (this.y === 0) {
          this.fail(0)
          return false
        }
        const old = this.x
        if (!this.setX(((this.x - this.y) / this.y) * 100)) return false
        this.lastX = old
        break
      }
      case 'sto':
        this.endEntry()
        this.memory = { store: true, op: null, dot: false }
        break
      case 'rcl':
        this.endEntry()
        this.memory = { store: false, op: null, dot: false }
        break
      case 'n': case 'i': case 'pv': case 'pmt': case 'fv':
        return this.financial(key, stored)
      case 'sigma':
        return this.sigmaPlus(1)
      default:
        return false // R/S and SST are handled by programKey
    }
    return true
  }

  private static power(base: number, exponent: number): number | null {
    if (base === 0) return exponent > 0 ? 0 : null
    if (base < 0 && exponent !== Math.round(exponent)) return null
    const r = Math.pow(base, exponent)
    return Number.isFinite(r) ? r : null
  }

  // ---- Number entry

  private beginEntry(e: Entry): void {
    this.pushForNewValue()
    this.liftEnabled = true
    this.entry = e
  }

  private keyDigit(d: number): void {
    const c = String(d)
    const e = this.entry
    if (e) {
      if (e.exponent !== null) {
        e.exponent = (e.exponent + c).slice(-2)
      } else if (entryDigitCount(e) < 10) {
        e.mantissa = e.mantissa === '0' ? c : e.mantissa + c
      }
    } else {
      this.beginEntry(newEntry(c))
    }
  }

  private keyPoint(): void {
    const e = this.entry
    if (e) {
      if (e.exponent === null && !e.mantissa.includes('.')) e.mantissa += '.'
    } else {
      this.beginEntry(newEntry('0.'))
    }
  }

  private keyEEX(): void {
    const e = this.entry
    if (e) {
      if (e.exponent === null) e.exponent = ''
    } else {
      this.beginEntry(newEntry('1', ''))
    }
  }

  // ---- Storage

  private pressMemory(m: Memory, key: Key12): boolean {
    const d = digitOf(key)
    if (d !== null) {
      this.memory = null
      const index = d + (m.dot ? 10 : 0)
      return m.store ? this.storeAt(index, m.op) : this.recallAt(index)
    }
    switch (key) {
      case 'dot':
        if (m.dot) break
        m.dot = true
        this.memory = m
        return true
      // Swift's `where` clause binds to the last pattern only (FV); the others always recall.
      case 'n': case 'i': case 'pv': case 'pmt':
        return this.recallFinancial(key)
      case 'fv':
        if (!m.store && m.op === null && !m.dot) return this.recallFinancial(key)
        break
      case 'add': case 'subtract': case 'multiply': case 'divide': {
        if (!(m.store && m.op === null && !m.dot)) {
          this.memory = null
          return false
        }
        m.op = { add: '+', subtract: '-', multiply: '*', divide: '/' }[key]
        this.memory = m
        return true
      }
      case 'eex':
        if (!(m.store && m.op === null && !m.dot)) break
        this.memory = null
        this.compoundOdd = !this.compoundOdd
        return true
      default:
        break
    }
    this.memory = null
    return false
  }

  private recallFinancial(key: 'n' | 'i' | 'pv' | 'pmt' | 'fv'): boolean {
    this.memory = null
    this.pushForNewValue()
    this.x = { n: this.n, i: this.i, pv: this.pv, pmt: this.pmt, fv: this.fv }[key]
    this.liftEnabled = true
    return true
  }

  private storeAt(index: number, op: string | null): boolean {
    if (op === null) {
      this.registers[index] = this.x
      return true
    }
    const r = this.registers[index]!
    let value: number
    switch (op) {
      case '+': value = r + this.x; break
      case '-': value = r - this.x; break
      case '*': value = r * this.x; break
      default:
        if (this.x === 0) {
          this.fail(0)
          return false
        }
        value = r / this.x
    }
    if (overflows(value)) {
      this.fail(0)
      return false
    }
    this.registers[index] = round10(value)
    return true
  }

  private recallAt(index: number): boolean {
    this.pushForNewValue()
    this.x = this.registers[index]!
    this.liftEnabled = true
    return true
  }

  // ---- Financial

  private setRegister(key: Key12, value: number): void {
    switch (key) {
      case 'n': this.n = value; break
      case 'i': this.i = value; break
      case 'pv': this.pv = value; break
      case 'pmt': this.pmt = value; break
      default: this.fv = value
    }
  }

  /** A financial key computes its register if a value was just stored, and otherwise stores X. */
  protected periods(n: number): number {
    return n - Math.floor(n) < 0.005 ? Math.floor(n) : Math.ceil(n)
  }

  private financial(key: Key12, stored: boolean): boolean {
    if (this.entry || !stored) {
      this.endEntry()
      this.setRegister(key, this.x)
      this.liftEnabled = true
      this.amortized = 0
      this.finStored = true
      return true
    }
    const target = key as TvmTarget
    let result = solveTvm(target, this.n, this.i, this.pv, this.pmt, this.fv, this.begin, this.compoundOdd)
    if (result === null) {
      this.fail(5)
      return false
    }
    result = round10(result)
    // Periods are rounded up to a whole number, or down if the fraction is under 0.005.
    if (target === 'n') result = this.periods(result)
    if (!this.setX(result)) return false
    this.setRegister(key, this.x)
    this.finStored = true
    return true
  }

  // ---- Statistics (registers R1–R6)

  private sigmaPlus(sign: number): boolean {
    this.endEntry()
    const add = [1, this.x, this.x * this.x, this.y, this.y * this.y, this.x * this.y]
    for (let k = 0; k < 6; k++) this.registers[k + 1] = round10(this.registers[k + 1]! + sign * add[k]!)
    this.lastX = this.x
    this.x = this.registers[1]!
    this.liftEnabled = false
    return true
  }

  private get statN(): number {
    return this.registers[1]!
  }

  /** Puts a pair of results in X and Y, lifting the stack twice. */
  private setPair(newX: number, newY: number): void {
    this.lastX = this.x
    this.t = this.y
    this.z = this.x
    this.y = round10(newY)
    this.x = round10(newX)
    this.liftEnabled = true
  }

  private mean(): boolean {
    if (!(this.statN > 0)) {
      this.fail(2)
      return false
    }
    this.setPair(this.registers[2]! / this.statN, this.registers[4]! / this.statN)
    return true
  }

  private standardDeviation(): boolean {
    const c = this.statN
    if (!(c >= 2)) {
      this.fail(2)
      return false
    }
    const r = this.registers
    const sx = Math.sqrt((c * r[3]! - r[2]! * r[2]!) / (c * (c - 1)))
    const sy = Math.sqrt((c * r[5]! - r[4]! * r[4]!) / (c * (c - 1)))
    if (!Number.isFinite(sx) || !Number.isFinite(sy)) {
      this.fail(2)
      return false
    }
    this.setPair(sx, sy)
    return true
  }

  private linearEstimate(ofX = false): boolean {
    this.endEntry()
    const c = this.statN
    const r = this.registers
    const sxx = c * r[3]! - r[2]! * r[2]!
    const syy = c * r[5]! - r[4]! * r[4]!
    const sxy = c * r[6]! - r[2]! * r[4]!
    if (!(c >= 2 && sxx !== 0) || (ofX && sxy === 0)) {
      this.fail(2)
      return false
    }
    const slope = sxy / sxx
    const intercept = (r[4]! - slope * r[2]!) / c
    const rr = syy === 0 ? 0 : sxy / Math.sqrt(sxx * syy)
    this.setPair(ofX ? (this.x - intercept) / slope : intercept + slope * this.x, rr)
    return true
  }

  private weightedMean(): boolean {
    if (this.registers[2] === 0) {
      this.fail(2)
      return false
    }
    const old = this.x
    if (!this.setX(this.registers[6]! / this.registers[2]!)) return false
    this.lastX = old
    return true
  }

  // ---- Shifted keys

  private shiftedF(key: Key12): boolean {
    this.endEntry()
    const d = digitOf(key)
    if (d !== null) {
      this.fix = d
      return true
    }
    switch (key) {
      case 'n': return this.amortize()
      case 'pv':
        if (!this.setX(npv(this.cashFlow0, this.flows, this.i))) return false
        this.pv = this.x
        break
      case 'pmt':
        if (!this.setX(roundToDecimals(this.x, this.fix))) return false
        break
      case 'fv': {
        const r = irr(this.cashFlow0, this.flows)
        if (r === null) {
          this.fail(7)
          return false
        }
        if (!this.setX(r)) return false
        this.i = this.x
        break
      }
      case 'i': return this.simpleInterest()
      case 'yx': return this.bond(true)
      case 'recip': return this.bond(false)
      case 'pctT': return this.depreciate(0)
      case 'deltaPct': return this.depreciate(1)
      case 'pct': return this.depreciate(2)
      case 'sst': // CLEAR Σ
        for (let k = 1; k <= 6; k++) this.registers[k] = 0
        this.x = 0; this.y = 0; this.z = 0; this.t = 0
        this.liftEnabled = false
        break
      case 'rollDown': // CLEAR PRGM in run mode: back to line 00, keeping the program
        this.pc = 0
        break
      case 'swap': // CLEAR FIN
        this.n = 0; this.i = 0; this.pv = 0; this.pmt = 0; this.fv = 0
        this.amortized = 0
        break
      case 'clx': // CLEAR REG
        this.registers = ZERO20()
        this.n = 0; this.i = 0; this.pv = 0; this.pmt = 0; this.fv = 0
        this.cashFlow0 = 0
        this.flows = []
        this.amortized = 0
        this.x = 0; this.y = 0; this.z = 0; this.t = 0; this.lastX = 0
        this.liftEnabled = false
        break
      case 'enter': // PREFIX
        break
      default:
        return false
    }
    return true
  }

  private shiftedG(key: Key12): boolean {
    this.endEntry()
    switch (key) {
      case 'n': // 12×
        this.n = round10(this.x * 12)
        if (!this.setX(this.n)) return false
        this.finStored = true
        break
      case 'i': // 12÷
        this.i = round10(this.x / 12)
        if (!this.setX(this.i)) return false
        this.finStored = true
        break
      case 'pv': // CF0
        this.cashFlow0 = this.x
        this.flows = []
        this.n = 0
        this.liftEnabled = true
        break
      case 'pmt': // CFj
        this.flows.push({ amount: this.x, count: 1 })
        this.n = this.flows.length
        this.liftEnabled = true
        break
      case 'fv': // Nj
        if (!(this.flows.length > 0 && this.x >= 1 && this.x === Math.round(this.x) && this.x < 1000)) {
          this.fail(7)
          return false
        }
        this.flows[this.flows.length - 1]!.count = this.x
        this.liftEnabled = true
        break
      case 'chs': return this.addDays()
      case 'eex': return this.daysBetween()
      case 'd4': this.dayFirst = true; break
      case 'd5': this.dayFirst = false; break
      case 'd7': this.begin = true; break
      case 'd8': this.begin = false; break
      case 'yx': return this.unary((v) => (v < 0 ? null : Math.sqrt(v)))
      case 'recip': return this.unary((v) => {
        const r = Math.exp(v)
        return Number.isFinite(r) ? r : null
      })
      case 'pctT': return this.unary((v) => (v > 0 ? Math.log(v) : null))
      case 'deltaPct': return this.unary((v) => v - Math.trunc(v))
      case 'pct': return this.unary((v) => Math.trunc(v))
      case 'd3': // n!
        return this.unary((v) => {
          if (!(v >= 0 && v === Math.round(v) && v <= 69)) return null
          let r = 1
          for (let k = 2; k <= v; k++) r *= k
          return r
        })
      case 'd0': return this.mean()
      case 'dot': return this.standardDeviation()
      case 'd1': return this.linearEstimate(true)
      case 'd2': return this.linearEstimate()
      case 'd6': return this.weightedMean()
      case 'sigma': return this.sigmaPlus(-1)
      case 'enter': // LSTx
        this.pushForNewValue()
        this.x = this.lastX
        this.liftEnabled = true
        break
      default:
        return false
    }
    return true
  }

  // ---- Amortization and depreciation

  /**
   * f AMORT: amortizes x payments from the current balance. X gets the interest and Y the
   * principal (both with the payment's sign), Z the number of payments; PV becomes the new balance.
   */
  private amortize(): boolean {
    if (!(this.x >= 0 && this.x === Math.round(this.x) && this.x < 10_000)) {
      this.fail(5)
      return false
    }
    const count = this.x
    const r = this.i / 100
    const payment = roundToDecimals(this.pmt, this.fix)
    let balance = this.pv
    let interest = 0
    let principal = 0
    for (let k = 0; k < count; k++) {
      const first = this.begin && this.amortized + k === 0
      const period = first ? 0 : roundToDecimals(-balance * r, this.fix)
      const part = payment - period
      interest += period
      principal += part
      balance += part
    }
    this.amortized += count
    this.n = round10(this.n + count)
    this.pv = round10(balance)
    this.t = this.z
    this.z = count
    this.y = round10(principal)
    this.x = round10(interest)
    this.liftEnabled = true
    return true
  }

  // ---- Programming

  /** Keys with a programming meaning: everything in program mode, and R/S, SST, BST, GTO and P/R in run mode. */
  private programKey(key: Key12): boolean | null {
    const p = this.prefix
    if (this.programMode) {
      if (key === 'shiftF') {
        this.prefix = 'f'
        return true
      }
      if (key === 'shiftG') {
        this.prefix = 'g'
        return true
      }
      this.prefix = 'none'
      if (p === 'f' && key === 'rs') {
        this.programMode = false
        return true
      }
      if (p === 'f' && key === 'rollDown') { // CLEAR PRGM
        this.program = []
        this.pc = 0
        return true
      }
      if (p === 'none' && key === 'sst') {
        this.pc = Math.min(this.pc + 1, this.program.length)
        return true
      }
      if (p === 'g' && key === 'sst') {
        this.pc = Math.max(this.pc - 1, 0)
        return true
      }
      if (this.program.length >= 99) {
        this.fail(4)
        return false
      }
      this.program.splice(this.pc, 0, { prefix: p, key })
      this.pc += 1
      return true
    }
    if (p === 'f' && key === 'rs') {
      this.prefix = 'none'
      this.endEntry()
      this.programMode = true
      return true
    }
    if (p === 'none' && key === 'rs') {
      this.endEntry()
      if (this.program.length === 0) return false
      this.running = true
      return true
    }
    if (p === 'none' && key === 'sst') {
      this.endEntry()
      this.executeNext()
      return this.error === null
    }
    if (p === 'g' && key === 'sst') {
      this.prefix = 'none'
      this.pc = Math.max(this.pc - 1, 0)
      return true
    }
    if (p === 'g' && key === 'rollDown') { // GTO
      this.prefix = 'none'
      this.gotoDigits = ''
      return true
    }
    return null
  }

  private pressGoto(key: Key12): boolean {
    const d = digitOf(key)
    if (d !== null) {
      this.gotoDigits = (this.gotoDigits ?? '') + String(d)
      if (this.gotoDigits.length === 2) {
        const n = Number.parseInt(this.gotoDigits, 10)
        this.gotoDigits = null
        if (n > this.program.length) {
          this.fail(4)
          return false
        }
        this.pc = n
      }
      return true
    }
    if (key === 'dot' && this.gotoDigits === '') return true // GTO . nn is the same as GTO nn
    this.gotoDigits = null
    return false
  }

  /** Skips the next line, with any lines holding its operands (a register number, a GTO line number). */
  private skipLine(): void {
    if (this.pc >= this.program.length) return
    const line = this.program[this.pc]!
    this.pc += 1
    if (line.prefix === 'none' && (line.key === 'sto' || line.key === 'rcl')) {
      let j = this.pc
      const isOp = (key: Key12) => key === 'add' || key === 'subtract' || key === 'multiply' || key === 'divide'
      if (j < this.program.length && isOp(this.program[j]!.key)) j += 1
      if (j < this.program.length && this.program[j]!.key === 'dot') j += 1
      this.pc = Math.min(j + 1, this.program.length)
    } else if (line.prefix === 'g' && line.key === 'rollDown') {
      this.pc = Math.min(this.pc + 2, this.program.length)
    }
  }

  /** Runs one line of the program (called repeatedly while `running`). */
  step(): void {
    if (!this.running) return
    this.executeNext()
  }

  private executeNext(): void {
    if (this.pc >= this.program.length) {
      this.running = false
      this.pc = 0
      return
    }
    const line = this.program[this.pc]!
    this.pc += 1
    const { prefix, key } = line
    if (prefix === 'none' && key === 'rs') {
      this.running = false
    } else if (prefix === 'g' && key === 'rollDown') { // GTO nn: the two digit lines that follow
      const a = this.pc < this.program.length ? digitOf(this.program[this.pc]!.key) : null
      const b = this.pc + 1 < this.program.length ? digitOf(this.program[this.pc + 1]!.key) : null
      if (!(this.pc + 1 < this.program.length) || a === null || b === null || a * 10 + b > this.program.length) {
        this.running = false
        this.fail(4)
        return
      }
      this.pc = a * 10 + b
    } else if (prefix === 'g' && key === 'rs') {
      this.pausing = true
    } else if (prefix === 'g' && key === 'swap') { // x≤y: skip the next line if false
      this.endEntry()
      if (!(this.x <= this.y)) this.skipLine()
    } else if (prefix === 'g' && key === 'clx') { // x=0
      this.endEntry()
      if (this.x !== 0) this.skipLine()
    } else if (key === 'sst' || (prefix === 'f' && key === 'rs')) {
      // nothing
    } else {
      this.prefix = prefix
      if (!this.dispatch(key)) this.running = false
      if (this.error !== null) this.running = false
    }
  }

  // ---- Dates, bonds and simple interest

  /** g DATE: Y is a date and X a number of days; X becomes the new date. */
  private addDays(): boolean {
    const d = parseDate(this.y, this.dayFirst)
    if (!d || this.x !== Math.round(this.x)) {
      this.fail(8)
      return false
    }
    const n = days(d) + this.x
    const result = dateFromDays(n)
    if (result.year < 1582 || result.year > 4046) {
      this.fail(8)
      return false
    }
    this.lastX = this.x
    this.x = encodeDate(result, this.dayFirst)
    this.y = this.z
    this.z = this.t
    this.liftEnabled = true
    this.dateWeekday = weekday(n)
    return true
  }

  /** g ΔDYS: X gets the actual days from the date in Y to the date in X, and Y the days on a 30/360 basis. */
  private daysBetween(): boolean {
    const from = parseDate(this.y, this.dayFirst)
    const to = parseDate(this.x, this.dayFirst)
    if (!from || !to) {
      this.fail(8)
      return false
    }
    this.lastX = this.x
    const actual = days(to) - days(from)
    const thirty = days360(from, to)
    this.x = actual
    this.y = thirty
    this.liftEnabled = true
    return true
  }

  /**
   * f PRICE (settlement in Y, maturity in X; yield in i, coupon rate in PMT) and f YTM (price in PV).
   * The result goes to X and accrued interest to Y.
   */
  private bond(price: boolean): boolean {
    const settle = parseDate(this.y, this.dayFirst)
    const maturity = parseDate(this.x, this.dayFirst)
    if (!settle || !maturity) {
      this.fail(8)
      return false
    }
    if (price) {
      const r = bondPrice(settle, maturity, this.i, this.pmt)
      if (!r) {
        this.fail(5)
        return false
      }
      this.lastX = this.x
      this.y = round10(r.accrued)
      this.x = round10(r.price)
      this.pv = this.x
    } else {
      const ytm = bondYield(settle, maturity, this.pv, this.pmt)
      const accrued = ytm === null ? null : bondPrice(settle, maturity, ytm, this.pmt)
      if (ytm === null || accrued === null) {
        this.fail(5)
        return false
      }
      this.lastX = this.x
      this.y = round10(accrued.accrued)
      this.x = round10(ytm)
      this.i = this.x
    }
    this.liftEnabled = true
    return true
  }

  /** f INT: simple interest on PV for n days at i percent. X is the 360-day-year figure, Y the 365-day-year figure. */
  private simpleInterest(): boolean {
    const i360 = (-this.pv * this.i * this.n) / 36_000
    const i365 = (-this.pv * this.i * this.n) / 36_500
    if (overflows(i360)) {
      this.fail(0)
      return false
    }
    // X: 360-day interest; Y: the principal, so + gives the total; Z: 365-day interest.
    this.t = this.y
    this.z = round10(i365)
    this.y = -this.pv
    this.x = round10(i360)
    this.liftEnabled = true
    return true
  }

  private depreciate(method: number): boolean {
    const result = depreciation(method, this.pv, this.fv, this.n, this.x, this.i)
    if (!result) {
      this.fail(5)
      return false
    }
    this.lastX = this.x
    this.t = this.z
    this.z = this.y
    this.y = round10(result.remaining)
    this.x = round10(result.amount)
    this.liftEnabled = true
    return true
  }

  // ---- Display

  /** What the LCD shows. */
  get lcd(): Lcd12 {
    const lcd = blankLcd()
    if (!this.isOn) return lcd
    lcd.f = this.prefix === 'f'
    lcd.g = this.prefix === 'g'
    lcd.prgm = this.programMode
    if (this.error !== null) {
      ;[...'Error '].forEach((c, k) => { lcd.cells[2 + k]!.char = c })
      lcd.cells[8]!.char = String(this.error)
      return lcd
    }
    if (this.running) {
      ;[...'Running'].forEach((c, k) => { lcd.cells[2 + k]!.char = c })
      return lcd
    }
    if (this.programMode) return this.programLine(lcd)
    if (this.entry) return Calculator12C.layoutEntry(this.entry, lcd)
    if (this.dateWeekday !== null) {
      if (this.x < 0) lcd.cells[0]!.char = '-'
      const { integer, fraction } = fixedDigits(this.x, 6)
      Calculator12C.place(integer, fraction, 8, lcd)
      lcd.cells[10]!.char = String(this.dateWeekday)
      return lcd
    }
    return Calculator12C.layoutNumber(this.x, this.fix, lcd)
  }

  /** Program mode: the line number, then the key codes of the current line. */
  private programLine(base: Lcd12): Lcd12 {
    const lcd = base
    const put = (text: string, start: number) => {
      ;[...text].forEach((c, k) => {
        if (start + k < lcd.cells.length) lcd.cells[start + k]!.char = c
      })
    }
    put(String(this.pc).padStart(3, '0'), 1)
    lcd.cells[4]!.char = '-'
    if (!(this.pc > 0 && this.pc <= this.program.length)) return lcd
    const line = this.program[this.pc - 1]!
    const codes: string[] = []
    if (line.prefix === 'f') codes.push('42')
    if (line.prefix === 'g') codes.push('43')
    codes.push(Calculator12C.keyCode(line.key))
    put(codes.join(' '), codes.length === 2 ? 6 : 9)
    return lcd
  }

  /** Two-digit row/column code of a key, as the real machine shows (column 10 is 0). */
  static keyCode(key: Key12): string {
    const d = digitOf(key)
    if (d !== null) return String(d).padStart(2, '0')
    const spec = KEYS_12C.find((s) => s.key === key)
    if (!spec) return '--'
    return `${spec.row + 1}${spec.col === 9 ? 0 : spec.col + 1}`
  }

  /** Plain-text rendering of the display, e.g. `-1,234.56`, for tests. */
  get displayText(): string {
    if (!this.isOn) return ''
    if (this.error !== null) return `Error ${this.error}`
    let s = ''
    const cells = this.lcd.cells
    cells.forEach((cell, index) => {
      if (cell.char === ' ') {
        // The gap between a scientific mantissa and its exponent.
        if (index === 8 && cells[7]!.char !== ' ' && cells[9]!.char !== ' ') s += ' '
        return
      }
      s += cell.char
      if (cell.dot) s += '.'
      if (cell.comma) s += ','
    })
    return s.trim()
  }

  /** Places digits right-justified with the last at cell `last`: a point after the integer part if there is a fraction, and commas between thousands. */
  private static place(integer: string, fraction: string | null, last: number, lcd: Lcd12): void {
    const digits = [...integer, ...(fraction ?? '')]
    const start = last - digits.length + 1
    digits.forEach((c, k) => {
      const index = start + k
      if (index < 1) return
      lcd.cells[index]!.char = c
      if (k < integer.length) {
        const remaining = integer.length - 1 - k
        if (remaining > 0 && remaining % 3 === 0) lcd.cells[index]!.comma = true
        if (remaining === 0 && fraction !== null) lcd.cells[index]!.dot = true
      }
    })
  }

  private static layoutEntry(entry: Entry, base: Lcd12): Lcd12 {
    const lcd = base
    const parts = entry.mantissa.split('.')
    const integer = parts[0] ?? '0'
    const fraction: string | null = entry.mantissa.includes('.') ? (parts[1] ?? '') : null
    if (entry.exponent !== null) {
      Calculator12C.place(integer, fraction, 7, lcd)
      if (entry.exponentNegative) lcd.cells[8]!.char = '-'
      const padded = '0'.repeat(2 - entry.exponent.length) + entry.exponent
      lcd.cells[9]!.char = padded[0]!
      lcd.cells[10]!.char = padded[padded.length - 1]!
    } else {
      Calculator12C.place(integer, fraction, 10, lcd)
    }
    if (entry.negative) lcd.cells[0]!.char = '-'
    return lcd
  }

  private static layoutNumber(v: number, fix: number, base: Lcd12): Lcd12 {
    const lcd = base
    if (v < 0) lcd.cells[0]!.char = '-'
    const { integer, fraction } = fixedDigits(v, fix)
    const vanishes = v !== 0 && !/[1-9]/.test(integer + fraction)
    if (!vanishes && integer.length + fraction.length <= 10) {
      Calculator12C.place(integer, fix > 0 ? fraction : '', 10, lcd)
      // FIX 0 still shows the decimal point.
      if (fix === 0) lcd.cells[10]!.dot = true
      return lcd
    }
    // Too big or too small for FIX: scientific notation, seven mantissa digits and a two-digit exponent.
    const [mant = '0', exp = '0'] = toExp(Math.abs(v), 6).split('e')
    const [mi = '0', mf = ''] = mant.split('.')
    const exponent = Number(exp)
    Calculator12C.place(mi, mf, 7, lcd)
    if (exponent < 0) lcd.cells[8]!.char = '-'
    const e = String(Math.abs(exponent)).padStart(2, '0')
    lcd.cells[9]!.char = e[0]!
    lcd.cells[10]!.char = e[e.length - 1]!
    return lcd
  }
}
