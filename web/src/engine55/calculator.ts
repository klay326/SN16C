// HP-55-style engine, written from the HP-55 Owner's Handbook: four-level stack, LAST X, twenty
// registers, statistics with linear regression, conversions, 49-line programs and a stopwatch.

import { entryValue, factorial, formatValue, fromDms, LARGEST, round10, toDms, type Entry, type Format } from '../classic/numeric'

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'

/** The keyboard, row by row; a key's program code is its row and column. */
export const ROWS = [
  ['sigma', 'pow', 'recip', 'pct', 'bst'],
  ['yhat', 'swap', 'roll', 'fix', 'sst'],
  ['f', 'g', 'sto', 'rcl', 'gto'],
  ['enter', 'chs', 'eex', 'clx'],
  ['sub', 'd7', 'd8', 'd9'],
  ['add', 'd4', 'd5', 'd6'],
  ['mul', 'd1', 'd2', 'd3'],
  ['div', 'd0', 'dot', 'rs'],
] as const

export type Key55 = (typeof ROWS)[number][number]
export type Mode = 'run' | 'prgm' | 'timer'
export type AngleMode = 'deg' | 'rad' | 'grd'
/** A program line: one keycode, or a branch with its two-digit target. */
export type Line = Key55 | { goto: number }
export interface Display55 { mantissa: string; exponent: string; blinking: boolean }

type Op = 'add' | 'sub' | 'mul' | 'div'
type Pending = { kind: 'fix' } | { kind: 'sci' } | { kind: 'sto' | 'rcl'; op: Op | null; dot: boolean } | { kind: 'gto'; digits: string }

const HALF_TURN: Record<AngleMode, number> = { deg: 180, rad: Math.PI, grd: 200 }
const isOp = (k: string): k is Op => k === 'add' || k === 'sub' || k === 'mul' || k === 'div'
const digitOf = (k: Key55): number | null => (k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)
/** 100 hours in milliseconds. */
const TIMER_SPAN = 360_000_000

/** The metric side of each digit key: English x factor = metric. */
const CONVERSIONS: Partial<Record<Key55, number>> = {
  d3: 1055.055853, d4: 0.45359237, d5: 4.448221615, d7: 25.4, d8: 0.3048, d9: 3.785411784,
}

