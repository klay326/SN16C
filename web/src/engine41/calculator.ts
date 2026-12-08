// HP-41 engine: a line-by-line port of HP41/Engine41.swift, Functions41.swift, Program41.swift and
// Keys41.swift. Numbers are doubles rounded to ten significant digits after every operation.

import { BY_ID, type Key41Spec } from './layout'
import { ALL_MODULES, moduleFunction } from './modules'
import { decompose, pad, parseDouble, r10, roundHalfAway } from './numbers'
import {
  Angle41, argKindOf, type Catalog41, digitCount, Err41, type DisplayFormat41, type Instr41, instr, instrBytes,
  isLocalLabel, label, type Lcd41, lcdCells, listing, MODEL_INFO, type Model41, type Operand, type Prompt41,
  prompt41, promptText, type Reg41, reg, reg41,
} from './types'

export { r10 }

type Ref = { k: 'data'; n: number } | { k: 'stack'; c: string }
export type EntryKey = { k: 'digit'; d: string } | { k: 'point' } | { k: 'eex' }

interface Sums { sx: number; sxx: number; sy: number; syy: number; sxy: number; n: number }

/** Names the machine knows without a module. */
export const CORE_FUNCTIONS: ReadonlySet<string> = new Set([
  '+', '-', '×', '÷', '1/X', 'SQRT', 'X^2', 'Y^X', 'LOG', '10^X', 'LN', 'E^X', 'E^X-1', 'LN1+X',
  'ABS', 'INT', 'FRC', 'SIGN', 'MOD', '%', '%CH', 'CHS', 'PI', 'SIN', 'COS', 'TAN', 'ASIN', 'ACOS',
  'ATAN', 'P-R', 'R-P', 'HMS', 'HR', 'HMS+', 'HMS-', 'D-R', 'R-D', 'OCT', 'DEC', 'FACT', 'RND',
  'STO', 'RCL', 'ST+', 'ST-', 'ST*', 'ST/', 'X<>Y', 'X<>', 'RDN', 'R^', 'ENTER↑', 'CLX', 'CLST',
  'CLRG', 'CLΣ', 'Σ+', 'Σ-', 'MEAN', 'SDEV', 'ΣREG', 'LASTX', 'DEG', 'RAD', 'GRAD', 'FIX', 'SCI',
  'ENG', 'SF', 'CF', 'FS?', 'FS?C', 'FC?', 'FC?C', 'X=Y?', 'X≠Y?', 'X<Y?', 'X≤Y?', 'X>Y?', 'X≥Y?',
  'X=0?', 'X≠0?', 'X<0?', 'X≤0?', 'X>0?', 'X≥0?', 'ISG', 'DSE', 'LBL', 'GTO', 'XEQ', 'RTN', 'STOP',
  'END', 'PSE', 'BEEP', 'TONE', 'SIZE', 'VIEW', 'AVIEW', 'PROMPT', 'ASTO', 'ARCL', 'AON', 'AOFF',
  'CLA', 'CLD', 'DEL', 'CLP', '#', '"', 'NOP',
])

const isDigitChar = (s: string) => /^\p{N}$/u.test(s)
const chars = (s: string): string[] => [...s]
const suffix = (s: string, n: number): string => chars(s).slice(-n).join('')
const prefix = (s: string, n: number): string => chars(s).slice(0, n).join('')

export class Calculator41 {
  model: Model41
  x = 0
  y = 0
  z = 0
  t = 0
  lastX = 0
  regs: Reg41[] = []
  flags: boolean[] = new Array<boolean>(56).fill(false)
  alpha = ''
  format: DisplayFormat41 = 'fix'
  digits = 4
  angle: Angle41 = 'deg'
  sigmaReg = 11
  modules: string[]

  /** Where the next digit goes: null when not typing a number. */
  entry: string | null = null
  /** False after ENTER↑ and CLX: the next number replaces X instead of lifting the stack. */
  stackLift = true
  shift = false
  message: string | null = null
  prompt: Prompt41 | null = null

  prgm = false
  alphaMode = false
  program: Instr41[] = []
  pc = 0
  returns: number[] = []
  running = false
  pausing = false
  progEntry: string | null = null
  progText: string | null = null
  /** Set by BEEP and TONE; the model plays the sound and clears it. */
  beep = false
  /** USER-mode key assignments: key id (with an `s` prefix for the shifted position) to a function or label. */
  assignments: Record<string, string> = {}
  /** A name waiting for the key it is to be assigned to. */
  assigning: string | null = null
  catalog: Catalog41 | null = null
  /** The outcome of the last test function; a false one skips the next program line. */
  testResult: boolean | null = null

  constructor(model: Model41 = 'cv41') {
    this.model = model
    this.modules = [...MODEL_INFO[model].builtInModules]
    this.regs = Array.from({ length: 20 }, () => reg41())
    this.flags[28] = true
    this.flags[29] = true
  }

  /** Rebuilds a calculator from its saved JSON, ignoring anything malformed. */
  static fromJSON(data: Record<string, unknown>): Calculator41 {
    const model = data.model as Model41
    if (!(model in MODEL_INFO)) throw new Error('bad model')
    const c = new Calculator41(model)
    Object.assign(c, data)
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
    for (const f of ['x', 'y', 'z', 't', 'lastX'] as const) c[f] = num(c[f])
    c.regs = (Array.isArray(c.regs) ? c.regs : []).map((r) => reg41(num(r?.n), typeof r?.s === 'string' ? r.s : null))
    if (!Array.isArray(c.flags) || c.flags.length !== 56) c.flags = new Array<boolean>(56).fill(false)
    return c
  }

  get totalRegisters(): number {
    return MODEL_INFO[this.model].totalRegisters
  }

  get userMode(): boolean {
    return this.flags[27]!
  }
  set userMode(v: boolean) {
    this.flags[27] = v
  }

  // MARK: Numbers

  static r10(v: number): number {
    return r10(v)
  }

  /** Checks a result for the machine's range and domain limits. */
  checked(v: number): number {
    if (Number.isNaN(v)) throw new Err41('data')
    if (!Number.isFinite(v) || Math.abs(v) >= 1e100) {
      if (this.flags[24]) return v < 0 ? -9.999999999e99 : 9.999999999e99
      throw new Err41('outOfRange')
    }
    return r10(v)
  }

  // MARK: Stack

  lift(): void {
    this.t = this.z
    this.z = this.y
    this.y = this.x
  }

  /** Puts a new number in X, lifting the stack unless lift is disabled. */
  push(v: number): void {
    if (this.stackLift) this.lift()
    this.x = v
    this.stackLift = true
  }

  setX(v: number): void {
    this.x = v
    this.stackLift = true
  }

