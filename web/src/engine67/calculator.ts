// HP-67-style engine, written from the HP-67 Owner's Handbook: four-level stack, LAST X, 26
// registers with indirect addressing, statistics, and 224-step programs with labels, three
// levels of subroutine, flags, tests, pauses and program and data cards.

import { entryValue, factorial, formatValue, fromDms, LARGEST, round10, toDms, type Entry, type Format } from '../classic/numeric'

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'

/** The keyboard, row by row; a key's program code is its row and column. */
export const ROWS = [
  ['a', 'b', 'c', 'd', 'e'],
  ['sigma', 'gto', 'dsp', 'ind', 'sst'],
  ['f', 'g', 'sto', 'rcl', 'h'],
  ['enter', 'chs', 'eex', 'clx'],
  ['sub', 'd7', 'd8', 'd9'],
  ['add', 'd4', 'd5', 'd6'],
  ['mul', 'd1', 'd2', 'd3'],
  ['div', 'd0', 'dot', 'rs'],
] as const

export type Key67 = (typeof ROWS)[number][number]
export type Mode = 'run' | 'prgm'
export type AngleMode = 'deg' | 'rad' | 'grd'
export interface Format67 { style: 'fix' | 'sci' | 'eng'; places: number }
export interface Display67 { mantissa: string; exponent: string; blinking: boolean }
/** The keys of one whole instruction, e.g. f, SST, A for LBL A. */
export type Step = Key67[]
export interface ProgramCard { program: Step[]; flags: boolean[]; angle: AngleMode; format: Format67 }

export const STEPS = 224
/** Register numbers: 0-9 primary, 10-19 secondary, 20-24 for A-E and 25 for I. */
const I = 25
const SUMS = { x: 14, xx: 15, y: 16, yy: 17, xy: 18, n: 19 }
const HALF_TURN: Record<AngleMode, number> = { deg: 180, rad: Math.PI, grd: 200 }
const LABELS = [...'0123456789', 'A', 'B', 'C', 'D', 'E', 'a', 'b', 'c', 'd', 'e']

const digitOf = (k: Key67): number | null => (k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)
const isTop = (k: Key67) => k.length === 1 && 'abcde'.includes(k)
type OpKey = 'add' | 'sub' | 'mul' | 'div'
const isOp = (k: Key67): k is OpKey => k === 'add' || k === 'sub' || k === 'mul' || k === 'div'

/** What each key does unshifted and after f, g and h. An empty entry does nothing. */
const SHIFTED: Partial<Record<Key67, [f: string, g: string, h: string]>> = {
  sigma: ['mean', 'sdev', 'sigmaMinus'],
  sto: ['dsz', 'dszInd', 'sti'],
  rcl: ['isz', 'iszInd', 'rci'],
  dsp: ['fix', 'sci', 'eng'],
  ind: ['rnd', '', 'xi'],
  enter: ['wdata', 'merge', 'deg'],
  chs: ['ps', '', 'rad'],
  eex: ['clreg', '', 'grd'],
  clx: ['clprgm', '', 'del'],
  sub: ['x=0', 'x=y', 'sf'],
  add: ['x!=0', 'x!=y', 'cf'],
  mul: ['x<0', 'x<=y', 'flag'],
  div: ['x>0', 'x>y', 'fact'],
  d7: ['ln', 'exp', 'swap'],
  d8: ['log', 'alog', 'rdn'],
  d9: ['sqrt', 'sq', 'rup'],
  d4: ['sin', 'asin', 'recip'],
  d5: ['cos', 'acos', 'pow'],
  d6: ['tan', 'atan', 'abs'],
  d1: ['torect', 'topolar', 'pause'],
  d2: ['todeg', 'torad', 'pi'],
  d3: ['tohours', 'tohms', 'regs'],
  d0: ['pct', 'pctch', 'lastx'],
  dot: ['int', 'frac', 'hmsadd'],
  rs: ['printx', 'stk', 'space'],
}

export interface Command { op: string; arg?: string }