export function keyCode(key: Key55): string {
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

const emptyProgram = (): Line[] => Array.from({ length: 50 }, () => ({ goto: 0 }))

export class Calculator55 {
  x = 0
  y = 0
  z = 0
  t = 0
  lastX = 0
  /** R0-R9 are indexes 0-9; R.0-R.9 are 10-19. */
  r: number[] = new Array<number>(20).fill(0)
  angle: AngleMode = 'deg'
  format: Format = { style: 'fix', places: 2 }
  mode: Mode = 'run'
  program: Line[] = emptyProgram()
  pointer = 0
  running = false
  error = false
  private entry: Entry | null = null
  private lift = false
  private prefix: 'f' | 'g' | null = null
  private pending: Pending | null = null
  private elapsed = 0
  private startedAt: number | null = null
  private hundredths = true
  private split: number | null = null

  constructor(private readonly now: () => number = () => Date.now()) {}

  /** The prefix key waiting for the rest of its sequence. */
  get armed(): Key55 | null {
    if (this.prefix) return this.prefix
    const p = this.pending
    if (!p) return null
    return p.kind === 'sto' || p.kind === 'rcl' || p.kind === 'gto' ? p.kind : 'fix'
  }

  get timerRunning(): boolean {
    return this.startedAt !== null
  }

  press(key: Key55): void {
    if (this.mode === 'timer') return this.timerKey(key)
    if (this.mode === 'prgm') return this.record(key)
    if (this.running) {
      this.running = false
      return
    }
    if (this.error) {
      this.error = false
      return
    }
    if (this.pending?.kind === 'gto') {
      const d = digitOf(key)
      if (d !== null) {
        this.pending.digits += d
        if (this.pending.digits.length === 2) {
          const target = Number(this.pending.digits)
          this.pending = null
          if (target < 50) this.pointer = target
        }
        return
      }
      this.pending = null
    }
    switch (key) {
      case 'rs':
        this.entry = null
        this.prefix = null
        this.lift = true
        if (this.timerRunning) return this.stopIntoX()
        this.pointer = this.startLine()
        this.running = this.pointer !== 0
        return
      case 'sst': {
        this.pointer = this.startLine()
        this.running = true
        this.step()
        this.running = false
        return
      }
      case 'bst':
        this.entry = null
        this.prefix = null
        this.pending = null
        this.pointer = 0
        return
      case 'gto':
        this.entry = null
        this.prefix = null
        this.pending = { kind: 'gto', digits: '' }
        return
    }
    this.execute(key)
  }

  /** Runs one program line while `running`. */
  step(): void {
    if (!this.running) return
    const at = this.pointer
    const line = this.program[at]!
    let next = (at + 1) % 50
    if (at === 0) {
      this.running = false
      return
    }
    if (typeof line !== 'string') {
      const test = this.prefix
      this.prefix = null
      this.pending = null
      this.entry = null
      const taken = test === null || (test === 'f' ? this.x <= this.y : this.x === this.y)
      if (taken) next = line.goto
    } else if (line === 'rs') {
      this.entry = null
      this.lift = true
      this.running = false
      return
    } else if (line !== 'bst' && line !== 'sst' && line !== 'gto') {
      this.execute(line)
      if (this.error) {
        this.running = false
        return
      }
    }
    this.pointer = next
    if (next === 0) {
      this.running = false
      this.entry = null
      this.lift = true
    }
  }

  setMode(mode: Mode): void {
    if (mode === this.mode) return
    this.running = false
    this.prefix = null
    this.pending = null
    this.entry = null
    const was = this.mode
    this.mode = mode
    if (mode === 'timer') {
      this.split = null
      if (!this.timerRunning) this.elapsed = parseTime(this.x)
    } else if (was === 'timer' && !this.timerRunning) this.timeIntoX()
  }

  private startLine(): number {
    const at = this.pointer
    return at === 0 || this.program[at] === 'rs' ? (at + 1) % 50 : at
  }

  private record(key: Key55): void {
    if (key === 'sst') {
      this.pending = null
      this.pointer = (this.pointer + 1) % 50
      return
    }
    if (key === 'bst') {
      this.pending = null
      this.pointer = Math.max(0, this.pointer - 1)
      return
    }
    if (this.pending?.kind === 'gto') {
      const d = digitOf(key)
      if (d !== null) {
        this.pending.digits += d
        if (this.pending.digits.length === 2) {
          const target = Number(this.pending.digits)
          this.pending = null
          if (target < 50) this.write({ goto: target })
        }
        return
      }
      this.pending = null
    }
    if (key === 'gto') this.pending = { kind: 'gto', digits: '' }
    else this.write(key)
  }

  private write(line: Line): void {
    if (this.pointer >= 49) return
    this.pointer += 1
    this.program[this.pointer] = line
  }

  private execute(key: Key55): void {
    if (key === 'f' || key === 'g') {
      this.prefix = key
      return
    }
    const digit = digitOf(key)
    const pending = this.pending
    if (pending && pending.kind !== 'gto') {
      this.pending = null
      if (pending.kind === 'fix' || pending.kind === 'sci') {
        if (digit !== null) {
          this.format = { style: pending.kind, places: digit }
          return
        }
      } else if (digit !== null) {
        const n = pending.dot ? digit + 10 : digit
        // Register arithmetic reaches R0-R9 only.
        return this.register(pending.kind, pending.op, n)
      } else if (!this.prefix && isOp(key) && pending.op === null && !pending.dot) {
        this.pending = { ...pending, op: key }
        return
      } else if (!this.prefix && key === 'dot' && pending.op === null && !pending.dot) {
        this.pending = { ...pending, dot: true }
        return
      } else if (!this.prefix && key === 'sigma' && pending.kind === 'rcl' && pending.op === null) {
        this.entry = null
        this.lastX = this.x
        this.x = this.r[11]!
        this.y = this.r[13]!
        this.lift = true
        return
      }
    }
    const prefix = this.prefix
    this.prefix = null
    if (prefix) return this.shifted(prefix, key)
    if (digit !== null) return this.type(String(digit))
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
    }
    this.entry = null
    switch (key) {
      case 'fix': this.pending = { kind: 'fix' }; return
      case 'sto': this.pending = { kind: 'sto', op: null, dot: false }; return
      case 'rcl': this.pending = { kind: 'rcl', op: null, dot: false }; return
      case 'enter':
        this.push()
        this.lift = false
        return
      case 'clx':
        this.x = 0
        this.lift = false
        return
      case 'sigma': return this.accumulate(1)
      case 'swap': [this.x, this.y] = [this.y, this.x]; break
      case 'roll': [this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]; break
      case 'add': case 'sub': case 'mul': case 'div': {
        const v = apply(key, this.y, this.x)
        if (v === null) return this.fail()
        this.drop(v)
        break
      }
      case 'pow':
        if (this.y < 0 || (this.y === 0 && this.x <= 0)) return this.fail()
        this.drop(Math.pow(this.y, this.x))
        break
      case 'recip': if (this.x === 0) return this.fail(); this.unary(1 / this.x); break
      case 'pct': this.unary((this.x * this.y) / 100); break
      case 'yhat': {
        const line = this.regression()
        if (!line) return this.fail()
        this.unary(line.a + line.b * this.x)
        break
      }
      default: return
    }
    this.lift = true
  }

  /** The gold (f) and blue (g) legends above a key. */
  private shifted(prefix: 'f' | 'g', key: Key55): void {
    this.entry = null
    const gold = prefix === 'f'
    const factor = CONVERSIONS[key]
    if (factor !== undefined) {
      this.unary(gold ? this.x / factor : this.x * factor)
      this.lift = true
      return
    }
    switch (key) {
      case 'd6': this.unary(gold ? this.x * 1.8 + 32 : (this.x - 32) / 1.8); break
      case 'd1':
        if (gold) this.unary(fromDms(this.x))
        else this.unary(toDms(this.x))
        break
      case 'd2': this.unary(gold ? (this.x / Math.PI) * 180 : (this.x / 180) * Math.PI); break
      case 'd0': {
        this.lastX = this.x
        if (gold) {
          const radians = (this.y / HALF_TURN[this.angle]) * Math.PI
          const r = this.x
          this.x = round10(r * clean(Math.cos(radians)))
          this.y = round10(r * clean(Math.sin(radians)))
        } else {
          const x = this.x
          this.x = round10(Math.hypot(x, this.y))
          this.y = round10((Math.atan2(this.y, x) / Math.PI) * HALF_TURN[this.angle])
        }
        break
      }
      case 'dot': if (!gold) return; this.enterValue(round10(Math.PI)); break
      case 'sigma': if (!gold) return; return this.accumulate(-1)
      case 'pow': this.trig('sin', gold); if (this.error) return; break
      case 'recip': this.trig('cos', gold); if (this.error) return; break
      case 'pct': this.trig('tan', gold); if (this.error) return; break
      case 'swap':
        if (gold) { if (this.x <= 0) return this.fail(); this.unary(Math.log(this.x)) } else this.unary(Math.exp(this.x))
        break
      case 'roll':
        if (gold) { if (this.x <= 0) return this.fail(); this.unary(Math.log10(this.x)) } else this.unary(Math.pow(10, this.x))
        break
      case 'chs':
        if (gold) { if (this.x < 0) return this.fail(); this.unary(Math.sqrt(this.x)) } else this.unary(this.x * this.x)
        break
      case 'eex':
        if (!gold) return
        if (this.x < 0 || !Number.isInteger(this.x)) return this.fail()
        this.unary(this.x > 69 ? LARGEST : factorial(this.x))
        break
      case 'fix': if (gold) this.pending = { kind: 'sci' }; return
      case 'rcl': if (!gold) return; this.enterValue(this.lastX); break
      case 'sto': {
        const [n, sx, sxx, sy, syy] = [this.r[10]!, this.r[11]!, this.r[12]!, this.r[13]!, this.r[14]!]
        if (gold) {
          if (n <= 0) return this.fail()
          this.pair(sx / n, sy / n)
        } else {
          if (n <= 1) return this.fail()
          const s = (sum: number, squares: number) => Math.sqrt(Math.max(0, (squares - (sum * sum) / n) / (n - 1)))
          this.pair(s(sx, sxx), s(sy, syy))
        }
        break
      }
      case 'yhat': {
        if (!gold) return
        const line = this.regression()
        if (!line) return this.fail()
        this.pair(line.a, line.b)
        break
      }
      case 'enter': {
        const sum = fromDms(this.y) + (gold ? 1 : -1) * fromDms(this.x)
        this.drop(toDms(sum))
        break
      }
      case 'clx':
        this.x = this.y = this.z = this.t = 0
        this.r.fill(0, gold ? 0 : 10, gold ? 10 : 20)
        this.lift = false
        return
      case 'sub': if (gold) this.angle = 'deg'; return
      case 'add': if (gold) this.angle = 'rad'; return
      case 'mul': if (gold) this.angle = 'grd'; return
      default: return
    }
    this.lift = true
  }

  private trig(fn: 'sin' | 'cos' | 'tan', direct: boolean): void {
    const half = HALF_TURN[this.angle]
    if (!direct) {
      if (fn !== 'tan' && Math.abs(this.x) > 1) return this.fail()
      const f = fn === 'sin' ? Math.asin : fn === 'cos' ? Math.acos : Math.atan
      return this.unary((f(this.x) / Math.PI) * half)
    }
    const radians = ((this.x % (2 * half)) / half) * Math.PI
    if (fn === 'sin') return this.unary(clean(Math.sin(radians)))
    if (fn === 'cos') return this.unary(clean(Math.cos(radians)))
    this.unary(clean(Math.cos(radians)) === 0 ? LARGEST : clean(Math.tan(radians)))
  }

  private regression(): { a: number; b: number } | null {
    const [n, sx, sxx, sy, sxy] = [this.r[10]!, this.r[11]!, this.r[12]!, this.r[13]!, this.r[15]!]
    const d = n * sxx - sx * sx
    if (n <= 0 || d === 0) return null
    return { a: (sy * sxx - sx * sxy) / d, b: (n * sxy - sx * sy) / d }
  }

  private register(kind: 'sto' | 'rcl', op: Op | null, n: number): void {
    this.entry = null
    this.prefix = null
    if (kind === 'sto') {
      const v = op === null ? this.x : apply(op, this.r[n]!, this.x)
      if (v === null) return this.fail()
      this.r[n] = round10(v)
    } else if (op === null) {
      this.enterValue(this.r[n]!)
    } else {
      const v = apply(op, this.x, this.r[n]!)
      if (v === null) return this.fail()
      this.unary(v)
    }
    this.lift = true
  }

  private accumulate(sign: 1 | -1): void {
    const { x, y, r } = this
    const add = (i: number, v: number) => (r[i] = round10(r[i]! + sign * v))
    add(10, 1)
    add(11, x)
    add(12, x * x)
    add(13, y)
    add(14, y * y)
    add(15, x * y)
    this.lastX = x
    this.x = r[10]!
    this.lift = false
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

  /** Two results, in X and Y. */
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

  /** Milliseconds on the stopwatch. */
  private time(): number {
    return (this.elapsed + (this.startedAt === null ? 0 : this.now() - this.startedAt)) % TIMER_SPAN
  }

  private timerKey(key: Key55): void {
    const digit = digitOf(key)
    if (key === 'rs') {
      this.split = null
      if (this.startedAt === null) this.startedAt = this.now()
      else {
        this.elapsed = this.time()
        this.startedAt = null
      }
    } else if (key === 'clx') {
      this.startedAt = null
      this.elapsed = 0
      this.split = null
    } else if (key === 'eex') this.hundredths = !this.hundredths
    else if (digit !== null) {
      if (this.timerRunning) this.r[digit] = timeValue(this.time())
      else this.split = this.r[digit]!
    }
  }

  private timeIntoX(): void {
    this.x = timeValue(this.time())
    this.format = { style: 'fix', places: 6 }
    this.lift = true
  }

  private stopIntoX(): void {
    this.elapsed = this.time()
    this.startedAt = null
    this.timeIntoX()
  }

  get display(): Display55 {
    if (this.mode === 'timer') {
      const ms = this.split === null ? this.time() : parseTime(this.split)
      const [h, m, s, hs] = timeParts(ms).map((n) => String(n).padStart(2, '0'))
      return { mantissa: `${h}.${m}.${s}`, exponent: this.hundredths ? hs! : '', blinking: false }
    }
    if (this.mode === 'prgm') {
      const at = this.pointer
      const mantissa = `${String(at).padStart(2, '0')}.`
      if (this.pending?.kind === 'gto') return { mantissa, exponent: '-', blinking: false }
      if (at === 0) return { mantissa, exponent: '', blinking: false }
      const line = this.program[at]!
      const code = typeof line === 'string' ? keyCode(line) : `-${String(line.goto).padStart(2, '0')}`
      return { mantissa, exponent: code, blinking: false }
    }
    const e = this.entry
    if (e && !this.error && !this.running) {
      const digits = e.digits.includes('.') ? e.digits : `${e.digits}.`
      const exponent = e.exponent === null ? '' : (e.exponentNegative ? '-' : '') + e.exponent
      return { mantissa: (e.negative ? '-' : '') + digits, exponent, blinking: false }
    }
    return { ...formatValue(this.x, this.format), blinking: this.error || this.running }
  }

  get displayText(): string {
    const d = this.display
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  toJSON() {
    const { x, y, z, t, lastX, r, angle, format, program, pointer, mode } = this
    return { x, y, z, t, lastX, r, angle, format, program, pointer, mode }
  }

  static fromJSON(raw: unknown, now?: () => number): Calculator55 {
    const c = new Calculator55(now)
    const s = (raw ?? {}) as Record<string, unknown>
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
    for (const k of ['x', 'y', 'z', 't', 'lastX'] as const) c[k] = num(s[k])
    if (Array.isArray(s.r)) c.r = c.r.map((_, i) => num((s.r as unknown[])[i]))
    if (s.angle === 'rad' || s.angle === 'grd') c.angle = s.angle
    if (s.mode === 'prgm' || s.mode === 'timer') c.mode = s.mode
    const f = s.format as Partial<Format> | undefined
    if (f && (f.style === 'fix' || f.style === 'sci') && typeof f.places === 'number') c.format = { style: f.style, places: f.places }
    if (Array.isArray(s.program)) {
      const keys = ROWS.flat() as string[]
      c.program = c.program.map((blank, i) => {
        const line = (s.program as unknown[])[i]
        if (typeof line === 'string' && keys.includes(line)) return line as Key55
        const goto = (line as { goto?: unknown } | undefined)?.goto
        return typeof goto === 'number' && goto >= 0 && goto < 50 ? { goto } : blank
      })
    }
    c.pointer = Math.min(49, Math.max(0, Math.trunc(num(s.pointer))))
    c.lift = true
    return c
  }
}

/** Cosines and sines that should be zero come out as tiny remainders. */
function clean(v: number): number {
  return Math.abs(v) < 1e-12 ? 0 : v
}

function timeParts(ms: number): [number, number, number, number] {
  const total = Math.floor(ms / 10 + 1e-6)
  return [Math.floor(total / 360000), Math.floor(total / 6000) % 60, Math.floor(total / 100) % 60, total % 100]
}

/** Milliseconds to HH.MMSShh. */
function timeValue(ms: number): number {
  const [h, m, s, hs] = timeParts(ms)
  return round10(h + m / 100 + s / 10000 + hs / 1e6)
}

/** HH.MMSShh to milliseconds; anything that is not a time reads as zero. */
function parseTime(v: number): number {
  const units = Math.floor(v * 1e6 + 1e-3)
  const h = Math.floor(units / 1e6)
  const m = Math.floor(units / 1e4) % 100
  const s = Math.floor(units / 100) % 100
  if (v < 0 || h > 99 || m > 59 || s > 59) return 0
  return ((h * 3600 + m * 60 + s) * 100 + (units % 100)) * 10
}