  binary(f: (a: number, b: number) => number): void {
    const r = this.checked(f(this.y, this.x))
    this.lastX = this.x
    this.x = r
    this.y = this.z
    this.z = this.t
    this.stackLift = true
  }

  unary(f: (v: number) => number): void {
    const r = this.checked(f(this.x))
    this.lastX = this.x
    this.x = r
    this.stackLift = true
  }

  // MARK: Registers

  resolve(op: Operand | null): Ref {
    if (op) {
      switch (op.k) {
        case 'reg': return this.dataRef(op.n)
        case 'st': return { k: 'stack', c: op.s[0] ?? 'X' }
        case 'ind': {
          const r = this.readRef(this.dataRef(op.n))
          if (r.s !== null) throw new Err41('alphaData')
          return this.dataRef(Math.trunc(Math.abs(r.n)))
        }
        case 'indSt': {
          const r = this.readRef({ k: 'stack', c: op.s[0] ?? 'X' })
          return this.dataRef(Math.trunc(Math.abs(r.n)))
        }
      }
    }
    throw new Err41('nonexistent')
  }

  dataRef(n: number): Ref {
    if (!(n >= 0 && n < this.regs.length)) throw new Err41('nonexistent')
    return { k: 'data', n }
  }

  readRef(ref: Ref): Reg41 {
    if (ref.k === 'data') return { ...this.regs[ref.n]! }
    switch (ref.c) {
      case 'X': return reg41(this.x)
      case 'Y': return reg41(this.y)
      case 'Z': return reg41(this.z)
      case 'T': return reg41(this.t)
      case 'L': return reg41(this.lastX)
      default: throw new Err41('nonexistent')
    }
  }

  writeRef(ref: Ref, value: Reg41): void {
    if (ref.k === 'data') {
      this.regs[ref.n] = { ...value }
      return
    }
    if (value.s !== null) throw new Err41('alphaData')
    switch (ref.c) {
      case 'X': this.x = value.n; break
      case 'Y': this.y = value.n; break
      case 'Z': this.z = value.n; break
      case 'T': this.t = value.n; break
      case 'L': this.lastX = value.n; break
      default: throw new Err41('nonexistent')
    }
  }

  resize(size: number): void {
    if (!(size >= 0 && size <= this.totalRegisters - this.programRegisters)) throw new Err41('noRoom')
    if (size > this.regs.length) {
      const add = size - this.regs.length
      for (let i = 0; i < add; i++) this.regs.push(reg41())
    } else {
      this.regs.length = size
    }
  }

  /** Registers the program takes, at about seven bytes each. */
  get programRegisters(): number {
    let bytes = 0
    for (const line of this.program) bytes += instrBytes(line)
    return Math.floor((bytes + 6) / 7)
  }

  // MARK: Number entry

  /** Ends digit entry; X takes the typed value. */
  finishEntry(): void {
    if (this.entry === null) return
    const e = this.entry
    this.entry = null
    this.x = r10(Calculator41.parse(e))
    this.stackLift = true
  }

  static parse(e: string): number {
    let s = e
    if (s.endsWith('E')) s = s.slice(0, -1)
    if (s.endsWith('E-')) s = s.slice(0, -2)
    if (s.startsWith('.')) s = '0' + s
    if (s.startsWith('-.')) s = '-0' + s.slice(1)
    return parseDouble(s) ?? 0
  }

  /** Applies one key to a number being typed. Returns the new text, or the old if the key does nothing. */
  static editEntry(old: string | null, key: EntryKey): string {
    let e = old ?? ''
    const hasE = e.includes('E')
    switch (key.k) {
      case 'digit': {
        if (hasE) {
          // Exponent: two digits at most; a third pushes the first out.
          const i = e.indexOf('E')
          const mant = e.slice(0, i)
          let exp = e.slice(i + 1)
          const sign = exp.startsWith('-') ? '-' : ''
          exp = exp.replace(/^-+/, '')
          exp += key.d
          if (exp.length > 2) exp = exp.slice(1)
          return mant + 'E' + sign + exp
        }
        if ([...e].filter(isDigitChar).length >= 10) return e
        if (e === '0' || e === '-0') e = e.slice(0, -1)
        e += key.d
        return e
      }
      case 'point':
        if (e.includes('.') || hasE) return e
        if (e === '' || e === '-') e += '0'
        return e + '.'
      case 'eex':
        if (hasE) return e
        if (e === '') e = '1'
        return e + 'E'
    }
  }

  static flipSign(e: string): string {
    const i = e.indexOf('E')
    if (i >= 0) {
      const mant = e.slice(0, i)
      const exp = e.slice(i + 1)
      return mant + 'E' + (exp.startsWith('-') ? exp.slice(1) : '-' + exp)
    }
    return e.startsWith('-') ? e.slice(1) : '-' + e
  }

  typeKey(key: EntryKey): void {
    if (this.entry === null) {
      if (this.stackLift) this.lift()
      this.x = 0
    }
    this.entry = Calculator41.editEntry(this.entry, key)
    this.x = Calculator41.parse(this.entry)
  }

  typeChs(): void {
    if (this.entry === null) {
      this.x = -this.x
      return
    }
    this.entry = Calculator41.flipSign(this.entry)
    this.x = Calculator41.parse(this.entry)
  }

  /** ← while typing deletes one character; otherwise it clears X. */
  backspace(): void {
    if (this.entry !== null) {
      const e = this.entry.slice(0, -1)
      if (e === '' || e === '-') {
        this.entry = null
        this.x = 0
        this.stackLift = false
      } else {
        this.entry = e
        this.x = Calculator41.parse(e)
      }
    } else {
      this.x = 0
      this.stackLift = false
    }
  }

  // MARK: Display formatting

  static group(intDigits: string, on: boolean, comma: boolean): string {
    if (!on || intDigits.length <= 3) return intDigits
    const sep = comma ? '.' : ','
    let out = ''
    for (let i = 0; i < intDigits.length; i++) {
      if (i > 0 && (intDigits.length - i) % 3 === 0) out += sep
      out += intDigits[i]
    }
    return out
  }

  /** Rounds a digit string half-up to `count` digits; may carry into a new leading digit. */
  private static roundDigits(ds: number[], count: number): { digits: number[]; carried: boolean } {
    if (count >= ds.length) return { digits: [...ds, ...new Array<number>(count - ds.length).fill(0)], carried: false }
    const out = ds.slice(0, Math.max(count, 0))
    const up = ds[count]! >= 5
    if (up) {
      let i = out.length - 1
      while (i >= 0) {
        if (out[i] === 9) {
          out[i] = 0
          i -= 1
        } else {
          out[i] = out[i]! + 1
          break
        }
      }
      if (i < 0) return { digits: [1, ...out], carried: true }
    }
    return { digits: out, carried: false }
  }