/** The instruction a key sequence spells: `null` while it needs more keys, `''` op when it does nothing. */
export function decode(keys: readonly Key67[]): Command | null {
  const [a, b, c, d, e] = keys
  if (a === undefined) return null
  const none = { op: '' }
  const name = (k: Key67): string | null => {
    const n = digitOf(k)
    if (n !== null) return String(n)
    return isTop(k) ? k.toUpperCase() : null
  }
  /** A label operand: 0-9, A-E, f then A-E for a-e, or (i). */
  const target = (op: string, rest: (Key67 | undefined)[]): Command | null => {
    const [k, k2] = rest
    if (k === undefined) return null
    if (k === 'ind') return { op, arg: '(i)' }
    if (k === 'f') return k2 === undefined ? null : isTop(k2) ? { op, arg: k2 } : none
    const label = name(k)
    return label === null ? none : { op, arg: label }
  }
  const register = (op: string, k: Key67 | undefined): Command | null => {
    if (k === undefined) return null
    if (k === 'ind') return { op, arg: '(i)' }
    const n = name(k)
    return n === null ? none : { op, arg: n }
  }

  if (a === 'f' || a === 'g' || a === 'h') {
    if (b === undefined) return null
    // A second prefix replaces the first.
    if (b === 'f' || b === 'g' || b === 'h') return decode(keys.slice(1))
    if (b === 'gto') {
      if (a === 'h') return { op: 'rtn' }
      if (a === 'f') return target('gsb', [c, d])
      return c === undefined ? null : isTop(c) ? { op: 'gsb', arg: c } : none
    }
    if (b === 'sst') {
      if (a === 'h') return { op: 'bst' }
      if (a === 'g' && c === 'f') return d === undefined ? null : isTop(d) ? { op: 'lbl', arg: d } : none
      if (c === undefined) return null
      if (a === 'g') return isTop(c) ? { op: 'lbl', arg: c } : none
      return c === 'ind' ? none : target('lbl', [c, d])
    }
    const op = SHIFTED[b]?.[a === 'f' ? 0 : a === 'g' ? 1 : 2] ?? ''
    if (op === 'fix' || op === 'sci' || op === 'eng') {
      // Written DSP-style: f DSP sets FIX, then the digit key sets places.
      return { op }
    }
    if (op === 'sf' || op === 'cf' || op === 'flag') {
      if (c === undefined) return null
      const n = digitOf(c)
      return n !== null && n < 4 ? { op, arg: String(n) } : none
    }
    return { op }
  }
  if (a === 'gto') {
    if (b === 'dot') {
      if (e === undefined) return null
      const digits = [c, d, e].map((k) => digitOf(k as Key67))
      return digits.some((n) => n === null) ? none : { op: 'gotoStep', arg: digits.join('') }
    }
    return target('gto', [b, c])
  }
  if (a === 'dsp') return b === undefined ? null : b === 'ind' ? { op: 'places', arg: '(i)' } : digitOf(b) === null ? none : { op: 'places', arg: String(digitOf(b)) }
  if (a === 'sto') {
    if (b === undefined) return null
    if (isOp(b)) {
      if (c === undefined) return null
      return c === 'ind' || digitOf(c) !== null ? register(`sto${b}`, c) : none
    }
    return register('sto', b)
  }
  if (a === 'rcl') return b === 'sigma' ? { op: 'rclSums' } : register('rcl', b)
  if (a === 'sst') return { op: 'sst' }
  if (a === 'ind') return none
  if (isTop(a)) return { op: 'gsbKey', arg: a.toUpperCase() }
  return { op: a }
}

export function keyCodes(step: readonly Key67[]): string[] {
  return step.map((key, i) => {
    const d = digitOf(key)
    // A digit key shows as its number, unless a prefix makes it stand for another function.
    const prefixed = i > 0 && (step[i - 1] === 'f' || step[i - 1] === 'g' || step[i - 1] === 'h')
    if (d !== null && !prefixed) return `0${d}`
    const row = ROWS.findIndex((r) => (r as readonly string[]).includes(key))
    return `${row + 1}${(ROWS[row]! as readonly string[]).indexOf(key) + 1}`
  })
}

const EMPTY: Step = ['rs']
const blank = (): Step[] => Array.from({ length: STEPS }, () => [...EMPTY])
/** What the top keys do while no program is loaded: 1/x, √x, yˣ, R↓, x⇄y. */
const DEFAULTS: Record<string, Step> = { A: ['h', 'd4'], B: ['f', 'd9'], C: ['h', 'd5'], D: ['h', 'd8'], E: ['h', 'd7'] }

