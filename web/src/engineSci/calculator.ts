// Scientific RPN engine for the 10C, 11C and 15C styles: four-level stack with LSTx, twenty storage
// registers, FIX/SCI/ENG display, trigonometry, statistics, 99-line programming, and (15C) complex
// numbers, matrices, SOLVE and integration.
// Port of SN16C/Sci/EngineSci.swift and ProgramSci.swift; behaviour is mirrored line by line.
import type { LcdCell } from '../shared/lcd'
import { entryDigitCount, entryValue, fixedDigits, newEntry, overflows, round10, roundToDecimals, toExp, type Entry } from '../engine12c/number'
import { extendedAction, matrixDescriptorLcd, matrixElementPending, performMatrixPending } from './extended'
import { keySpec, KEYS_SCI } from './layout'
import {
  digitOfAction, emptyMatrix, emptySlot, lacks,
  type Angle, type DisplayMode, type Matrix, type Pending, type Prefix, type SciAction, type SciStep, type SciVariant, type Slot,
} from './types'

export interface LcdSci {
  cells: LcdCell[]
  f: boolean
  g: boolean
  carry: boolean
  outOfRange: boolean
  prgm: boolean
}

export const CELL_COUNT = 11

export function blankLcd(): LcdSci {
  return {
    cells: Array.from({ length: CELL_COUNT }, () => ({ char: ' ', dot: false, comma: false })),
    f: false, g: false, carry: false, outOfRange: false, prgm: false,
  }
}

const RS = '2-0'
const SST = '1-0'
const GTO = '1-1'
const GSB = '2-1'
const SWAP_KEY = '2-3'
const ROLL_DOWN_KEY = '2-2'

const negative = (x: number): boolean => x < 0 || Object.is(x, -0)

/** Γ(x) for x > 0 (Lanczos approximation, g = 7); used for the factorial of non-integers. */
function gamma(x: number): number {
  const g = 7
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ]
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x))
  const xx = x - 1
  let a = c[0]!
  const t = xx + g + 0.5
  for (let i = 1; i < g + 2; i++) a += c[i]! / (xx + i)
  return Math.sqrt(2 * Math.PI) * Math.pow(t, xx + 0.5) * Math.exp(-t) * a
}

export class CalculatorSci {
  variant: SciVariant
  x = 0
  y = 0
  z = 0
  t = 0
  lastXValue = 0
  registers: number[] = new Array<number>(20).fill(0)
  /** n, Σx, Σx², Σy, Σy², Σxy */
  sums: number[] = new Array<number>(6).fill(0)
  mode: DisplayMode = 'fix'
  digits = 4
  angle: Angle = 'degrees'
  hyperbolic = false
  hyperbolicInverse = false
  prefix: Prefix = 'none'
  pending: Pending | null = null
  entry: Entry | null = null
  liftEnabled = true
  error: number | null = null
  isOn = true

  // Programming: one line per keystroke, recorded as key ids (see layout.ts).
  program: SciStep[] = []
  pc = 0
  programMode = false
  running = false
  pausing = false
  gotoDigits: string | null = null
  /** True if the line number being keyed is for GSB rather than GTO. */
  gotoIsCall = false
  testDigits: string | null = null
  returns: number[] = []

  // 15C extras: per-level imaginary part or matrix descriptor, matrices A–E.
  sx: Slot = emptySlot()
  sy: Slot = emptySlot()
  sz: Slot = emptySlot()
  st: Slot = emptySlot()
  sLast: Slot = emptySlot()
  complexMode = false
  matrices: Matrix[] = Array.from({ length: 5 }, emptyMatrix)
  pointers: number[] = new Array<number>(5).fill(0)
  resultMatrix: number | null = null
  /** What the line number being keyed is for: 0 GTO, 1 GSB, 2 SOLVE, 3 integrate. */
  lineAction = 0

  constructor(variant: SciVariant) {
    this.variant = variant
    if (variant === 'c10') this.digits = 2
  }

  get liveX(): number {
    return this.entry ? entryValue(this.entry) : this.x
  }

  // ---- Persistence

  toJSON(): Record<string, unknown> {
    return {
      variant: this.variant, x: this.x, y: this.y, z: this.z, t: this.t, lastXValue: this.lastXValue,
      registers: this.registers, sums: this.sums, mode: this.mode, digits: this.digits, angle: this.angle,
      hyperbolic: this.hyperbolic, hyperbolicInverse: this.hyperbolicInverse, prefix: this.prefix,
      pending: this.pending, entry: this.entry, liftEnabled: this.liftEnabled, error: this.error, isOn: this.isOn,
      program: this.program, pc: this.pc, programMode: this.programMode, running: this.running, pausing: this.pausing,
      gotoDigits: this.gotoDigits, gotoIsCall: this.gotoIsCall, testDigits: this.testDigits, returns: this.returns,
      sx: this.sx, sy: this.sy, sz: this.sz, st: this.st, sLast: this.sLast, complexMode: this.complexMode,
      matrices: this.matrices, pointers: this.pointers, resultMatrix: this.resultMatrix, lineAction: this.lineAction,
    }
  }