  /** The display text for a number: the 41's FIX, SCI and ENG formats. */
  static format(v: number, fmt: DisplayFormat41, n: number, grouping = true, commaRadix = false): string {
    const point = commaRadix ? ',' : '.'
    const sign = v < 0 ? '-' : ''
    if (fmt === 'fix') {
      if (v === 0) return '0' + (n > 0 ? point + '0'.repeat(n) : point)
      const { digits: ds, exp: e0 } = decompose(v)
      if (e0 >= 10) return Calculator41.sci(v, Math.min(n, 7), false, point)
      // Ten digits is all the display holds, so fewer decimals show beside a big integer part.
      const decimals = Math.min(n, Math.max(10 - Math.max(e0 + 1, 1), 0))
      const k = e0 + 1 + decimals
      let e = e0
      let digs: number[] = []
      if (k === 0) {
        if (ds[0]! >= 5) {
          digs = [1]
          e = -decimals
        }
      } else if (k > 0) {
        const r = Calculator41.roundDigits(ds, k)
        digs = r.digits
        if (r.carried) e += 1
      }
      if (e >= 10) return Calculator41.sci(v, Math.min(n, 7), false, point)
      let intPart = '0'
      let frac = ''
      if (digs.length > 0) {
        if (e >= 0) {
          intPart = digs.slice(0, e + 1).join('')
          frac = digs.slice(e + 1).join('')
        } else {
          frac = '0'.repeat(-e - 1) + digs.join('')
        }
      }
      while (frac.length < decimals) frac += '0'
      frac = frac.slice(0, decimals)
      let out = (digs.length === 0 ? '' : sign) + Calculator41.group(intPart, grouping, commaRadix)
      if (decimals > 0) out += point + frac
      else if (n === 0) out += point
      return out
    }
    return Calculator41.sci(v, Math.min(n, 7), fmt === 'eng', point)
  }

  /** Mantissa and a three-cell exponent: "1.2346 05", "1.2346-05". At most seven decimals fit. */
  private static sci(v: number, n: number, eng: boolean, point: string): string {
    const sign = v < 0 ? '-' : ''
    if (v === 0) return '0' + (n > 0 ? point + '0'.repeat(n) : '') + ' 00'
    const d = decompose(v)
    let exp = d.exp
    const r = Calculator41.roundDigits(d.digits, n + 1)
    let ds = r.digits
    if (r.carried) {
      exp += 1
      ds = ds.slice(0, n + 1)
    }
    let lead = 1
    if (eng) {
      const e3 = Math.floor(exp / 3) * 3
      lead = exp - e3 + 1
      exp = e3
    }
    let digitsText = ds.join('')
    while (digitsText.length < lead) digitsText += '0'
    const intPart = digitsText.slice(0, lead)
    const frac = digitsText.slice(lead)
    let mant = sign + intPart
    if (frac !== '') mant += point + frac
    else if (n === 0 && !eng) mant += point
    const es = exp < 0 ? '-' : ' '
    return mant + es + pad(Math.abs(exp), 2)
  }

  display(v: number): string {
    return Calculator41.format(v, this.format, this.digits, this.flags[29]!, !this.flags[28])
  }

  /** How digits being typed look: the exponent shows in its own three cells. */
  static entryText(e: string): string {
    const i = e.indexOf('E')
    if (i < 0) return e
    const mant = e.slice(0, i)
    let exp = e.slice(i + 1)
    const neg = exp.startsWith('-')
    exp = exp.replace(/^-+/, '')
    while (exp.length < 2) exp = '0' + exp
    return mant + (neg ? '-' : ' ') + exp
  }

  /** The text shown, before it is cut into cells. */
  get displayText(): string {
    if (this.message !== null) return this.message
    if (this.catalog) {
      const items = this.catalogItems(this.catalog.kind)
      if (this.catalog.index < items.length) {
        return this.catalog.kind === 1 ? '"' + items[this.catalog.index]! : items[this.catalog.index]!
      }
      return `CAT ${this.catalog.kind} EMPTY`
    }
    if (this.assigning !== null) return `ASN ${this.assigning}`
    if (this.prompt) return promptText(this.prompt)
    if (this.prgm) {
      if (this.progEntry !== null) return Calculator41.entryText(this.progEntry) + '_'
      if (this.progText !== null && this.alphaMode) return '"' + this.progText + '_'
      if (this.pc === 0 || this.program.length === 0) {
        return '00 REG ' + pad(Math.max(this.totalRegisters - this.regs.length - this.programRegisters, 0), 2)
      }
      const line = this.program[Math.min(this.pc, this.program.length) - 1]!
      return pad(this.pc, 2) + ' ' + listing(line)
    }
    if (this.alphaMode) return suffix(this.alpha, 11) + '_'
    if (this.entry !== null) return Calculator41.entryText(this.entry) + '_'
    return this.display(this.x)
  }

  get lcd(): Lcd41 {
    return {
      cells: lcdCells(this.displayText),
      user: this.userMode,
      prgm: this.prgm,
      alpha: this.alphaMode,
      shift: this.shift,
      rad: this.angle === 'rad',
      grad: this.angle === 'grad',
      flags: [0, 1, 2, 3, 4].map((i) => this.flags[i]!),
    }
  }

  // MARK: Functions

  /** True when a program line using this function can be keyed in on this machine. */
  knows(name: string): boolean {
    return CORE_FUNCTIONS.has(name) || moduleFunction(name, this.modules) !== null
  }

  static toRad(angle: Angle41, v: number): number {
    switch (angle) {
      case 'deg': return (v * Math.PI) / 180
      case 'rad': return v
      case 'grad': return (v * Math.PI) / 200
    }
  }

  static fromRad(angle: Angle41, v: number): number {
    switch (angle) {
      case 'deg': return (v * 180) / Math.PI
      case 'rad': return v
      case 'grad': return (v * 200) / Math.PI
    }
  }

  appendAlpha(text: string): void {
    this.alpha = suffix(this.alpha + text, 24)
  }

  /** RND: the value as the display shows it. */
  static roundDisplayed(v: number, fmt: DisplayFormat41, n: number): number {
    const text = Calculator41.format(v, fmt, n, false)
    if (fmt === 'fix' && Math.abs(v) < 1e10) return parseDouble(text) ?? v
    // Scientific text: mantissa, then a space or minus and two exponent digits.
    const mant = text.slice(0, -3)
    const expText = text.slice(-3).replace(/ /g, '')
    return parseDouble(mant + 'E' + expText) ?? v
  }