interface Frame { display: Display67; ms: number; input: boolean }

export class Calculator67 {
  x = 0
  y = 0
  z = 0
  t = 0
  lastX = 0
  r: number[] = new Array<number>(26).fill(0)
  angle: AngleMode = 'deg'
  format: Format67 = { style: 'fix', places: 2 }
  flags = [false, false, false, false]
  mode: Mode = 'run'
  /** Steps 001-224 are program[0..223]. */
  program: Step[] = blank()
  /** The current step: the one on show, and the next to run. 0 is the top of memory. */
  pointer = 0
  running = false
  error = false
  private entry: Entry | null = null
  private lift = false
  private keys: Key67[] = []
  private returns: number[] = []
  protected frames: Frame[] = []

  /** The prefix key waiting for the rest of its sequence. */
  get armed(): Key67 | null {
    return this.keys[this.keys.length - 1] ?? null
  }

  get busy(): boolean {
    return this.running || this.frames.length > 0
  }

  get empty(): boolean {
    return this.program.every((s) => s.length === 1 && s[0] === 'rs')
  }

  press(key: Key67): void {
    if (this.mode === 'prgm') return this.record(key)
    const frame = this.frames[0]
    if (frame?.input && (digitOf(key) !== null || ['dot', 'chs', 'eex', 'clx', 'enter'].includes(key))) {
      return this.execute({ op: key }, false)
    }
    if (this.busy) {
      this.running = false
      this.frames = []
      return
    }
    if (this.error) {
      this.error = false
      return
    }
    const command = this.collect(key)
    if (!command) return
    if (command.op === 'sst') return this.singleStep()
    this.execute(command, false)
  }

  private collect(key: Key67): Command | null {
    if (this.keys.length === 1 && 'fgh'.includes(this.keys[0]!) && 'fgh'.includes(key) && key.length === 1) this.keys = []
    this.keys.push(key)
    const command = decode(this.keys)
    if (command) this.keys = []
    return command
  }

  setMode(mode: Mode): void {
    if (mode === this.mode) return
    this.mode = mode
    this.running = false
    this.frames = []
    this.error = false
    this.entry = null
    this.keys = []
  }

  /** Lets `ms` of time pass, running up to `lines` program steps. True when the display may differ. */
  advance(ms: number, lines = 4): boolean {
    const frame = this.frames[0]
    if (frame) {
      frame.ms -= ms
      if (frame.ms <= 0) this.frames.shift()
      return true
    }
    if (!this.running) return false
    for (let i = 0; i < lines && this.running && this.frames.length === 0; i++) this.step()
    return true
  }

  /** Runs the current step and moves on. */
  step(): void {
    if (!this.running) return
    if (this.pointer === 0) this.pointer = 1
    const at = this.pointer
    const command = decode(this.program[at - 1]!)!
    this.pointer = (at % STEPS) + 1
    this.execute(command, true, at)
    if (this.error) {
      this.running = false
      this.pointer = at
    }
  }

  private singleStep(): void {
    const depth = this.returns.length
    this.running = true
    this.step()
    // A subroutine call runs through to its return as one step.
    for (let i = 0; i < 10_000 && this.running && this.returns.length > depth; i++) this.step()
    this.running = false
  }

