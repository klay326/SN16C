// HP-65-style engine, written from the HP-65 Owner's Handbook: four-level stack, LAST X, nine
// registers and 100-step programs with labels, one level of subroutine, flags and tests.

import { entryValue, factorial, formatValue, fromDms, LARGEST, round10, toDms, type Entry, type Format } from '../classic/numeric'

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'

/** The keyboard, row by row; a key's program code is its row and column. */
export const ROWS = [
  ['a', 'b', 'c', 'd', 'e'],
  ['dsp', 'gto', 'lbl', 'rtn', 'sst'],
  ['f', 'finv', 'sto', 'rcl', 'g'],
  ['enter', 'chs', 'eex', 'clx'],
  ['sub', 'd7', 'd8', 'd9'],
  ['add', 'd4', 'd5', 'd6'],
  ['mul', 'd1', 'd2', 'd3'],
  ['div', 'd0', 'dot', 'rs'],
] as const

export type Key65 = (typeof ROWS)[number][number]
export type Mode = 'run' | 'prgm'
export type AngleMode = 'deg' | 'rad' | 'grd'
/** One program location: a key, or a merged pair. */
export type Step = Key65[]
export interface Display65 { mantissa: string; exponent: string; blinking: boolean }

export const STEPS = 100
type Op = 'add' | 'sub' | 'mul' | 'div'
type Shift = 'f' | 'finv' | 'g'
type Label = Key65
type Pending =
  | { kind: 'dsp'; fix: boolean }
  | { kind: 'sto'; op: Op | null }
  | { kind: 'rcl' }
  | { kind: 'gto' }
  | { kind: 'lbl' }

const HALF_TURN: Record<AngleMode, number> = { deg: 180, rad: Math.PI, grd: 200 }
const isOp = (k: string): k is Op => k === 'add' || k === 'sub' || k === 'mul' || k === 'div'
const digitOf = (k: Key65): number | null => (k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)
const isTopKey = (k: Key65): boolean => k.length === 1 && 'abcde'.includes(k)
const isShift = (k: Key65): k is Shift => k === 'f' || k === 'finv' || k === 'g'
/** The keys the handbook lists as sharing one location with a preceding g. */
const MERGES_WITH_G = new Set<Key65>(['d0', 'd1', 'd7', 'd8', 'd9', 'dsp', 'gto', 'lbl', 'rtn'])

export function keyCode(key: Key65): string {
  const d = digitOf(key)
  if (d !== null) return `0${d}`
  const row = ROWS.findIndex((r) => (r as readonly string[]).includes(key))
  return `${row + 1}${(ROWS[row]! as readonly string[]).indexOf(key) + 1}`
}

function apply(op: Op, a: number, b: number): number | null {
  if (op === 'add') return a + b
  if (op === 'sub') return a - b
  if (op === 'mul') return a * b
  return b === 0 ? null : a / b
}

const NOP: Step = ['g', 'd1']
const blank = (): Step[] => Array.from({ length: STEPS }, () => [...NOP])
const isNop = (s: Step) => s.join() === NOP.join()

/** What the top-row keys do when the calculator is switched on: 1/x, √x, yˣ, R↓, x⇄y. */
export function defaultProgram(): Step[] {
  const steps: Step[] = [
    ['lbl'], ['a'], ['g'], ['d4'], ['rtn'],
    ['lbl'], ['b'], ['f'], ['d9'], ['rtn'],
    ['lbl'], ['c'], ['g'], ['d5'], ['rtn'],
    ['lbl'], ['d'], ['g', 'd8'], ['rtn'],
    ['lbl'], ['e'], ['g', 'd7'], ['rtn'],
  ]
  return [...steps, ...blank()].slice(0, STEPS)
}