  static hmsToHours(v: number): number {
    const sign = v < 0 ? -1 : 1
    const a = Math.abs(v)
    const h = Math.trunc(a)
    const rest = r10((a - h) * 100)
    const m = Math.trunc(rest)
    const s = r10((rest - m) * 100)
    return sign * (h + m / 60 + s / 3600)
  }

  static hoursToHMS(v: number): number {
    const sign = v < 0 ? -1 : 1
    const a = Math.abs(v)
    let h = Math.trunc(a)
    const mFull = (a - h) * 60
    let m = Math.trunc(r10(mFull))
    let s = r10((mFull - m) * 60)
    if (s >= 60 - 1e-9) {
      s = 0
      m += 1
    }
    if (m >= 60) {
      m -= 60
      h += 1
    }
    return sign * r10(h + m / 100 + s / 10000)
  }

  /** Steps an ISG/DSE control number ccccccc.fffii; returns the new value and whether to skip. */
  static stepControl(v: number, up: boolean): [number, boolean] {
    const c = Math.trunc(v)
    const frac = Math.abs(v - c)
    const packed = roundHalfAway(frac * 100000)
    const final = Math.trunc(packed / 100)
    let inc = packed % 100
    if (inc === 0) inc = 1
    const nc = up ? c + inc : c - inc
    const nv = nc >= 0 && !(v < 0 && nc === 0) ? nc + frac : nc - frac
    const skip = up ? nc > final : nc <= final
    return [r10(nv), skip]
  }

  sigmaSums(): Sums {
    if (!(this.sigmaReg + 5 < this.regs.length)) throw new Err41('nonexistent')
    const r = this.regs.slice(this.sigmaReg, this.sigmaReg + 6).map((q) => q.n)
    return { sx: r[0]!, sxx: r[1]!, sy: r[2]!, syy: r[3]!, sxy: r[4]!, n: r[5]! }
  }

  clearSigma(): void {
    if (!(this.sigmaReg + 5 < this.regs.length)) throw new Err41('nonexistent')
    for (let i = 0; i < 6; i++) this.regs[this.sigmaReg + i] = reg41()
  }

  sigma(sign: number): void {
    const s = this.sigmaSums()
    s.sx += sign * this.x
    s.sxx += sign * this.x * this.x
    s.sy += sign * this.y
    s.syy += sign * this.y * this.y
    s.sxy += sign * this.x * this.y
    s.n += sign
    const vals = [s.sx, s.sxx, s.sy, s.syy, s.sxy, s.n]
    vals.forEach((v, i) => {
      this.regs[this.sigmaReg + i] = reg41(this.checked(v))
    })
    this.lastX = this.x
    this.x = s.n
    this.stackLift = false
  }

  private static regNeeded(arg: Operand | null): number {
    if (arg && arg.k === 'reg') return arg.n
    throw new Err41('nonexistent')
  }