  protected execute(command: Command, inProgram: boolean, at = 0): void {
    const { op, arg = '' } = command
    const digit = digitOf(op as Key67)
    if (digit !== null) {
      if (!inProgram) this.flags[3] = true
      return this.type(String(digit))
    }
    switch (op) {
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
      case '': case 'space': case 'wdata': case 'merge': case 'bst': case 'del': case 'clprgm': return
    }
    this.entry = null
    switch (op) {
      case 'rs':
        this.running = !inProgram
        return
      case 'rtn':
        if (!inProgram) {
          this.pointer = 0
          this.returns = []
          return
        }
        if (this.returns.length) this.pointer = this.returns.pop()!
        else this.running = false
        return
      case 'gotoStep':
        if (Number(arg) <= STEPS) this.pointer = Number(arg)
        else this.fail()
        return
      case 'gto': return this.branch(arg, false, at)
      case 'gsb': case 'gsbKey':
        if (op === 'gsbKey' && !inProgram && this.empty) return this.execute(decode(DEFAULTS[arg]!)!, false)
        if (!inProgram) {
          this.returns = []
          this.branch(arg, false, this.pointer)
          this.running = !this.error
          return
        }
        return this.branch(arg, true, at)
      case 'lbl': return
      case 'enter':
        this.push()
        this.lift = false
        return
      case 'clx':
        this.x = 0
        this.lift = false
        return
      case 'fix': case 'sci': case 'eng':
        this.format = { style: op, places: this.format.places }
        return
      case 'places': {
        const n = arg === '(i)' ? Math.trunc(Math.abs(this.r[I]!)) : Number(arg)
        if (n > 9) return this.fail()
        this.format = { style: this.format.style, places: n }
        return
      }
      case 'deg': case 'rad': case 'grd': this.angle = op; return
      case 'sf': this.flags[Number(arg)] = true; return
      case 'cf': this.flags[Number(arg)] = false; return
      case 'flag': {
        const n = Number(arg)
        const set = this.flags[n]!
        if (n >= 2) this.flags[n] = false
        return this.test(set)
      }
      case 'x=0': return this.test(this.x === 0)
      case 'x!=0': return this.test(this.x !== 0)
      case 'x<0': return this.test(this.x < 0)
      case 'x>0': return this.test(this.x > 0)
      case 'x=y': return this.test(this.x === this.y)
      case 'x!=y': return this.test(this.x !== this.y)
      case 'x<=y': return this.test(this.x <= this.y)
      case 'x>y': return this.test(this.x > this.y)
      case 'pause': return this.hold([this.shown()], 1000, true)
      case 'printx': return this.hold([{ ...this.shown(), blinking: true }], 5000, false)
      case 'stk': return this.hold([this.t, this.z, this.y, this.x].map((v) => this.shown(v)), 800, false)
      case 'regs': {
        const order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 20, 21, 22, 23, 24, 25]
        return this.hold(order.flatMap((n) => [{ mantissa: String(n).padStart(2, ' '), exponent: '', blinking: false }, this.shown(this.r[n]!)]), 600, false)
      }
      case 'dsz': case 'isz': return this.count(I, op === 'isz' ? 1 : -1)
      case 'dszInd': case 'iszInd': {
        const n = this.address()
        if (n !== null) this.count(n, op === 'iszInd' ? 1 : -1)
        return
      }
      case 'sigma': return this.accumulate(1)
      case 'sigmaMinus': return this.accumulate(-1)
    }
    this.compute(op, arg)
    if (!this.error) this.lift = true
  }

  /** Arithmetic, stack moves and register operations: everything that enables the stack lift. */
  private compute(op: string, arg: string): void {
    const half = HALF_TURN[this.angle]
    switch (op) {
      case 'add': return this.drop(this.y + this.x)
      case 'sub': return this.drop(this.y - this.x)
      case 'mul': return this.drop(this.y * this.x)
      case 'div': return this.x === 0 ? this.fail() : this.drop(this.y / this.x)
      case 'pow':
        if ((this.y === 0 && this.x <= 0) || (this.y < 0 && !Number.isInteger(this.x))) return this.fail()
        return this.drop(Math.pow(this.y, this.x))
      case 'recip': return this.x === 0 ? this.fail() : this.unary(1 / this.x)
      case 'sqrt': return this.x < 0 ? this.fail() : this.unary(Math.sqrt(this.x))
      case 'sq': return this.unary(this.x * this.x)
      case 'ln': return this.x <= 0 ? this.fail() : this.unary(Math.log(this.x))
      case 'log': return this.x <= 0 ? this.fail() : this.unary(Math.log10(this.x))
      case 'exp': return this.unary(Math.exp(this.x))
      case 'alog': return this.unary(Math.pow(10, this.x))
      case 'fact':
        if (this.x < 0 || !Number.isInteger(this.x)) return this.fail()
        return this.unary(this.x > 69 ? LARGEST : factorial(this.x))
      case 'abs': return this.unary(Math.abs(this.x))
      case 'int': return this.unary(Math.trunc(this.x))
      case 'frac': return this.unary(this.x - Math.trunc(this.x))
      case 'rnd': {
        const d = this.shown()
        return this.unary(Number(`${d.mantissa}e${d.exponent || 0}`))
      }
      case 'sin': case 'cos': case 'tan': {
        const radians = ((this.x % (2 * half)) / half) * Math.PI
        if (op === 'sin') return this.unary(clean(Math.sin(radians)))
        if (op === 'cos') return this.unary(clean(Math.cos(radians)))
        return this.unary(clean(Math.cos(radians)) === 0 ? LARGEST : clean(Math.tan(radians)))
      }
      case 'asin': case 'acos': case 'atan': {
        if (op !== 'atan' && Math.abs(this.x) > 1) return this.fail()
        const f = op === 'asin' ? Math.asin : op === 'acos' ? Math.acos : Math.atan
        return this.unary((f(this.x) / Math.PI) * half)
      }
      case 'torect': {
        const radians = (this.y / half) * Math.PI
        const r = this.x
        return this.pair(r * clean(Math.cos(radians)), r * clean(Math.sin(radians)))
      }
      case 'topolar': return this.pair(Math.hypot(this.x, this.y), (Math.atan2(this.y, this.x) / Math.PI) * half)
      case 'todeg': return this.unary((this.x / Math.PI) * 180)
      case 'torad': return this.unary((this.x / 180) * Math.PI)
      case 'tohours': return this.unary(fromDms(this.x))
      case 'tohms': return this.unary(toDms(this.x))
      case 'hmsadd': return this.drop(toDms(fromDms(this.y) + fromDms(this.x)))
      case 'pct': return this.unary((this.x * this.y) / 100)
      case 'pctch': return this.y === 0 ? this.fail() : this.unary(((this.x - this.y) / this.y) * 100)
      case 'pi': return this.enterValue(round10(Math.PI))
      case 'lastx': return this.enterValue(this.lastX)
      case 'swap': [this.x, this.y] = [this.y, this.x]; return
      case 'rdn': [this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]; return
      case 'rup': [this.x, this.y, this.z, this.t] = [this.t, this.x, this.y, this.z]; return
      case 'sti': this.r[I] = this.x; return
      case 'rci': return this.enterValue(this.r[I]!)
      case 'xi': [this.x, this.r[I]] = [this.r[I]!, this.x]; return
      case 'ps': for (let i = 0; i < 10; i++) [this.r[i], this.r[i + 10]] = [this.r[i + 10]!, this.r[i]!]; return
      case 'clreg': for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 20, 21, 22, 23, 24, 25]) this.r[i] = 0; return
      case 'rclSums':
        this.lastX = this.x
        this.x = this.r[SUMS.x]!
        this.y = this.r[SUMS.y]!
        return
      case 'mean': {
        const n = this.r[SUMS.n]!
        if (n === 0) return this.fail()
        return this.pair(this.r[SUMS.x]! / n, this.r[SUMS.y]! / n)
      }
      case 'sdev': {
        const n = this.r[SUMS.n]!
        if (n <= 1) return this.fail()
        const s = (sum: number, squares: number) => Math.sqrt(Math.max(0, (squares - (sum * sum) / n) / (n - 1)))
        return this.pair(s(this.r[SUMS.x]!, this.r[SUMS.xx]!), s(this.r[SUMS.y]!, this.r[SUMS.yy]!))
      }
    }
    if (op === 'sto' || op === 'rcl' || op.startsWith('sto')) {
      const n = arg === '(i)' ? this.address() : arg >= 'A' ? 20 + 'ABCDE'.indexOf(arg) : Number(arg)
      if (n === null) return
      if (op === 'rcl') return this.enterValue(this.r[n]!)
      const kind = op.slice(3)
      const held = this.r[n]!
      if (kind === 'div' && this.x === 0) return this.fail()
      this.r[n] = round10(kind === '' ? this.x : kind === 'add' ? held + this.x : kind === 'sub' ? held - this.x : kind === 'mul' ? held * this.x : held / this.x)
    }
  }

  /** The register I points at. */
  private address(): number | null {
    const n = Math.trunc(Math.abs(this.r[I]!))
    if (n > 25) {
      this.fail()
      return null
    }
    return n
  }

  private test(met: boolean): void {
    // A false test skips the next step.
    if (!met && this.running) this.pointer = (this.pointer % STEPS) + 1
  }

  private count(n: number, by: number): void {
    this.r[n] = round10(this.r[n]! + by)
    this.test(Math.abs(this.r[n]!) >= 1)
  }

  private find(label: string): number | null {
    const from = Math.max(this.pointer, 1) - 1
    for (let i = 0; i < STEPS; i++) {
      const at = (from + i) % STEPS
      const command = decode(this.program[at]!)!
      if (command.op === 'lbl' && command.arg === label) return at + 1
    }
    return null
  }

  private branch(arg: string, call: boolean, at: number): void {
    let to: number | null = null
    if (arg === '(i)') {
      const n = Math.trunc(this.r[I]!)
      if (n > 19 || n < -999) return this.fail()
      // A negative number jumps back that many steps instead of looking for a label.
      to = n < 0 ? ((((at + n - 1) % STEPS) + STEPS) % STEPS) + 1 : this.find(LABELS[n]!)
    } else to = this.find(arg)
    if (to === null) return this.fail()
    if (call) {
      this.returns.push(this.pointer)
      if (this.returns.length > 3) this.returns.shift()
    }
    this.pointer = to
  }

  private accumulate(sign: 1 | -1): void {
    const { x, y, r } = this
    const add = (i: number, v: number) => (r[i] = round10(r[i]! + sign * v))
    add(SUMS.x, x)
    add(SUMS.xx, x * x)
    add(SUMS.y, y)
    add(SUMS.yy, y * y)
    add(SUMS.xy, x * y)
    add(SUMS.n, 1)
    this.lastX = x
    this.x = r[SUMS.n]!
    this.lift = false
  }

  private record(key: Key67): void {
    if (this.keys.length === 0 && this.empty && isTop(key)) return this.insert(DEFAULTS[key.toUpperCase()]!)
    const sofar = [...this.keys, key]
    const command = this.collect(key)
    if (!command) return
    switch (command.op) {
      case 'sst': this.pointer = (this.pointer + 1) % (STEPS + 1); return
      case 'bst': this.pointer = (this.pointer + STEPS) % (STEPS + 1); return
      case 'gotoStep': if (Number(command.arg) <= STEPS) this.pointer = Number(command.arg); return
      case 'del':
        if (this.pointer === 0) return
        this.program.splice(this.pointer - 1, 1)
        this.program.push([...EMPTY])
        this.pointer -= 1
        return
      case 'clprgm':
        this.program = blank()
        this.pointer = 0
        this.returns = []
        this.flags = [false, false, false, false]
        this.format = { style: 'fix', places: 2 }
        this.angle = 'deg'
        return
      case '': return
    }
    // Drop prefixes that a later prefix replaced.
    let start = 0
    while (start + 1 < sofar.length && 'fgh'.includes(sofar[start]!) && ['f', 'g', 'h'].includes(sofar[start + 1]!)) start++
    this.insert(sofar.slice(start))
  }

  private insert(step: Step): void {
    if (this.pointer >= STEPS) return
    this.program.splice(this.pointer, 0, [...step])
    this.program.length = STEPS
    this.pointer += 1
  }

  private static valid(steps: unknown): Step[] {
    const keys = ROWS.flat() as string[]
    const given = Array.isArray(steps) ? steps : []
    return blank().map((empty, i) => {
      const s = given[i]
      const ok = Array.isArray(s) && s.length >= 1 && s.length <= 5 && s.every((k) => keys.includes(k as string)) && decode(s as Step) !== null
      return ok ? ([...(s as Step)] as Step) : empty
    })
  }

  get programCard(): ProgramCard {
    return { program: this.program.map((s) => [...s]), flags: [...this.flags], angle: this.angle, format: { ...this.format } }
  }

  /** Reads a program card. */
  loadProgram(card: ProgramCard): void {
    this.program = Calculator67.valid(card.program)
    if (Array.isArray(card.flags)) this.flags = [0, 1, 2, 3].map((i) => card.flags[i] === true)
    if (card.angle === 'deg' || card.angle === 'rad' || card.angle === 'grd') this.angle = card.angle
    const f = card.format
    if (f && ['fix', 'sci', 'eng'].includes(f.style) && typeof f.places === 'number') this.format = { ...f }
    this.pointer = 0
    this.returns = []
    this.running = false
  }

  /** Writes a card's steps over memory after the current step, keeping what came before. */
  mergeProgram(card: ProgramCard): void {
    const steps = Calculator67.valid(card.program)
    for (let i = this.pointer, j = 0; i < STEPS; i++, j++) this.program[i] = steps[j]!
    this.running = false
  }

  /** Reads a data card back into the registers. */
  loadData(registers: unknown): void {
    if (!Array.isArray(registers)) return
    this.r = this.r.map((_, i) => (Number.isFinite(registers[i]) ? (registers[i] as number) : 0))
    this.flags[3] = true
  }

  private hold(displays: Display67[], ms: number, input: boolean): void {
    this.frames = displays.map((display) => ({ display, ms, input }))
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

  private pair(x: number, y: number): void {
    this.lastX = this.x
    this.x = round10(x)
    this.y = round10(y)
  }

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

  /** A number in the current display format. */
  private shown(v = this.x): Display67 {
    return { ...format67(v, this.format), blinking: false }
  }

  get display(): Display67 {
    if (this.mode === 'prgm') {
      const at = String(this.pointer).padStart(3, '0')
      if (this.pointer === 0) return { mantissa: at, exponent: '', blinking: false }
      const codes = keyCodes(this.program[this.pointer - 1]!)
      const last = codes.pop()!
      return { mantissa: [at, ...codes].join(' '), exponent: last, blinking: false }
    }
    if (this.frames[0]) return this.frames[0].display
    if (this.error) return { mantissa: 'Error', exponent: '', blinking: false }
    const e = this.entry
    if (e && !this.running) {
      const digits = e.digits.includes('.') ? e.digits : `${e.digits}.`
      const exponent = e.exponent === null ? '' : (e.exponentNegative ? '-' : '') + e.exponent
      return { mantissa: (e.negative ? '-' : '') + digits, exponent, blinking: false }
    }
    return { ...this.shown(), blinking: this.running }
  }

  get displayText(): string {
    const d = this.display
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  toJSON() {
    const { x, y, z, t, lastX, r, angle, format, flags, program, pointer, mode } = this
    return { x, y, z, t, lastX, r, angle, format, flags, program, pointer, mode }
  }

  static fromJSON(raw: unknown): Calculator67 {
    const c = new Calculator67()
    const s = (raw ?? {}) as Record<string, unknown>
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
    c.loadProgram(s as unknown as ProgramCard)
    for (const k of ['x', 'y', 'z', 't', 'lastX'] as const) c[k] = num(s[k])
    if (Array.isArray(s.r)) c.r = c.r.map((_, i) => num((s.r as unknown[])[i]))
    if (s.mode === 'prgm') c.mode = 'prgm'
    c.pointer = Math.min(STEPS, Math.max(0, Math.trunc(num(s.pointer))))
    c.lift = true
    return c
  }
}

/** FIX, SCI or ENG. FIX turns to full scientific notation for numbers it cannot show. */
export function format67(v: number, f: Format67): { mantissa: string; exponent: string } {
  if (f.style === 'eng') {
    const [m = '0', e = '0'] = v.toExponential(f.places).split('e')
    const exp = Number(e)
    const three = Math.floor(exp / 3) * 3
    const whole = exp - three + 1
    const digits = m.replace(/[-.]/g, '').padEnd(whole, '0')
    const mantissa = `${v < 0 ? '-' : ''}${digits.slice(0, whole)}.${digits.slice(whole)}`
    return { mantissa, exponent: (three < 0 ? '-' : '') + String(Math.abs(three)).padStart(2, '0') }
  }
  if (f.style === 'fix') {
    const fix: Format = { style: 'fix', places: f.places }
    const shown = formatValue(v, fix)
    if (v !== 0 && shown.exponent === '' && Number(shown.mantissa) === 0) return formatValue(v, { style: 'sci', places: 9 })
    return shown
  }
  return formatValue(v, { style: 'sci', places: f.places })
}

/** Cosines and sines that should be zero come out as tiny remainders. */
function clean(v: number): number {
  return Math.abs(v) < 1e-12 ? 0 : v
}