export class Calculator65 {
  x = 0
  y = 0
  z = 0
  t = 0
  lastX = 0
  /** R1-R9 are indexes 1-9. */
  r: number[] = new Array<number>(10).fill(0)
  angle: AngleMode = 'deg'
  format: Format = { style: 'fix', places: 2 }
  flags: [boolean, boolean] = [false, false]
  mode: Mode = 'run'
  /** Locations 1-100 are program[0..99]. */
  program: Step[] = defaultProgram()
  /** The location on show; 0 is the top of memory. */
  pointer = 0
  running = false
  error = false
  private entry: Entry | null = null
  private lift = false
  private prefix: Shift | null = null
  private pending: Pending | null = null
  private returnTo: number | null = null
  private skip = false
  /** The location just recorded is a bare prefix that the next key may join. */
  private open = false

  /** The prefix key waiting for the rest of its sequence. */
  get armed(): Key65 | null {
    return this.prefix ?? this.pending?.kind ?? null
  }

  press(key: Key65): void {
    if (this.mode === 'prgm') return this.record(key)
    if (this.running) {
      this.running = false
      return
    }
    if (this.error) {
      this.error = false
      return
    }
    if (key === 'sst' && !this.prefix && !this.pending) return this.singleStep()
    this.handle(key, false)
  }

  setMode(mode: Mode): void {
    if (mode === this.mode) return
    this.mode = mode
    this.running = false
    this.error = false
    this.prefix = null
    this.pending = null
    this.entry = null
    this.open = false
  }

  /** Runs one program location while `running`. */
  step(): void {
    if (!this.running) return
    this.pointer = (this.pointer % STEPS) + 1
    this.skip = false
    // The step after LBL is only a name, even when a branch lands between the two.
    if (this.program[this.pointer - 2]?.join() === 'lbl') {
      this.pending = null
      return
    }
    for (const key of this.program[this.pointer - 1]!) {
      this.handle(key, true)
      if (this.error) {
        this.running = false
        return
      }
    }
    if (this.skip) this.pointer = ((this.pointer + 1) % STEPS) + 1
  }

  private singleStep(): void {
    this.running = true
    this.step()
    // A call to a labelled function runs to its return as one step.
    for (let i = 0; i < 10_000 && this.running && this.returnTo !== null; i++) this.step()
    this.running = false
  }