  /** Runs one function. Typing a number ends here too: any function ends digit entry first. */
  execute(name: string, arg: Operand | null = null): void {
    if (name !== '#') this.finishEntry()
    this.testResult = null
    const ang = this.angle
    const fmt = this.format
    const dg = this.digits
    const tr = (v: number) => Calculator41.toRad(ang, v)
    const fr = (v: number) => Calculator41.fromRad(ang, v)
    switch (name) {
      // Arithmetic
      case '+': this.binary((a, b) => a + b); break
      case '-': this.binary((a, b) => a - b); break
      case '×': this.binary((a, b) => a * b); break
      case '÷': this.binary((a, b) => {
        if (b === 0) throw new Err41('data')
        return a / b
      }); break
      case 'Y^X': this.binary((a, b) => {
        if (a === 0 && b <= 0) throw new Err41('data')
        if (a < 0 && b !== roundHalfAway(b)) throw new Err41('data')
        return Math.pow(a, b)
      }); break
      case '1/X': this.unary((v) => {
        if (v === 0) throw new Err41('data')
        return 1 / v
      }); break
      case 'SQRT': this.unary((v) => {
        if (v < 0) throw new Err41('data')
        return Math.sqrt(v)
      }); break
      case 'X^2': this.unary((v) => v * v); break
      case 'LOG': this.unary((v) => {
        if (v <= 0) throw new Err41('data')
        return Math.log10(v)
      }); break
      case 'LN': this.unary((v) => {
        if (v <= 0) throw new Err41('data')
        return Math.log(v)
      }); break
      case '10^X': this.unary((v) => Math.pow(10, v)); break
      case 'E^X': this.unary((v) => Math.exp(v)); break
      case 'E^X-1': this.unary((v) => Math.expm1(v)); break
      case 'LN1+X': this.unary((v) => {
        if (v <= -1) throw new Err41('data')
        return Math.log1p(v)
      }); break
      case 'ABS': this.unary((v) => Math.abs(v)); break
      case 'INT': this.unary((v) => Math.trunc(v)); break
      case 'FRC': this.unary((v) => v - Math.trunc(v)); break
      case 'SIGN': this.unary((v) => (v >= 0 ? 1 : -1)); break
      case 'MOD': this.binary((a, b) => {
        if (b === 0) throw new Err41('data')
        return a - b * Math.floor(a / b)
      }); break
      case '%': {
        const r = this.checked((this.y * this.x) / 100)
        this.lastX = this.x
        this.x = r
        this.stackLift = true
        break
      }
      case '%CH': {
        if (this.y === 0) throw new Err41('data')
        const r = this.checked(((this.x - this.y) / this.y) * 100)
        this.lastX = this.x
        this.x = r
        this.stackLift = true
        break
      }
      case 'CHS': this.x = -this.x; break
      case 'PI': this.push(r10(Math.PI)); break
      case 'FACT': this.unary((v) => {
        if (!(v >= 0 && v === Math.trunc(v) && v <= 69)) throw new Err41('data')
        let p = 1
        for (let i = 1; i <= Math.max(Math.trunc(v), 1); i++) p *= i
        return p
      }); break
      case 'RND': this.unary((v) => Calculator41.roundDisplayed(v, fmt, dg)); break
      // Trigonometry
      case 'SIN': this.unary((v) => Math.sin(tr(v))); break
      case 'COS': this.unary((v) => Math.cos(tr(v))); break
      case 'TAN': this.unary((v) => {
        if (Math.abs(Math.cos(tr(v))) < 1e-14) throw new Err41('data')
        return Math.sin(tr(v)) / Math.cos(tr(v))
      }); break
      case 'ASIN': this.unary((v) => {
        if (Math.abs(v) > 1) throw new Err41('data')
        return fr(Math.asin(v))
      }); break
      case 'ACOS': this.unary((v) => {
        if (Math.abs(v) > 1) throw new Err41('data')
        return fr(Math.acos(v))
      }); break
      case 'ATAN': this.unary((v) => fr(Math.atan(v))); break
      case 'D-R': this.unary((v) => (v * Math.PI) / 180); break
      case 'R-D': this.unary((v) => (v * 180) / Math.PI); break
      case 'P-R': {
        const r = this.x
        const a = tr(this.y)
        const nx = this.checked(r * Math.cos(a))
        const ny = this.checked(r * Math.sin(a))
        this.lastX = this.x
        this.x = nx
        this.y = ny
        this.stackLift = true
        break
      }
      case 'R-P': {
        const nr = this.checked(Math.hypot(this.y, this.x))
        const na = this.checked(fr(Math.atan2(this.y, this.x)))
        this.lastX = this.x
        this.x = nr
        this.y = na
        this.stackLift = true
        break
      }
      case 'HR': this.unary((v) => Calculator41.hmsToHours(v)); break
      case 'HMS': this.unary((v) => Calculator41.hoursToHMS(v)); break
      case 'HMS+': this.binary((a, b) => Calculator41.hoursToHMS(Calculator41.hmsToHours(a) + Calculator41.hmsToHours(b))); break
      case 'HMS-': this.binary((a, b) => Calculator41.hoursToHMS(Calculator41.hmsToHours(a) - Calculator41.hmsToHours(b))); break
      case 'OCT': this.unary((v) => {
        if (!(v >= 0 && v === Math.trunc(v) && v < 1e9)) throw new Err41('data')
        return Number(Math.trunc(v).toString(8))
      }); break
      case 'DEC': this.unary((v) => {
        if (!(v >= 0 && v === Math.trunc(v))) throw new Err41('data')
        const s = String(Math.trunc(v))
        if (!/^[0-7]+$/.test(s)) throw new Err41('data')
        return parseInt(s, 8)
      }); break
      // Stack
      case 'ENTER↑':
        this.lift()
        this.stackLift = false
        break
      case 'X<>Y': {
        const q = this.x
        this.x = this.y
        this.y = q
        this.stackLift = true
        break
      }
      case 'RDN': {
        const [x, y, z, t] = [this.y, this.z, this.t, this.x]
        this.x = x; this.y = y; this.z = z; this.t = t
        this.stackLift = true
        break
      }
      case 'R^': {
        const [x, y, z, t] = [this.t, this.x, this.y, this.z]
        this.x = x; this.y = y; this.z = z; this.t = t
        this.stackLift = true
        break
      }
      case 'CLX': this.x = 0; this.stackLift = false; break
      case 'CLST': this.x = 0; this.y = 0; this.z = 0; this.t = 0; this.stackLift = false; break
      case 'LASTX': this.push(this.lastX); break
      // Registers
      case 'STO': this.writeRef(this.resolve(arg), reg41(this.x)); break
      case 'RCL': {
        const r = this.readRef(this.resolve(arg))
        if (r.s !== null) throw new Err41('alphaData')
        this.push(r.n)
        break
      }
      case 'ST+': case 'ST-': case 'ST*': case 'ST/': {
        const ref = this.resolve(arg)
        const r = this.readRef(ref)
        if (r.s !== null) throw new Err41('alphaData')
        let v: number
        switch (name) {
          case 'ST+': v = r.n + this.x; break
          case 'ST-': v = r.n - this.x; break
          case 'ST*': v = r.n * this.x; break
          default:
            if (this.x === 0) throw new Err41('data')
            v = r.n / this.x
        }
        this.writeRef(ref, reg41(this.checked(v)))
        break
      }
      case 'X<>': {
        const ref = this.resolve(arg)
        const r = this.readRef(ref)
        if (r.s !== null) throw new Err41('alphaData')
        this.writeRef(ref, reg41(this.x))
        this.x = r.n
        this.stackLift = true
        break
      }
      case 'CLRG': this.regs = this.regs.map(() => reg41()); break
      case 'SIZE': this.resize(Calculator41.regNeeded(arg)); break
      case 'ISG': case 'DSE': {
        const ref = this.resolve(arg)
        const r = this.readRef(ref)
        if (r.s !== null) throw new Err41('alphaData')
        const [nv, skip] = Calculator41.stepControl(r.n, name === 'ISG')
        this.writeRef(ref, reg41(nv))
        this.testResult = !skip
        break
      }
      // Statistics
      case 'CLΣ': this.clearSigma(); break
      case 'Σ+': this.sigma(1); break
      case 'Σ-': this.sigma(-1); break
      case 'ΣREG': {
        if (!(arg && arg.k === 'reg' && arg.n + 5 < this.regs.length)) throw new Err41('nonexistent')
        this.sigmaReg = arg.n
        break
      }
      case 'MEAN': {
        const s = this.sigmaSums()
        if (s.n === 0) throw new Err41('data')
        const mx = this.checked(s.sx / s.n)
        const my = this.checked(s.sy / s.n)
        this.stackLift = true
        this.push(my)
        this.push(mx)
        break
      }
      case 'SDEV': {
        const s = this.sigmaSums()
        if (s.n < 2) throw new Err41('data')
        const vx = (s.sxx - (s.sx * s.sx) / s.n) / (s.n - 1)
        const vy = (s.syy - (s.sy * s.sy) / s.n) / (s.n - 1)
        const sx = this.checked(Math.sqrt(Math.max(vx, 0)))
        const sy = this.checked(Math.sqrt(Math.max(vy, 0)))
        this.stackLift = true
        this.push(sy)
        this.push(sx)
        break
      }
      // Modes
      case 'DEG': this.angle = 'deg'; break
      case 'RAD': this.angle = 'rad'; break
      case 'GRAD': this.angle = 'grad'; break
      case 'FIX': case 'SCI': case 'ENG': {
        if (!(arg && arg.k === 'reg' && arg.n <= 9)) throw new Err41('nonexistent')
        this.format = name === 'FIX' ? 'fix' : name === 'SCI' ? 'sci' : 'eng'
        this.digits = arg.n
        break
      }
      case 'SF': case 'CF': case 'FS?': case 'FS?C': case 'FC?': case 'FC?C': {
        if (!(arg && arg.k === 'reg' && arg.n < 56)) throw new Err41('nonexistent')
        const n = arg.n
        const was = this.flags[n]!
        switch (name) {
          case 'SF': this.flags[n] = true; break
          case 'CF': this.flags[n] = false; break
          case 'FS?': this.testResult = was; break
          case 'FS?C': this.testResult = was; this.flags[n] = false; break
          case 'FC?': this.testResult = !was; break
          default: this.testResult = !was; this.flags[n] = false
        }
        break
      }
      case 'X=Y?': this.testResult = this.x === this.y; break
      case 'X≠Y?': this.testResult = this.x !== this.y; break
      case 'X<Y?': this.testResult = this.x < this.y; break
      case 'X≤Y?': this.testResult = this.x <= this.y; break
      case 'X>Y?': this.testResult = this.x > this.y; break
      case 'X≥Y?': this.testResult = this.x >= this.y; break
      case 'X=0?': this.testResult = this.x === 0; break
      case 'X≠0?': this.testResult = this.x !== 0; break
      case 'X<0?': this.testResult = this.x < 0; break
      case 'X≤0?': this.testResult = this.x <= 0; break
      case 'X>0?': this.testResult = this.x > 0; break
      case 'X≥0?': this.testResult = this.x >= 0; break
      // Alpha
      case 'CLA': this.alpha = ''; break
      case 'AON': this.alphaMode = true; break
      case 'AOFF': this.alphaMode = false; break
      case 'ASTO': {
        const ref = this.resolve(arg)
        this.writeRef(ref, reg41(0, prefix(this.alpha, 6)))
        break
      }
      case 'ARCL': {
        const r = this.readRef(this.resolve(arg))
        this.appendAlpha(r.s ?? this.display(r.n).trim())
        break
      }
      case 'VIEW': {
        const ref = this.resolve(arg)
        const r = this.readRef(ref)
        const lab = ref.k === 'data' ? 'R' + pad(ref.n, 2) : ref.c
        this.message = lab + '=' + (r.s ?? this.display(r.n))
        break
      }
      case 'AVIEW': this.message = suffix(this.alpha, 24); break
      case 'PROMPT':
        this.message = suffix(this.alpha, 24)
        this.running = false
        break
      case 'CLD': this.message = null; break
      case 'PSE': this.pausing = true; break
      case 'BEEP': case 'TONE': this.beep = true; break
      case 'NOP': case 'LBL': case 'END': case 'STOP': case 'RTN': case 'GTO': case 'XEQ': break
      case '#': break
      default: {
        const fn = moduleFunction(name, this.modules)
        if (!fn) throw new Err41('nonexistent')
        fn(this, arg)
      }
    }
  }