  /** Restores saved state for `variant`; like the real machine it wakes with nothing half-pressed or running. */
  static fromJSON(variant: SciVariant, raw: Record<string, unknown>): CalculatorSci {
    if (raw.variant !== variant) throw new Error('state belongs to another model')
    const c = new CalculatorSci(variant)
    const num = (k: string, d = 0): number => (typeof raw[k] === 'number' && Number.isFinite(raw[k]) ? (raw[k] as number) : d)
    const nums = (k: string, n: number): number[] | null =>
      Array.isArray(raw[k]) && (raw[k] as unknown[]).length === n ? (raw[k] as unknown[]).map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)) : null
    const slot = (k: string): Slot => {
      const s = raw[k] as { im?: unknown; matrix?: unknown } | undefined
      return { im: typeof s?.im === 'number' ? s.im : 0, matrix: typeof s?.matrix === 'number' ? s.matrix : null }
    }
    c.x = num('x'); c.y = num('y'); c.z = num('z'); c.t = num('t'); c.lastXValue = num('lastXValue')
    c.registers = nums('registers', 20) ?? c.registers
    c.sums = nums('sums', 6) ?? c.sums
    c.mode = raw.mode === 'sci' || raw.mode === 'eng' ? raw.mode : 'fix'
    c.digits = Math.min(9, Math.max(0, num('digits', c.digits)))
    c.angle = raw.angle === 'radians' || raw.angle === 'gradians' ? raw.angle : 'degrees'
    c.hyperbolic = raw.hyperbolic === true
    c.hyperbolicInverse = raw.hyperbolicInverse === true
    c.liftEnabled = raw.liftEnabled !== false
    c.error = typeof raw.error === 'number' ? raw.error : null
    c.isOn = raw.isOn !== false
    if (Array.isArray(raw.program)) {
      c.program = (raw.program as SciStep[])
        .filter((s) => s && typeof s.id === 'string' && keySpec(s.id))
        .map((s): SciStep => ({ prefix: s.prefix === 'f' || s.prefix === 'g' ? s.prefix : 'none', id: s.id }))
        .slice(0, 99)
    }
    c.pc = Math.min(Math.max(0, num('pc')), c.program.length)
    c.programMode = raw.programMode === true
    c.returns = []
    c.sx = slot('sx'); c.sy = slot('sy'); c.sz = slot('sz'); c.st = slot('st'); c.sLast = slot('sLast')
    c.complexMode = raw.complexMode === true
    if (Array.isArray(raw.matrices) && raw.matrices.length === 5) {
      c.matrices = (raw.matrices as Matrix[]).map((m) => {
        const rows = Number(m.rows) || 0
        const cols = Number(m.cols) || 0
        const data = Array.isArray(m.data) ? m.data.map((v) => (typeof v === 'number' ? v : 0)) : []
        return data.length === rows * cols ? { rows, cols, data } : emptyMatrix()
      })
    }
    c.pointers = nums('pointers', 5) ?? c.pointers
    c.resultMatrix = typeof raw.resultMatrix === 'number' ? raw.resultMatrix : null
    return c
  }

  // ---- Dispatch

  /** Performs an action chosen by the keyboard (the shift state is resolved by the caller). Returns false if nothing happened. */
  perform(action: SciAction): boolean {
    if (action === 'on') {
      this.isOn = !this.isOn
      this.prefix = 'none'
      this.pending = null
      return true
    }
    if (!this.isOn) return true
    if (this.error !== null) {
      this.error = null
      this.prefix = 'none'
      this.pending = null
      return true
    }
    if (this.pending) return this.performPending(this.pending, action)
    if (action === 'shiftF') {
      this.prefix = 'f'
      return true
    }
    if (action === 'shiftG') {
      this.prefix = 'g'
      return true
    }
    if (action === 'none') return false
    if (lacks(this.variant, action)) return false
    const wasHyperbolic = this.hyperbolic
    const ok = this.run(action)
    if (wasHyperbolic && this.hyperbolic && !CalculatorSci.isTrig(action) && action !== 'hyp' && action !== 'ahyp') {
      this.hyperbolic = false
      this.hyperbolicInverse = false
    }
    return ok
  }

  private static isTrig(a: SciAction): boolean {
    return a === 'sin' || a === 'cos' || a === 'tan' || a === 'asin' || a === 'acos' || a === 'atan'
  }

  fail(code: number): void {
    this.error = code
    this.entry = null
  }

  endEntry(): void {
    if (!this.entry) return
    this.x = entryValue(this.entry)
    this.entry = null
  }

  pushForNewValue(): void {
    if (this.liftEnabled) {
      this.t = this.z
      this.z = this.y
      this.y = this.x
      this.st = this.sz
      this.sz = this.sy
      this.sy = this.sx
    }
    this.sx = emptySlot()
  }

  setX(value: number): boolean {
    if (overflows(value)) {
      this.fail(0)
      return false
    }
    this.x = round10(value)
    this.sx = emptySlot()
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
    this.lastXValue = old
    return true
  }

  private binary(f: (a: number, b: number) => number | null): boolean {
    this.endEntry()
    const r = f(this.y, this.x)
    if (r === null || overflows(r)) {
      this.fail(0)
      return false
    }
    this.lastXValue = this.x
    this.sLast = emptySlot()
    this.x = round10(r)
    this.y = this.z
    this.z = this.t
    this.sx = emptySlot()
    this.sy = this.sz
    this.sz = this.st
    this.liftEnabled = true
    return true
  }

  /** Replaces X and Y with two results (polar/rectangular, statistics). */
  private pair(newX: number, newY: number): boolean {
    if (overflows(newX) || overflows(newY)) {
      this.fail(0)
      return false
    }
    this.lastXValue = this.x
    this.sLast = emptySlot()
    this.x = round10(newX)
    this.y = round10(newY)
    this.sx = emptySlot()
    this.sy = emptySlot()
    this.liftEnabled = true
    return true
  }

  // ---- Actions

  private run(action: SciAction): boolean {
    const handled = extendedAction(this, action)
    if (handled !== null) return handled
    const d = digitOfAction(action)
    if (d !== null) {
      this.keyDigit(d)
      return true
    }
    switch (action) {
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
        this.t = this.z; this.z = this.y; this.y = this.x
        this.st = this.sz; this.sz = this.sy; this.sy = this.sx
        this.liftEnabled = false
        break
      case 'clx':
        this.x = 0
        this.sx = emptySlot()
        this.entry = null
        this.liftEnabled = false
        break
      case 'swap': {
        this.endEntry()
        ;[this.x, this.y] = [this.y, this.x]
        ;[this.sx, this.sy] = [this.sy, this.sx]
        this.liftEnabled = true
        break
      }
      case 'rollDown': {
        this.endEntry()
        const bottom = this.x
        this.x = this.y; this.y = this.z; this.z = this.t; this.t = bottom
        const slotBottom = this.sx
        this.sx = this.sy; this.sy = this.sz; this.sz = this.st; this.st = slotBottom
        this.liftEnabled = true
        break
      }
      case 'rollUp': {
        this.endEntry()
        const top = this.t
        this.t = this.z; this.z = this.y; this.y = this.x; this.x = top
        const slotTop = this.st
        this.st = this.sz; this.sz = this.sy; this.sy = this.sx; this.sx = slotTop
        this.liftEnabled = true
        break
      }
      case 'lastX':
        this.endEntry()
        this.pushForNewValue()
        this.x = this.lastXValue
        this.sx = this.sLast
        this.liftEnabled = true
        break
      case 'add': return this.binary((a, b) => a + b)
      case 'sub': return this.binary((a, b) => a - b)
      case 'mul': return this.binary((a, b) => a * b)
      case 'div': return this.binary((a, b) => (b === 0 ? null : a / b))
      case 'pow': return this.binary(CalculatorSci.power)
      case 'sto':
        this.endEntry()
        this.pending = { kind: 'store', op: null, dot: false }
        break
      case 'rcl':
        this.endEntry()
        this.pending = { kind: 'recall', op: null, dot: false }
        break
      case 'fix': this.endEntry(); this.pending = { kind: 'mode', mode: 'fix' }; break
      case 'sci': this.endEntry(); this.pending = { kind: 'mode', mode: 'sci' }; break
      case 'eng': this.endEntry(); this.pending = { kind: 'mode', mode: 'eng' }; break
      case 'deg': this.angle = 'degrees'; break
      case 'rad': this.angle = 'radians'; break
      case 'grd': this.angle = 'gradians'; break
      case 'sqrt': return this.unary((v) => (v < 0 ? null : Math.sqrt(v)))
      case 'square': return this.unary((v) => v * v)
      case 'exp': return this.unary((v) => {
        const r = Math.exp(v)
        return Number.isFinite(r) ? r : null
      })
      case 'tenX': return this.unary((v) => {
        const r = Math.pow(10, v)
        return Number.isFinite(r) ? r : null
      })
      case 'recip': return this.unary((v) => (v === 0 ? null : 1 / v))
      case 'ln': return this.unary((v) => (v > 0 ? Math.log(v) : null))
      case 'log': return this.unary((v) => (v > 0 ? Math.log10(v) : null))
      case 'abs': return this.unary((v) => Math.abs(v))
      case 'intg': return this.unary((v) => Math.trunc(v))
      case 'frac': return this.unary((v) => v - Math.trunc(v))
      case 'rnd': return this.unary((v) => this.rounded(v))
      case 'fact': return this.unary(CalculatorSci.factorial)
      case 'perm': return this.binary(CalculatorSci.permutations)
      case 'comb': return this.binary(CalculatorSci.combinations)
      case 'pi':
        this.endEntry()
        this.pushForNewValue()
        this.x = 3.141592654
        this.liftEnabled = true
        break
      case 'pct': {
        this.endEntry()
        const old = this.x
        if (!this.setX((this.y * this.x) / 100)) return false
        this.lastXValue = old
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
        this.lastXValue = old
        break
      }
      case 'sin': case 'cos': case 'tan': case 'asin': case 'acos': case 'atan':
        return this.trig(action)
      case 'hyp': this.hyperbolic = true; this.hyperbolicInverse = false; break
      case 'ahyp': this.hyperbolic = true; this.hyperbolicInverse = true; break
      case 'toRad': return this.unary((v) => (v * Math.PI) / 180)
      case 'toDeg': return this.unary((v) => (v * 180) / Math.PI)
      case 'toHMS': return this.unary(CalculatorSci.hoursToHMS)
      case 'fromHMS': return this.unary(CalculatorSci.hmsToHours)
      case 'toRect': {
        this.endEntry()
        const r = this.x
        const theta = this.toRadians(this.y)
        return this.pair(r * this.cosExact(this.y, theta), r * this.sinExact(this.y, theta))
      }
      case 'toPolar':
        this.endEntry()
        return this.pair(Math.sqrt(this.x * this.x + this.y * this.y), this.fromRadians(Math.atan2(this.y, this.x)))
      case 'sigmaPlus': return this.sigma(1)
      case 'sigmaMinus': return this.sigma(-1)
      case 'mean': return this.mean()
      case 'stdev': return this.deviation()
      case 'regression': return this.regress()
      case 'clearSigma':
        this.sums = new Array<number>(6).fill(0)
        this.x = 0; this.y = 0; this.z = 0; this.t = 0
        this.sx = emptySlot(); this.sy = emptySlot(); this.sz = emptySlot(); this.st = emptySlot()
        this.liftEnabled = false
        break
      case 'clearReg':
        this.registers = new Array<number>(20).fill(0)
        break
      default:
        return false
    }
    return true
  }

  // ---- Number entry

  private beginEntry(e: Entry): void {
    this.pushForNewValue()
    this.sx = emptySlot()
    this.liftEnabled = true
    this.entry = e
  }

  private keyDigit(d: number): void {
    const c = String(d)
    const e = this.entry
    if (e) {
      if (e.exponent !== null) e.exponent = (e.exponent + c).slice(-2)
      else if (entryDigitCount(e) < 10) e.mantissa = e.mantissa === '0' ? c : e.mantissa + c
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

  // ---- STO, RCL and display mode

  private performPending(p: Pending, action: SciAction): boolean {
    if (p.kind === 'matrix') return performMatrixPending(this, p.what, action)
    const handled = matrixElementPending(this, p, action)
    if (handled !== null) return handled
    const d = digitOfAction(action)
    if (p.kind === 'mode' && d !== null) {
      this.pending = null
      this.mode = p.mode
      this.digits = d
      return true
    }
    if ((p.kind === 'store' || p.kind === 'recall') && d !== null) {
      this.pending = null
      if (p.dot && this.variant === 'c10') return false
      const index = d + (p.dot ? 10 : 0)
      return p.kind === 'store' ? this.store(index, p.op) : this.recall(index, p.op)
    }
    if ((p.kind === 'store' || p.kind === 'recall') && !p.dot && action === 'dot' && this.variant !== 'c10') {
      this.pending = { kind: p.kind, op: p.op, dot: true }
      return true
    }
    if ((p.kind === 'store' || p.kind === 'recall') && p.op === null && (action === 'add' || action === 'sub' || action === 'mul' || action === 'div')) {
      this.pending = { kind: p.kind, op: CalculatorSci.opName(action), dot: p.dot }
      return true
    }
    this.pending = null
    return false
  }

  private static opName(a: SciAction): string {
    switch (a) {
      case 'add': return '+'
      case 'sub': return '-'
      case 'mul': return '*'
      default: return '/'
    }
  }

  private static apply(op: string, a: number, b: number): number | null {
    switch (op) {
      case '+': return a + b
      case '-': return a - b
      case '*': return a * b
      default: return b === 0 ? null : a / b
    }
  }

  private store(index: number, op: string | null): boolean {
    if (op === null) {
      this.registers[index] = this.x
      return true
    }
    const r = CalculatorSci.apply(op, this.registers[index]!, this.x)
    if (r === null || overflows(r)) {
      this.fail(0)
      return false
    }
    this.registers[index] = round10(r)
    return true
  }

  private recall(index: number, op: string | null): boolean {
    if (op === null) {
      this.pushForNewValue()
      this.x = this.registers[index]!
      this.liftEnabled = true
      return true
    }
    const r = CalculatorSci.apply(op, this.x, this.registers[index]!)
    if (r === null) {
      this.fail(0)
      return false
    }
    return this.setX(r)
  }

  private rounded(v: number): number {
    if (this.mode === 'fix') return roundToDecimals(v, this.digits)
    if (v === 0) return 0
    const r = Number(toExp(v, this.digits))
    return Number.isNaN(r) ? v : r
  }

  // ---- Mathematics

  private static power(base: number, exponent: number): number | null {
    if (base === 0) return exponent > 0 ? 0 : null
    if (base < 0 && exponent !== Math.round(exponent)) return null
    const r = Math.pow(base, exponent)
    return Number.isFinite(r) ? r : null
  }

  private static factorial(v: number): number | null {
    if (!(v >= 0 && v <= 69)) return null
    if (v === Math.round(v)) {
      let r = 1
      for (let k = 2; k <= v; k++) r *= k
      return r
    }
    const r = gamma(v + 1)
    return Number.isFinite(r) ? r : null
  }

  private static isCount(v: number): boolean {
    return v >= 0 && v === Math.round(v) && v <= 69
  }

  private static permutations(n: number, r: number): number | null {
    if (!(CalculatorSci.isCount(n) && CalculatorSci.isCount(r) && r <= n)) return null
    let result = 1
    for (let k = 0; k < r; k++) result *= n - k
    return result
  }

  private static combinations(n: number, r: number): number | null {
    const p = CalculatorSci.permutations(n, r)
    const f = CalculatorSci.factorial(r)
    if (p === null || f === null) return null
    return Math.round(p / f)
  }

  private static hoursToHMS(h: number): number | null {
    const sign = h < 0 ? -1 : 1
    const a = Math.abs(h)
    const hours = Math.floor(a)
    const minutesFull = (a - hours) * 60
    const minutes = Math.floor(minutesFull)
    let seconds = round10((minutesFull - minutes) * 60)
    let m = minutes
    let hh = hours
    if (seconds >= 60) {
      seconds -= 60
      m += 1
    }
    if (m >= 60) {
      m -= 60
      hh += 1
    }
    return sign * (hh + m / 100 + seconds / 10000)
  }

  private static hmsToHours(v: number): number | null {
    const sign = v < 0 ? -1 : 1
    const a = Math.abs(v)
    const hours = Math.floor(a)
    const rest = round10((a - hours) * 100)
    const minutes = Math.floor(rest)
    const seconds = round10((rest - minutes) * 100)
    return sign * (hours + minutes / 60 + seconds / 3600)
  }

  // ---- Trigonometry

  private get quarterTurn(): number {
    switch (this.angle) {
      case 'degrees': return 90
      case 'gradians': return 100
      case 'radians': return Infinity
    }
  }

  private toRadians(v: number): number {
    switch (this.angle) {
      case 'degrees': return (v * Math.PI) / 180
      case 'gradians': return (v * Math.PI) / 200
      case 'radians': return v
    }
  }

  private fromRadians(v: number): number {
    switch (this.angle) {
      case 'degrees': return (v * 180) / Math.PI
      case 'gradians': return (v * 200) / Math.PI
      case 'radians': return v
    }
  }

  /** Quarter-turn count if `v` is an exact multiple of a quarter turn in degree or grad mode. */
  private quarters(v: number): number | null {
    const q = this.quarterTurn
    if (!Number.isFinite(q) || v % q !== 0) return null
    let k = Math.round(v / q) % 4
    if (k < 0) k += 4
    return k
  }

  private sinExact(v: number, r: number): number {
    const k = this.quarters(v)
    return k !== null ? [0, 1, 0, -1][k]! : Math.sin(r)
  }

  private cosExact(v: number, r: number): number {
    const k = this.quarters(v)
    return k !== null ? [1, 0, -1, 0][k]! : Math.cos(r)
  }

  private trig(action: SciAction): boolean {
    const inverse = action === 'asin' || action === 'acos' || action === 'atan' || (this.hyperbolic && this.hyperbolicInverse)
    const hyp = this.hyperbolic
    this.hyperbolic = false
    this.hyperbolicInverse = false
    return this.unary((v) => {
      if (hyp) {
        switch (action) {
          case 'sin': case 'asin': return inverse ? Math.asinh(v) : Math.sinh(v)
          case 'cos': case 'acos':
            if (inverse) return v >= 1 ? Math.acosh(v) : null
            return Math.cosh(v)
          default:
            if (inverse) return Math.abs(v) < 1 ? Math.atanh(v) : null
            return Math.tanh(v)
        }
      }
      if (!inverse) {
        const r = this.toRadians(v)
        switch (action) {
          case 'sin': return this.sinExact(v, r)
          case 'cos': return this.cosExact(v, r)
          default: {
            const k = this.quarters(v)
            if (k !== null) return k % 2 === 1 ? null : 0
            return Math.tan(r)
          }
        }
      }
      switch (action) {
        case 'sin': case 'asin': return Math.abs(v) <= 1 ? this.fromRadians(Math.asin(v)) : null
        case 'cos': case 'acos': return Math.abs(v) <= 1 ? this.fromRadians(Math.acos(v)) : null
        default: return this.fromRadians(Math.atan(v))
      }
    })
  }

  // ---- Statistics

  private sigma(sign: number): boolean {
    this.endEntry()
    const add = [1, this.x, this.x * this.x, this.y, this.y * this.y, this.x * this.y]
    for (let k = 0; k < 6; k++) this.sums[k] = round10(this.sums[k]! + sign * add[k]!)
    this.lastXValue = this.x
    this.x = this.sums[0]!
    this.liftEnabled = false
    return true
  }

  private mean(): boolean {
    if (!(this.sums[0]! > 0)) {
      this.fail(2)
      return false
    }
    this.endEntry()
    this.t = this.y; this.z = this.x
    this.st = this.sy; this.sz = this.sx
    return this.pair(this.sums[1]! / this.sums[0]!, this.sums[3]! / this.sums[0]!)
  }

  private deviation(): boolean {
    const c = this.sums[0]!
    if (!(c >= 2)) {
      this.fail(2)
      return false
    }
    this.endEntry()
    const s = this.sums
    const sdx = Math.sqrt((c * s[2]! - s[1]! * s[1]!) / (c * (c - 1)))
    const sdy = Math.sqrt((c * s[4]! - s[3]! * s[3]!) / (c * (c - 1)))
    if (!Number.isFinite(sdx) || !Number.isFinite(sdy)) {
      this.fail(2)
      return false
    }
    this.t = this.y; this.z = this.x
    this.st = this.sy; this.sz = this.sx
    return this.pair(sdx, sdy)
  }

  private regress(): boolean {
    this.endEntry()
    const c = this.sums[0]!
    const s = this.sums
    const sxx = c * s[2]! - s[1]! * s[1]!
    const syy = c * s[4]! - s[3]! * s[3]!
    const sxy = c * s[5]! - s[1]! * s[3]!
    if (!(c >= 2 && sxx !== 0)) {
      this.fail(2)
      return false
    }
    const slope = sxy / sxx
    const intercept = (s[3]! - slope * s[1]!) / c
    const r = syy === 0 ? 0 : sxy / Math.sqrt(sxx * syy)
    this.t = this.y; this.z = this.x
    this.st = this.sy; this.sz = this.sx
    return this.pair(intercept + slope * this.x, r)
  }

  // ---- Programming (port of SN16C/Sci/ProgramSci.swift)

  private static digitOfId(id: string): number | null {
    const spec = keySpec(id)
    return spec ? digitOfAction(spec.plain) : null
  }

  private static isDotId(id: string): boolean {
    return keySpec(id)?.plain === 'dot'
  }

  /** Presses a key by id: any key stops a running program, otherwise the key is recorded (program mode) or performed. */
  pressKey(id: string): boolean {
    if (this.running) {
      this.running = false
      this.pausing = false
      return true
    }
    return this.dispatchKey(id)
  }

  private dispatchKey(id: string): boolean {
    const spec = keySpec(id)
    if (!spec) return false
    if (spec.plain === 'on') return this.perform('on')
    if (!this.isOn) return true
    if (this.error !== null || this.pending !== null) return this.perform(spec.plain)
    if (this.gotoDigits !== null) return this.keyLineNumber(id)
    if (this.testDigits !== null) return this.keyTest(id)

    const p = this.prefix
    const isShift = spec.plain === 'shiftF' || spec.plain === 'shiftG'
    if (this.programMode) {
      if (isShift) return this.perform(spec.plain)
      this.prefix = 'none'
      if (p === 'f' && id === RS) {
        this.programMode = false
        return true
      }
      if (p === 'f' && id === ROLL_DOWN_KEY) {
        this.program = []
        this.pc = 0
        return true
      }
      if (p === 'none' && id === SST) {
        this.pc = Math.min(this.pc + 1, this.program.length)
        return true
      }
      if (p === 'g' && id === SST) {
        this.pc = Math.max(this.pc - 1, 0)
        return true
      }
      if (this.program.length >= 99) {
        this.fail(4)
        return false
      }
      this.program.splice(this.pc, 0, { prefix: p, id })
      this.pc += 1
      return true
    }
    if (p === 'f' && id === RS) {
      this.prefix = 'none'
      this.endEntryForProgram()
      this.programMode = true
      return true
    }
    if (p === 'none' && id === RS) {
      this.endEntryForProgram()
      if (this.program.length === 0) return false
      this.running = true
      return true
    }
    if (p === 'none' && id === SST) {
      this.endEntryForProgram()
      this.executeNext()
      return this.error === null
    }
    if (p === 'g' && id === SST) {
      this.prefix = 'none'
      this.pc = Math.max(this.pc - 1, 0)
      return true
    }
    if (p === 'none' && (id === GTO || id === GSB)) {
      this.gotoDigits = ''
      this.lineAction = 0
      this.gotoIsCall = id === GSB
      return true
    }
    if (p === 'g' && id === GSB) { // RTN in run mode: back to line 0
      this.prefix = 'none'
      this.pc = 0
      this.returns = []
      return true
    }
    if (p === 'g' && id === SWAP_KEY) {
      this.prefix = 'none'
      this.testDigits = ''
      return true
    }
    let action: SciAction = spec.plain
    if (!isShift) {
      if (p === 'f') action = spec.f?.action ?? 'none'
      else if (p === 'g') action = spec.g?.action ?? 'none'
      this.prefix = 'none'
    }
    return this.perform(action)
  }

  private endEntryForProgram(): void {
    if (this.entry) {
      this.x = entryValue(this.entry)
      this.entry = null
    }
  }

  private keyLineNumber(id: string): boolean {
    const d = CalculatorSci.digitOfId(id)
    if (d !== null) {
      this.gotoDigits = (this.gotoDigits ?? '') + String(d)
      if (this.gotoDigits.length === 2) {
        const n = Number.parseInt(this.gotoDigits, 10)
        this.gotoDigits = null
        if (n > this.program.length) {
          this.fail(4)
          return false
        }
        const purpose = this.lineAction
        this.lineAction = 0
        if (purpose >= 2) return this.solveOrIntegrate(purpose, n)
        if (this.gotoIsCall) this.returns.push(this.pc)
        this.pc = n
      }
      return true
    }
    if (CalculatorSci.isDotId(id) && this.gotoDigits === '') return true
    this.gotoDigits = null
    return false
  }

  private keyTest(id: string): boolean {
    if (CalculatorSci.isDotId(id) && this.testDigits === '') {
      this.testDigits = '.'
      return true
    }
    const d = CalculatorSci.digitOfId(id)
    if (d === null) {
      this.testDigits = null
      return false
    }
    const code = this.testDigits === '.' ? 10 + d : d
    this.testDigits = null
    if (code > 11) return false
    this.endEntryForProgram()
    return true // in run mode the test has no visible effect
  }

  private condition(code: number): boolean {
    switch (code) {
      case 0: return this.x !== 0
      case 1: return this.x > 0
      case 2: return this.x < 0
      case 3: return this.x >= 0
      case 4: return this.x <= 0
      case 5: return this.x === 0
      case 6: return this.x !== this.y
      case 7: return this.x > this.y
      case 8: return this.x < this.y
      case 9: return this.x >= this.y
      case 10: return this.x <= this.y
      default: return this.x === this.y
    }
  }

  /** Skips the next line, with any lines holding its operands (register number, line number, digits). */
  private skipLine(): void {
    if (this.pc >= this.program.length) return
    const line = this.program[this.pc]!
    this.pc += 1
    const plain = keySpec(line.id)?.plain
    if (line.prefix === 'none' && (plain === 'sto' || plain === 'rcl')) {
      let j = this.pc
      const isOp = (id: string) => {
        const a = keySpec(id)?.plain
        return a === 'add' || a === 'sub' || a === 'mul' || a === 'div'
      }
      if (j < this.program.length && isOp(this.program[j]!.id)) j += 1
      if (j < this.program.length && CalculatorSci.isDotId(this.program[j]!.id)) j += 1
      this.pc = Math.min(j + 1, this.program.length)
    } else if (line.prefix === 'none' && (line.id === GTO || line.id === GSB)) {
      this.pc = Math.min(this.pc + 2, this.program.length)
    } else if (line.prefix === 'f' && plain !== undefined && digitOfAction(plain) !== null && digitOfAction(plain)! >= 7) {
      this.pc = Math.min(this.pc + 1, this.program.length) // FIX, SCI, ENG take a digit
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
    const { prefix, id } = line
    if (prefix === 'none' && id === RS) {
      this.running = false
    } else if (prefix === 'none' && (id === GTO || id === GSB)) {
      const a = this.pc < this.program.length ? CalculatorSci.digitOfId(this.program[this.pc]!.id) : null
      const b = this.pc + 1 < this.program.length ? CalculatorSci.digitOfId(this.program[this.pc + 1]!.id) : null
      if (!(this.pc + 1 < this.program.length) || a === null || b === null || a * 10 + b > this.program.length) {
        this.running = false
        this.fail(4)
        return
      }
      if (id === GSB) this.returns.push(this.pc + 2)
      this.pc = a * 10 + b
    } else if (prefix === 'g' && id === GSB) { // RTN
      const back = this.returns.pop()
      if (back !== undefined) {
        this.pc = back
      } else {
        this.running = false
        this.pc = 0
      }
    } else if (prefix === 'g' && id === SWAP_KEY) { // TEST: skip the next line if false
      if (!(this.pc < this.program.length)) {
        this.running = false
        return
      }
      let code: number
      let used = 1
      const here = this.program[this.pc]!.id
      if (CalculatorSci.isDotId(here)) {
        const d = this.pc + 1 < this.program.length ? CalculatorSci.digitOfId(this.program[this.pc + 1]!.id) : null
        if (d === null) {
          this.running = false
          this.fail(4)
          return
        }
        code = 10 + d
        used = 2
      } else {
        const d = CalculatorSci.digitOfId(here)
        if (d === null) {
          this.running = false
          this.fail(4)
          return
        }
        code = d
      }
      this.pc += used
      this.endEntryForProgram()
      if (code > 11 || !this.condition(code)) this.skipLine()
    } else if (id === SST || (prefix === 'f' && id === RS)) {
      // nothing
    } else {
      this.prefix = prefix
      if (!this.dispatchKey(id)) this.running = false
      if (this.error !== null) this.running = false
    }
  }

  // ---- SOLVE and integration

  /**
   * Runs the subroutine that starts after line `line` with `value` in X, and returns X when it reaches RTN.
   * The stack, program pointer and run state are restored afterwards.
   */
  evalLine(line: number, value: number): number | null {
    const saved = {
      x: this.x, y: this.y, z: this.z, t: this.t, sx: this.sx, sy: this.sy, sz: this.sz, st: this.st, sLast: this.sLast,
      lastXValue: this.lastXValue, pc: this.pc, running: this.running, returns: [...this.returns],
      liftEnabled: this.liftEnabled, entry: this.entry, prefix: this.prefix,
    }
    this.running = true
    this.returns = []
    this.pc = line
    this.entry = null
    this.prefix = 'none'
    this.x = value
    this.sx = emptySlot()
    this.liftEnabled = true
    let steps = 0
    while (this.running && this.error === null && steps < 20_000) {
      this.executeNext()
      steps += 1
    }
    const finished = !this.running && this.error === null
    const result = this.x
    Object.assign(this, saved)
    this.running = false
    this.error = null
    return finished ? result : null
  }

  private solveOrIntegrate(purpose: number, line: number): boolean {
    if (line > this.program.length) {
      this.fail(4)
      return false
    }
    return purpose === 2 ? this.solveRoot(line) : this.integrate(line)
  }

  /** f SOLVE: two guesses in Y and X; finds a root of the subroutine. X gets the root, Y the previous estimate and Z the function's value there. */
  private solveRoot(line: number): boolean {
    let a = this.y
    let b = this.x
    let fa = this.evalLine(line, a)
    let fb = this.evalLine(line, b)
    if (fa === null || fb === null) {
      this.fail(8)
      return false
    }
    if (a === b) {
      b = a + (a === 0 ? 1 : Math.abs(a) * 0.01)
      const v = this.evalLine(line, b)
      if (v === null) {
        this.fail(8)
        return false
      }
      fb = v
    }
    let tries = 0
    while (fa !== 0 && fb !== 0 && negative(fa) === negative(fb) && tries < 80) {
      // No sign change yet: take secant steps, widening if the function is flat.
      let next = fb === fa ? b + (b - a) * 2 + 1 : b - (fb * (b - a)) / (fb - fa)
      if (!Number.isFinite(next) || Math.abs(next) > 1e99) {
        this.fail(8)
        return false
      }
      if (tries > 20) next = b + (b - a) * 2
      const fn = this.evalLine(line, next)
      if (fn === null) {
        this.fail(8)
        return false
      }
      a = b; fa = fb; b = next; fb = fn
      tries += 1
    }
    if (negative(fa) === negative(fb) && fa !== 0 && fb !== 0) {
      this.fail(8)
      return false
    }
    let lo = a
    let hi = b
    let flo = fa
    let root = fa === 0 ? a : fb === 0 ? b : (a + b) / 2
    let previous = fa === 0 ? b : a
    if (fa !== 0 && fb !== 0) {
      for (let k = 0; k < 120; k++) {
        const mid = (lo + hi) / 2
        const fm = this.evalLine(line, mid)
        if (fm === null) {
          this.fail(8)
          return false
        }
        root = mid
        if (fm === 0 || lo === mid || hi === mid) break
        previous = negative(flo) === negative(fm) ? lo : hi
        if (negative(flo) === negative(fm)) {
          lo = mid
          flo = fm
        } else hi = mid
      }
      root = round10(root)
    }
    const atRoot = this.evalLine(line, root) ?? 0
    this.y = round10(previous)
    this.z = round10(atRoot)
    this.sy = emptySlot()
    this.sz = emptySlot()
    return this.setX(root)
  }

  /** f ∫xy: integrates the subroutine from the limit in Y to the limit in X (Romberg). X gets the integral and Y an estimate of its uncertainty. */
  private integrate(line: number): boolean {
    const a = this.y
    const b = this.x
    const fa = this.evalLine(line, a)
    const fb = this.evalLine(line, b)
    if (fa === null || fb === null) {
      this.fail(8)
      return false
    }
    const table: number[][] = [[((b - a) / 2) * (fa + fb)]]
    let intervals = 1
    let err = Infinity
    for (let k = 1; k <= 12; k++) {
      intervals *= 2
      const h = (b - a) / intervals
      let sum = 0
      for (let j = 1; j < intervals; j += 2) {
        const v = this.evalLine(line, a + j * h)
        if (v === null) {
          this.fail(8)
          return false
        }
        sum += v
      }
      const row = [table[k - 1]![0]! / 2 + h * sum]
      let factor = 4.0
      for (let m = 1; m <= k; m++) {
        row.push((factor * row[m - 1]! - table[k - 1]![m - 1]!) / (factor - 1))
        factor *= 4
      }
      table.push(row)
      err = Math.abs(row[k]! - table[k - 1]![k - 1]!)
      if (k >= 3 && err <= 1e-10 * Math.max(Math.abs(row[k]!), 1e-10)) break
    }
    const last = table[table.length - 1]!
    const value = last[last.length - 1] ?? 0
    this.y = round10(err)
    this.sy = emptySlot()
    return this.setX(value)
  }

  // ---- Display

  get lcd(): LcdSci {
    const lcd = blankLcd()
    if (!this.isOn) return lcd
    lcd.f = this.prefix === 'f'
    lcd.g = this.prefix === 'g'
    lcd.prgm = this.programMode
    if (this.running) {
      ;[...'Running'].forEach((c, k) => { lcd.cells[2 + k]!.char = c })
      return lcd
    }
    if (this.programMode) return this.programLine(lcd)
    if (this.error !== null) {
      ;[...`Error ${this.error}`].forEach((c, k) => {
        if (2 + k < 11) lcd.cells[2 + k]!.char = c
      })
      return lcd
    }
    lcd.carry = this.complexMode
    if (this.entry) return CalculatorSci.layoutEntry(this.entry, lcd)
    if (this.sx.matrix !== null) return matrixDescriptorLcd(this, this.sx.matrix, lcd)
    return CalculatorSci.layoutNumber(this.x, this.mode, this.digits, lcd)
  }

  /** Plain-text rendering of the display, for tests. */
  get displayText(): string {
    if (!this.isOn) return ''
    if (this.error !== null) return `Error ${this.error}`
    let s = ''
    const cells = this.lcd.cells
    cells.forEach((cell, index) => {
      if (cell.char === ' ') {
        if (index === 8 && cells[7]!.char !== ' ' && cells[9]!.char !== ' ') s += ' '
        return
      }
      s += cell.char
      if (cell.dot) s += '.'
    })
    return s
  }

  private programLine(base: LcdSci): LcdSci {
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
    codes.push(CalculatorSci.keyCode(line.id))
    put(codes.join(' '), codes.length === 2 ? 6 : 9)
    return lcd
  }

  static keyCode(id: string): string {
    const d = CalculatorSci.digitOfId(id)
    if (d !== null) return String(d).padStart(2, '0')
    const spec = keySpec(id)
    if (!spec) return '--'
    return `${spec.row + 1}${spec.col === 9 ? 0 : spec.col + 1}`
  }

  private static place(integer: string, fraction: string | null, last: number, lcd: LcdSci): void {
    const all = [...integer, ...(fraction ?? '')]
    const start = last - all.length + 1
    all.forEach((c, k) => {
      const index = start + k
      if (index < 1) return
      lcd.cells[index]!.char = c
      if (k === integer.length - 1 && fraction !== null) lcd.cells[index]!.dot = true
    })
  }

  private static layoutEntry(entry: Entry, base: LcdSci): LcdSci {
    const lcd = base
    const parts = entry.mantissa.split('.')
    const integer = parts[0] ?? '0'
    const fraction: string | null = entry.mantissa.includes('.') ? (parts[1] ?? '') : null
    if (entry.exponent !== null) {
      CalculatorSci.place(integer, fraction, 7, lcd)
      if (entry.exponentNegative) lcd.cells[8]!.char = '-'
      const padded = '0'.repeat(2 - entry.exponent.length) + entry.exponent
      lcd.cells[9]!.char = padded[0]!
      lcd.cells[10]!.char = padded[padded.length - 1]!
    } else {
      CalculatorSci.place(integer, fraction, 10, lcd)
    }
    if (entry.negative) lcd.cells[0]!.char = '-'
    return lcd
  }

  private static layoutNumber(v: number, mode: DisplayMode, digits: number, base: LcdSci): LcdSci {
    const lcd = base
    if (v < 0) lcd.cells[0]!.char = '-'
    if (mode === 'fix') {
      const { integer, fraction } = fixedDigits(v, digits)
      if (integer.length + fraction.length <= 10) {
        CalculatorSci.place(integer, fraction, 10, lcd)
        if (digits === 0) lcd.cells[10]!.dot = true
        return lcd
      }
    }
    // Scientific or engineering: mantissa up to seven digits, then sign and two-digit exponent.
    const a = Math.abs(v)
    const places = Math.min(digits, 6)
    let exponent = 0
    let mantissa = 0
    if (a !== 0) {
      const [m = '0', e = '0'] = toExp(a, mode === 'fix' ? 6 : places).split('e')
      mantissa = Number(m)
      exponent = Number(e)
    }
    let decimals = mode === 'fix' ? 6 : places
    if (mode === 'eng' && a !== 0) {
      const shift = ((exponent % 3) + 3) % 3
      exponent -= shift
      mantissa *= Math.pow(10, shift)
      decimals = Math.max(0, places - shift)
    }
    const body = mantissa.toFixed(decimals)
    const parts = body.split('.')
    CalculatorSci.place(parts[0]!, parts.length > 1 ? parts[1]! : null, 7, lcd)
    if (exponent < 0) lcd.cells[8]!.char = '-'
    const e = String(Math.abs(exponent)).padStart(2, '0')
    lcd.cells[9]!.char = e[0]!
    lcd.cells[10]!.char = e[e.length - 1]!
    return lcd
  }
}

export { KEYS_SCI }