  /** One key, typed by hand or read from program memory. */
  private handle(key: Key65, inProgram: boolean): void {
    const digit = digitOf(key)
    const pending = this.pending
    if (pending) {
      this.pending = null
      if (pending.kind === 'lbl' && (digit !== null || isTopKey(key))) return
      if (pending.kind === 'gto' && (digit !== null || isTopKey(key))) return this.goto(key)
      if (pending.kind === 'dsp') {
        if (digit !== null) {
          this.format = { style: pending.fix ? 'fix' : 'sci', places: digit }
          return
        }
        if (key === 'dot' && !pending.fix) {
          this.pending = { kind: 'dsp', fix: true }
          return
        }
      }
      if (pending.kind === 'sto' || pending.kind === 'rcl') {
        if (digit !== null) {
          if (digit > 0) this.register(pending.kind, pending.kind === 'sto' ? pending.op : null, digit)
          return
        }
        if (pending.kind === 'sto' && pending.op === null && isOp(key)) {
          this.pending = { kind: 'sto', op: key }
          return
        }
      }
    }

    if (isShift(key)) {
      this.prefix = key
      return
    }
    const prefix = this.prefix
    this.prefix = null
    if (prefix) return this.shifted(prefix, key)

    if (digit !== null) return this.type(String(digit))
    if (isTopKey(key)) return this.call(key, inProgram)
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
      case 'rs':
        if (inProgram) {
          // A number the program keyed in as a prompt is overwritten by what is typed next.
          if (this.entry) this.lift = false
          this.entry = null
          this.running = false
        } else {
          this.entry = null
          this.running = true
        }
        return
      case 'rtn':
        this.entry = null
        if (!inProgram) {
          this.pointer = 0
          this.returnTo = null
        } else if (this.returnTo !== null) {
          this.pointer = this.returnTo
          this.returnTo = null
        } else this.running = false
        return
      case 'sst': return
    }
    this.entry = null
    switch (key) {
      case 'dsp': this.pending = { kind: 'dsp', fix: false }; return
      case 'gto': this.pending = { kind: 'gto' }; return
      case 'lbl': this.pending = { kind: 'lbl' }; return
      case 'sto': this.pending = { kind: 'sto', op: null }; return
      case 'rcl': this.pending = { kind: 'rcl' }; return
      case 'enter':
        this.push()
        this.lift = false
        return
      case 'clx':
        this.x = 0
        this.lift = false
        return
      case 'add': case 'sub': case 'mul': case 'div': {
        const v = apply(key, this.y, this.x)
        if (v === null) return this.fail()
        this.drop(v)
        break
      }
    }
    this.lift = true
  }

  private shifted(prefix: Shift, key: Key65): void {
    this.entry = null
    if (prefix === 'g') return this.blue(key)
    const inverse = prefix === 'finv'
    switch (key) {
      case 'enter': return // f PREFIX only cancels a prefix.
      case 'chs': this.x = this.y = this.z = this.t = 0; return
      case 'eex': this.r.fill(0); return
      case 'clx':
        this.x = 0
        this.lift = false
        return
      case 'sub': this.flags[0] = !inverse; return
      case 'mul': this.flags[1] = !inverse; return
      // TF: f skips when the flag is off, f⁻¹ when it is on.
      case 'add': this.skip = this.flags[0] === inverse; return
      case 'div': this.skip = this.flags[1] === inverse; return
      case 'd7':
        if (inverse) this.unary(Math.exp(this.x))
        else { if (this.x <= 0) return this.fail(); this.unary(Math.log(this.x)) }
        break
      case 'd8':
        if (inverse) this.unary(Math.pow(10, this.x))
        else { if (this.x <= 0) return this.fail(); this.unary(Math.log10(this.x)) }
        break
      case 'd9':
        if (inverse) this.unary(this.x * this.x)
        else { if (this.x < 0) return this.fail(); this.unary(Math.sqrt(this.x)) }
        break
      case 'd4': this.trig('sin', inverse); break
      case 'd5': this.trig('cos', inverse); break
      case 'd6': this.trig('tan', inverse); break
      case 'd1': this.polar(inverse); break
      case 'd2': this.drop(toDms(fromDms(this.y) + (inverse ? -1 : 1) * fromDms(this.x))); break
      case 'd3': {
        const half = HALF_TURN[this.angle]
        if (inverse) this.unary((fromDms(this.x) / 180) * half)
        else this.unary(toDms((this.x / half) * 180))
        break
      }
      case 'd0': this.octal(inverse); break
      case 'dot': this.unary(inverse ? this.x - Math.trunc(this.x) : Math.trunc(this.x)); break
      default: return
    }
    if (!this.error) this.lift = true
  }

  private blue(key: Key65): void {
    switch (key) {
      case 'enter': this.angle = 'deg'; return
      case 'chs': this.angle = 'rad'; return
      case 'eex': this.angle = 'grd'; return
      case 'clx':
        this.x = 0
        this.lift = false
        return
      case 'd7': [this.x, this.y] = [this.y, this.x]; break
      case 'd8': [this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]; break
      case 'd9': [this.x, this.y, this.z, this.t] = [this.t, this.x, this.y, this.z]; break
      case 'd4': if (this.x === 0) return this.fail(); this.unary(1 / this.x); break
      case 'd5':
        if (this.y < 0 || (this.y === 0 && this.x <= 0)) return this.fail()
        this.drop(Math.pow(this.y, this.x))
        break
      case 'd6': this.unary(Math.abs(this.x)); break
      case 'd1': return
      case 'd2': this.enterValue(round10(Math.PI)); break
      case 'd3':
        if (this.x < 0 || !Number.isInteger(this.x)) return this.fail()
        this.unary(this.x > 69 ? LARGEST : factorial(this.x))
        break
      case 'd0': this.enterValue(this.lastX); break
      case 'dot': {
        const size = Math.abs(this.r[8]!)
        if (size >= 1 && size < 1e10) this.r[8] = round10(this.r[8]! - 1)
        this.skip = this.r[8] === 0
        return
      }
      case 'dsp': return this.test(this.x !== this.y)
      case 'gto': return this.test(this.x <= this.y)
      case 'lbl': return this.test(this.x === this.y)
      case 'rtn': return this.test(this.x > this.y)
      default: return
    }
    this.lift = true
  }

  private test(met: boolean): void {
    this.r[9] = 0
    this.skip = !met
  }

  private trig(fn: 'sin' | 'cos' | 'tan', inverse: boolean): void {
    const half = HALF_TURN[this.angle]
    if (inverse) {
      if (fn !== 'tan' && Math.abs(this.x) > 1) return this.fail()
      const f = fn === 'sin' ? Math.asin : fn === 'cos' ? Math.acos : Math.atan
      this.unary((f(this.x) / Math.PI) * half)
    } else {
      const radians = ((this.x % (2 * half)) / half) * Math.PI
      if (fn === 'sin') this.unary(clean(Math.sin(radians)))
      else if (fn === 'cos') this.unary(clean(Math.cos(radians)))
      else this.unary(clean(Math.cos(radians)) === 0 ? LARGEST : clean(Math.tan(radians)))
    }
    this.r[9] = 0
  }

  /** R→P takes y, x and leaves θ, r; the inverse goes back. */
  private polar(toRectangular: boolean): void {
    const half = HALF_TURN[this.angle]
    this.lastX = this.x
    if (toRectangular) {
      const radians = (this.y / half) * Math.PI
      const r = this.x
      this.x = round10(r * clean(Math.cos(radians)))
      this.y = round10(r * clean(Math.sin(radians)))
    } else {
      const x = this.x
      this.x = round10(Math.hypot(x, this.y))
      this.y = round10((Math.atan2(this.y, x) / Math.PI) * half)
    }
    this.r[9] = 0
  }

  private octal(toDecimal: boolean): void {
    const size = Math.abs(this.x)
    const limit = toDecimal ? 9999999999 : 1073741823
    if (!Number.isInteger(this.x) || size > limit) return this.fail()
    // The decimal direction also accepts 8 and 9, each place still worth a power of eight.
    const value = toDecimal
      ? [...String(size)].reduce((sum, d) => sum * 8 + Number(d), 0)
      : Number(size.toString(8))
    this.unary(Math.sign(this.x) * value)
  }

  private register(kind: 'sto' | 'rcl', op: Op | null, n: number): void {
    this.entry = null
    if (kind === 'rcl') this.enterValue(this.r[n]!)
    else {
      const v = op === null ? this.x : apply(op, this.r[n]!, this.x)
      if (v === null) return this.fail()
      this.r[n] = round10(v)
    }
    this.lift = true
  }

  /** The location of `LBL name`, searching downward from the pointer and round through the top. */
  private find(name: Label): number | null {
    for (let i = 0; i < STEPS; i++) {
      const at = (this.pointer + i) % STEPS
      if (this.program[at]!.join() === 'lbl' && this.program[(at + 1) % STEPS]!.join() === name) return at + 1
    }
    return null
  }

  private goto(name: Label): void {
    const at = this.find(name)
    if (at === null) return this.fail()
    this.pointer = at
  }

  private call(name: Label, inProgram: boolean): void {
    this.entry = null
    const at = this.find(name)
    if (at === null) return this.fail()
    // There is room to remember one return; a deeper call replaces it.
    this.returnTo = inProgram ? this.pointer : null
    this.pointer = at
    this.running = true
  }

  private record(key: Key65): void {
    if (key === 'sst') {
      this.open = false
      this.prefix = null
      this.pointer = (this.pointer + 1) % (STEPS + 1)
      return
    }
    if (this.prefix === 'g' && key === 'clx') {
      // DEL removes the prefix just recorded as well as the step on show before it.
      this.drop_g()
      return
    }
    if ((this.prefix === 'f' || this.prefix === 'finv') && key === 'clx') {
      this.program = blank()
      this.pointer = 0
      this.prefix = null
      this.open = false
      return
    }
    const last = this.open ? this.program[this.pointer - 1]! : null
    const prefix = last?.[0]
    const digit = digitOf(key)
    const merges =
      (prefix === 'g' && MERGES_WITH_G.has(key)) ||
      ((prefix === 'sto' || prefix === 'rcl') && digit !== null && digit >= 1 && digit <= 8)
    this.prefix = isShift(key) ? key : null
    if (merges) {
      last!.push(key)
      this.open = false
      return
    }
    this.open = false
    if (this.pointer >= STEPS) return
    this.program.splice(this.pointer, 0, [key])
    this.program.length = STEPS
    this.pointer += 1
    this.open = key === 'g' || key === 'sto' || key === 'rcl'
  }

  /** `g DEL`: the `g` already in memory goes, then the step it followed. */
  private drop_g(): void {
    this.prefix = null
    this.open = false
    for (let i = 0; i < 2 && this.pointer > 0; i++) {
      this.program.splice(this.pointer - 1, 1)
      this.program.push([...NOP])
      this.pointer -= 1
    }
  }

  /** Reads a program card. */
  loadProgram(steps: unknown): void {
    const keys = ROWS.flat() as string[]
    const given = Array.isArray(steps) ? steps : []
    this.program = blank().map((nop, i) => {
      const s = given[i]
      return Array.isArray(s) && s.length >= 1 && s.length <= 2 && s.every((k) => keys.includes(k as string))
        ? ([...s] as Step)
        : nop
    })
    this.pointer = 0
    this.returnTo = null
    this.running = false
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

  get display(): Display65 {
    if (this.mode === 'prgm') {
      const full = !isNop(this.program[STEPS - 1]!)
      const marker = this.pointer === STEPS ? '--' : full ? '-' : ''
      const mantissa = this.pointer === 0 ? '00 00' : this.program[this.pointer - 1]!.map(keyCode).join(' ')
      return { mantissa, exponent: marker, blinking: false }
    }
    if (this.error) return { ...formatValue(0, this.format), blinking: true }
    const e = this.entry
    if (e && !this.running) {
      const digits = e.digits.includes('.') ? e.digits : `${e.digits}.`
      const exponent = e.exponent === null ? '' : (e.exponentNegative ? '-' : '') + e.exponent
      return { mantissa: (e.negative ? '-' : '') + digits, exponent, blinking: false }
    }
    return { ...formatValue(this.x, this.format), blinking: this.running }
  }

  get displayText(): string {
    const d = this.display
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  toJSON() {
    const { x, y, z, t, lastX, r, angle, format, flags, program, pointer, mode } = this
    return { x, y, z, t, lastX, r, angle, format, flags, program, pointer, mode }
  }

  static fromJSON(raw: unknown): Calculator65 {
    const c = new Calculator65()
    const s = (raw ?? {}) as Record<string, unknown>
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
    for (const k of ['x', 'y', 'z', 't', 'lastX'] as const) c[k] = num(s[k])
    if (Array.isArray(s.r)) c.r = c.r.map((_, i) => num((s.r as unknown[])[i]))
    if (s.angle === 'rad' || s.angle === 'grd') c.angle = s.angle
    if (s.mode === 'prgm') c.mode = 'prgm'
    const f = s.format as Partial<Format> | undefined
    if (f && (f.style === 'fix' || f.style === 'sci') && typeof f.places === 'number') c.format = { style: f.style, places: f.places }
    if (Array.isArray(s.flags)) c.flags = [s.flags[0] === true, s.flags[1] === true]
    if (Array.isArray(s.program)) c.loadProgram(s.program)
    c.pointer = Math.min(STEPS, Math.max(0, Math.trunc(num(s.pointer))))
    c.lift = true
    return c
  }
}

/** Cosines and sines that should be zero come out as tiny remainders. */
function clean(v: number): number {
  return Math.abs(v) < 1e-12 ? 0 : v
}