  // MARK: Program memory and running

  /** The program lines belonging to the program that line `index` is in: [start, end). */
  segment(index: number): [number, number] {
    const count = this.program.length
    let start = 0
    let i = Math.min(index, count) - 1
    while (i >= 0) {
      if (this.program[i]!.name === 'END') {
        start = i + 1
        break
      }
      i -= 1
    }
    let end = count
    i = Math.max(start, Math.min(index, count - 1))
    while (i < count) {
      if (this.program[i]!.name === 'END') {
        end = i + 1
        break
      }
      i += 1
    }
    return [start, Math.max(end, start)]
  }

  /** Local labels (numbers and single letters) are found in the current program; names anywhere. */
  findLabel(l: string): number | null {
    const local = isLocalLabel(l)
    const [from, to] = local ? this.segment(Math.max(this.pc - 1, 0)) : [0, this.program.length]
    for (let i = from; i < to; i++) {
      const line = this.program[i]!
      if (line.name === 'LBL' && line.arg && line.arg.k === 'label' && line.arg.l === l) return i
    }
    return null
  }

  labelName(arg: Operand | null): string {
    if (arg && arg.k === 'label') return arg.l
    if (arg && (arg.k === 'ind' || arg.k === 'indSt')) {
      const r = this.readRef(this.resolve(arg))
      if (r.s !== null) return r.s
      return pad(Math.trunc(Math.abs(r.n)), 2)
    }
    throw new Err41('nonexistent')
  }

  insert(line: Instr41): void {
    this.program.splice(Math.min(this.pc, this.program.length), 0, line)
    this.pc += 1
    if (this.programRegisters > this.totalRegisters - this.regs.length) {
      this.pc -= 1
      this.program.splice(this.pc, 1)
      this.message = new Err41('noRoom').text
    }
  }

  /** Runs one program line. The caller has decided whether the program is running. */
  executeNext(): void {
    if (!(this.pc < this.program.length)) {
      // Past the last line: acts like END.
      this.endRun()
      return
    }
    const line = this.program[this.pc]!
    this.pc += 1
    try {
      this.perform(line)
      if (this.testResult === false) this.pc = Math.min(this.pc + 1, this.program.length)
    } catch (error) {
      if (error instanceof Err41) {
        if (this.flags[25]) {
          this.flags[25] = false
        } else {
          this.running = false
          this.message = error.text
        }
      } else {
        this.running = false
      }
    }
  }

  /** Stops, or returns to the caller of a subroutine. */
  endRun(): void {
    const back = this.returns.pop()
    if (back !== undefined) {
      this.pc = back
    } else {
      this.running = false
      this.pc = 0
    }
  }

  /** Runs one instruction with the flow functions that need program memory. */
  perform(line: Instr41): void {
    switch (line.name) {
      case '#': this.push(r10(Calculator41.parse(line.text ?? '0'))); break
      case '"': this.alpha = prefix(line.text ?? '', 24); break
      case 'GTO': {
        const i = this.findLabel(this.labelName(line.arg))
        if (i === null) throw new Err41('nonexistent')
        this.pc = i + 1
        break
      }
      case 'XEQ': {
        const i = this.findLabel(this.labelName(line.arg))
        if (i === null) throw new Err41('nonexistent')
        if (this.returns.length >= 6) this.returns.shift()
        this.returns.push(this.pc)
        this.pc = i + 1
        break
      }
      case 'RTN': case 'END': this.endRun(); break
      case 'STOP': this.running = false; break
      case 'DEL': {
        if (!(line.arg && line.arg.k === 'reg')) throw new Err41('nonexistent')
        const n = line.arg.n
        const from = Math.min(this.pc, this.program.length)
        const to = Math.min(this.pc + n, this.program.length)
        if (to > from) this.program.splice(from, to - from)
        break
      }
      case 'CLP': {
        const i = line.arg && line.arg.k === 'label' ? this.findLabel(line.arg.l) : null
        if (i === null) throw new Err41('nonexistent')
        const [a, b] = this.segment(i)
        this.program.splice(a, b - a)
        this.pc = Math.min(a, this.program.length)
        break
      }
      default: this.execute(line.name, line.arg)
    }
  }

  /** Starts or stops the program (R/S). */
  runStop(): void {
    if (this.running) {
      this.running = false
      return
    }
    if (this.program.length === 0) return
    if (this.pc >= this.program.length) this.pc = 0
    this.running = true
  }

  /** Steps a running program by one line. */
  step(): void {
    if (this.running) this.executeNext()
  }

  /** Runs to the end, up to a line limit: for tests and bulk runs. */
  runToEnd(limit = 100_000): void {
    let n = 0
    while (this.running && n < limit) {
      this.executeNext()
      n += 1
      if (this.pausing) this.pausing = false
    }
  }

  // MARK: Pressing keys

  /**
   * Presses the key with this id (`"r-c"` from the layout, or `user`, `prgm`, `alpha`).
   * Returns false when the machine would just beep.
   */
  pressKey(id: string): boolean {
    const hadMessage = this.message !== null
    this.message = null
    // Any key stops a running program.
    if (this.running) {
      this.running = false
      this.pausing = false
      return true
    }
    const isSwitch = id === 'user' || id === 'prgm' || id === 'alpha'
    if (this.catalog && !isSwitch) return this.pressInCatalog(id)
    this.catalog = null
    if (this.assigning !== null && !isSwitch) return this.assign(id)
    this.assigning = null
    switch (id) {
      case 'user':
        this.userMode = !this.userMode
        return true
      case 'prgm':
        this.flushProgEntry()
        this.prompt = null
        this.prgm = !this.prgm
        return true
      case 'alpha':
        return this.pressAlphaKey()
    }
    const spec = BY_ID.get(id)
    if (!spec) return false
    if (hadMessage && spec.plain === '←') return true
    if (this.prompt) return this.handlePrompt(spec)
    if (spec.plain === 'SHIFT') {
      this.shift = !this.shift
      return true
    }
    const shifted = this.shift
    this.shift = false
    let name = (shifted ? spec.shifted : null) ?? spec.plain

    if (this.alphaMode) {
      if (shifted) {
        if (name === 'LBL') name = 'ASTO'
        else if (name === 'GTO') name = 'ARCL'
      } else {
        switch (spec.plain) {
          case '←':
            this.deleteAlphaCharacter()
            return true
          case 'R/S': case 'SST': break
          default:
            return spec.alpha === '' ? false : this.typeAlpha(spec.alpha)
        }
      }
    }

    if (this.userMode && !this.alphaMode && !this.prgm) {
      const target = this.assignments[(shifted ? 's' : '') + id]
      if (target !== undefined) {
        const i = this.findLabel(target)
        if (i !== null) {
          this.returns = []
          this.pc = i + 1
          this.running = true
          return true
        }
        return this.pressFunction(target)
      }
      const lab = this.userLabel(spec, shifted)
      const i = lab === null ? null : this.findLabel(lab)
      if (i !== null) {
        this.returns = []
        this.pc = i + 1
        this.running = true
        return true
      }
    }
    return this.pressFunction(name)
  }

  /** In USER mode the top two rows are the local labels A–J, shifted a–e. */
  private userLabel(spec: Key41Spec, shifted: boolean): string | null {
    if (spec.row >= 2) return null
    const letters = 'ABCDEFGHIJ'
    const i = spec.row * 5 + spec.col
    if (shifted) return spec.row === 0 ? letters[i]!.toLowerCase() : null
    return letters[i]!
  }

  private pressFunction(name: string): boolean {
    if ([...name].length === 1 && isDigitChar(name)) {
      this.typeEntry({ k: 'digit', d: name })
      return true
    }
    const kind = argKindOf(name)
    if (kind !== 'none') {
      this.flushProgEntry()
      this.prompt = prompt41(name, kind)
      return true
    }
    switch (name) {
      case '·': this.typeEntry({ k: 'point' }); break
      case 'EEX': this.typeEntry({ k: 'eex' }); break
      case 'CHS':
        if (this.prgm) {
          if (this.progEntry !== null) this.progEntry = Calculator41.flipSign(this.progEntry)
          else return this.commit('CHS')
        } else {
          this.typeChs()
        }
        break
      case '←':
        if (this.prgm) {
          if (this.progEntry !== null) {
            const e = this.progEntry.slice(0, -1)
            this.progEntry = e === '' || e === '-' ? null : e
          } else if (this.pc > 0) {
            this.pc -= 1
            this.program.splice(this.pc, 1)
          }
        } else {
          this.backspace()
        }
        break
      case 'R/S':
        if (this.prgm) return this.commit('STOP')
        this.runStop()
        break
      case 'SST':
        this.flushProgEntry()
        if (this.prgm) this.pc = Math.min(this.pc + 1, this.program.length)
        else if (this.pc < this.program.length) this.executeNext()
        else this.pc = 0
        break
      case 'BST':
        this.flushProgEntry()
        this.pc = Math.max(this.pc - 1, 0)
        break
      case 'ASN': case 'CATALOG': return false
      case 'RTN':
        if (this.prgm) return this.commit('RTN')
        this.pc = 0
        break
      default: return this.commit(name)
    }
    return true
  }

  private typeEntry(key: EntryKey): void {
    if (this.prgm) this.progEntry = Calculator41.editEntry(this.progEntry, key)
    else this.typeKey(key)
  }

  /** Puts a function in the program, or runs it. */
  commit(name: string, arg: Operand | null = null): boolean {
    if (this.prgm) {
      this.flushProgEntry()
      if (!this.knows(name)) return false
      this.insert(instr(name, arg))
      return true
    }
    if (name === 'CATALOG') {
      if (!(arg && arg.k === 'reg' && arg.n >= 1 && arg.n <= 3)) {
        this.message = new Err41('nonexistent').text
        return true
      }
      this.catalog = { kind: arg.n, index: 0 }
      return true
    }
    if (name === 'ASN') {
      if (!(arg && arg.k === 'label')) return false
      this.assigning = arg.l
      return true
    }
    try {
      if (name === 'XEQ') {
        this.finishEntry()
        this.returns = []
        this.perform(instr(name, arg))
        this.running = true
      } else {
        this.perform(instr(name, arg))
      }
      if (this.testResult !== null && name !== 'ISG' && name !== 'DSE') this.message = this.testResult ? 'YES' : 'NO'
    } catch (error) {
      this.message = error instanceof Err41 ? error.text : 'ERROR'
    }
    return true
  }

  /** Turns a number typed into PRGM mode into a program line. */
  flushProgEntry(): void {
    if (!this.prgm || this.progEntry === null) return
    let e = this.progEntry
    this.progEntry = null
    while (e.endsWith('E') || e.endsWith('E-')) e = e.slice(0, e.endsWith('E-') ? -2 : -1)
    if (e === '' || e === '-') return
    this.insert(instr('#', null, e))
  }

  // MARK: CATALOG and ASN

  /** The names a catalog lists. */
  catalogItems(kind: number): string[] {
    switch (kind) {
      case 1: {
        const out: string[] = []
        for (const line of this.program) {
          if (line.name === 'LBL' && line.arg && line.arg.k === 'label') {
            const l = line.arg.l
            if ([...l].length > 1 && ![...l].every((c) => isDigitChar(c))) out.push(l)
          }
        }
        return out
      }
      case 2:
        return ALL_MODULES.filter((m) => this.modules.includes(m.name))
          .flatMap((m) => Object.keys(m.functions))
          .sort(compareStrings)
      default:
        return [...CORE_FUNCTIONS].filter((f) => /^\p{L}/u.test(f) || f.includes('?')).sort(compareStrings)
    }
  }

  private pressInCatalog(id: string): boolean {
    const cat = this.catalog
    const spec = BY_ID.get(id)
    if (!cat || !spec) return false
    this.shift = false
    const items = this.catalogItems(cat.kind)
    switch (spec.plain) {
      case 'SST':
        if (cat.index + 1 < items.length) {
          cat.index += 1
        } else {
          this.catalog = null
          this.message = 'END OF CAT'
        }
        break
      case 'BST':
        cat.index = Math.max(cat.index - 1, 0)
        break
      case '←':
        this.catalog = null
        break
      case 'R/S': {
        this.catalog = null
        if (!(cat.index < items.length)) return true
        const name = items[cat.index]!
        if (cat.kind === 1) {
          const i = this.findLabel(name)
          if (i !== null) {
            this.returns = []
            this.pc = i + 1
            this.running = true
          }
          return true
        }
        return this.pressFunction(name)
      }
      default:
        return false
    }
    return true
  }

  /** The key pressed after ASN "NAME" takes the assignment. */
  private assign(id: string): boolean {
    const spec = BY_ID.get(id)
    const name = this.assigning
    if (!spec || name === null) return false
    if (spec.plain === 'SHIFT') {
      this.shift = !this.shift
      return true
    }
    const key = (this.shift ? 's' : '') + id
    this.shift = false
    this.assigning = null
    this.assignments[key] = name
    return true
  }

  // MARK: ALPHA

  private pressAlphaKey(): boolean {
    const p = this.prompt
    if (p && p.kind === 'label') {
      if (p.naming !== null) {
        const name = p.naming
        this.prompt = null
        return name === '' ? true : this.commit(p.name, label(name))
      }
      p.naming = ''
      return true
    }
    this.flushProgEntry()
    if (this.alphaMode && this.prgm && this.progText !== null) {
      const text = this.progText
      this.progText = null
      this.alphaMode = false
      this.insert(instr('"', null, text))
      return true
    }
    this.alphaMode = !this.alphaMode
    if (this.alphaMode && this.prgm) this.progText = ''
    return true
  }

  /** Types one character: into the ALPHA register, or into a program text line. */
  typeAlpha(ch: string): boolean {
    if (this.prgm) this.progText = prefix((this.progText ?? '') + ch, 15)
    else this.appendAlpha(ch)
    return true
  }

  private deleteAlphaCharacter(): void {
    if (this.prgm) {
      if (this.progText !== null && this.progText !== '') this.progText = chars(this.progText).slice(0, -1).join('')
    } else if (this.alpha !== '') {
      this.alpha = chars(this.alpha).slice(0, -1).join('')
    }
  }

  /** A character typed on the PC keyboard: into the ALPHA register, a label name or an ST choice. */
  pressCharacter(c: string): boolean {
    const up = c.toUpperCase()
    const p = this.prompt
    if (p) {
      if (p.naming !== null) {
        if ([...p.naming].length < 7) p.naming += c
        return true
      }
      if (p.mode >= 2 && 'XYZTL'.includes(up)) return this.finishPrompt(p, up)
      return false
    }
    if (!this.alphaMode) return false
    return this.typeAlpha(c)
  }

  // MARK: Prompts

  private handlePrompt(spec: Key41Spec): boolean {
    const p = this.prompt
    if (!p) return false
    const shifted = this.shift
    this.shift = false
    const name = spec.plain
    if (p.naming !== null) {
      switch (name) {
        case '←':
          if (p.naming === '') this.prompt = null
          else p.naming = chars(p.naming).slice(0, -1).join('')
          break
        case 'ENTER↑': {
          this.prompt = null
          if (p.naming !== '') return this.commit(p.name, label(p.naming))
          break
        }
        default:
          if (spec.alpha !== '' && [...p.naming].length < 7) {
            const ch = shifted ? spec.alpha.toLowerCase() : spec.alpha
            p.naming += ch
          } else {
            return false
          }
      }
      return true
    }
    if (name === 'SHIFT') {
      this.shift = !shifted
      return true
    }
    if (name === '←') {
      if (p.digits === '') this.prompt = null
      else p.digits = p.digits.slice(0, -1)
      return true
    }
    if (p.mode >= 2) {
      if (spec.alpha !== '' && 'XYZTL'.includes(spec.alpha)) return this.finishPrompt(p, spec.alpha)
      if (name === '·') {
        p.mode = (p.mode + 1) % 4
        return true
      }
      return false
    }
    if ([...name].length === 1 && isDigitChar(name)) {
      p.digits += name
      const want = p.lineMode ? 3 : digitCount(p.kind)
      return p.digits.length === want ? this.finishPrompt(p, null) : true
    }
    if (name === '·') {
      if (p.lineMode) {
        // GTO ‧‧ goes to the end of memory.
        this.prompt = null
        this.pc = this.program.length
        return true
      }
      if (p.kind === 'label') {
        if (!(p.name === 'GTO' && p.digits === '')) return false
        p.lineMode = true
      } else if (p.kind === 'reg' || p.kind === 'flag') {
        p.mode = (p.mode + 1) % 4
        p.digits = ''
      } else {
        return false
      }
      return true
    }
    if (p.name === 'STO' && p.digits === '' && p.mode === 0 && ['+', '-', '×', '÷'].includes(name)) {
      p.name = ({ '+': 'ST+', '-': 'ST-', '×': 'ST*', '÷': 'ST/' } as Record<string, string>)[name] ?? 'STO'
      return true
    }
    return false
  }

  private finishPrompt(p: Prompt41, letter: string | null): boolean {
    this.prompt = null
    if (p.lineMode) {
      this.pc = Math.min(parseInt(p.digits, 10) || 0, this.program.length)
      return true
    }
    const n = parseInt(p.digits, 10) || 0
    let arg: Operand
    if (p.kind === 'label') {
      arg = label(p.digits)
    } else {
      switch (p.mode) {
        case 1: arg = { k: 'ind', n }; break
        case 2: arg = { k: 'st', s: letter ?? 'X' }; break
        case 3: arg = { k: 'indSt', s: letter ?? 'X' }; break
        default: arg = reg(n)
      }
    }
    return this.commit(p.name, arg)
  }
}

/** Swift's String ordering for the ASCII/BMP names used here: by code point. */
function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}
