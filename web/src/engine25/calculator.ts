// HP-25-style engine, written from the HP-25 Owner's Handbook: keystroke programs of 49 merged
// steps, four-level stack with LAST X, eight registers and statistics.

import { entryValue, fromDms, LARGEST, toDms, type Entry } from '../classic/numeric'
import { cap } from '../engine21/calculator'
import { format67 } from '../engine67/calculator'

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
export type Key25 =
  | Digit | 'sst' | 'bst' | 'gto' | 'f' | 'g' | 'swap' | 'rdn' | 'sto' | 'rcl' | 'splus'
  | 'enter' | 'chs' | 'eex' | 'clx' | 'sub' | 'add' | 'mul' | 'div' | 'dot' | 'rs'

export type Angle = 'deg' | 'rad' | 'grd'
export interface Format25 { style: 'fix' | 'sci' | 'eng'; places: number }
type Step = Key25[]

export const STEPS = 49
const EMPTY: Step = ['gto', 'd0', 'd0']

const digitOf = (k: Key25): number | null => (k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)
const ARITHMETIC: readonly Key25[] = ['add', 'sub', 'mul', 'div']

/** Keys are coded by row and position; digits by their value. */
export const CODES: Record<Key25 | 'gsb' | 'prx', string> = {
  prx: '65',
  sst: '11', bst: '12', gsb: '12', gto: '13', f: '14', g: '15', swap: '21', rdn: '22', sto: '23', rcl: '24', splus: '25',
  enter: '31', chs: '32', eex: '33', clx: '34', sub: '41', add: '51', mul: '61', div: '71', dot: '73', rs: '74',
  d0: '00', d1: '01', d2: '02', d3: '03', d4: '04', d5: '05', d6: '06', d7: '07', d8: '08', d9: '09',
}

/** Whether the keys so far make a whole instruction. */
function complete(keys: Step): boolean {
  const [a, b] = keys
  if (a === 'gto') return keys.length === 3
  if (a === 'rcl') return keys.length === 2
  if (a === 'sto') return keys.length === (b && ARITHMETIC.includes(b) ? 3 : 2)
  if (a === 'f') return keys.length === (b === 'sst' || b === 'bst' || b === 'gto' ? 3 : 2)
  if (a === 'g') return keys.length === 2
  return true
}

/** Whether `key` may follow the keys so far. */
function follows(keys: Step, key: Key25): boolean {
  const [a, b] = keys
  const d = digitOf(key)
  if (a === 'gto') return d !== null && (keys.length === 2 || d <= 4)
  if (a === 'rcl') return d !== null && d <= 7
  if (a === 'sto') return d !== null ? d <= 7 : keys.length === 1 && ARITHMETIC.includes(key)
  if (a === 'f' && keys.length === 2) return d !== null && (b === 'sst' || b === 'bst' || b === 'gto')
  return key !== 'f' && key !== 'g'
}

export class Calculator25 {
  x = 0
  y = 0
  z = 0
  t = 0
  lastX = 0
  memory = Array<number>(8).fill(0)
  program: Step[] = Array.from({ length: STEPS }, () => EMPTY)
  /** The step last executed or shown; 0 is the top of memory. */
  pc = 0
  programMode = false
  running = false
  angle: Angle = 'deg'
  format: Format25 = { style: 'fix', places: 2 }
  error = false
  /** Ticks left of a PAUSE. */
  pause = 0
  /** Set by a GTO from the keyboard: the step it names is the next to run. */
  protected resume = false
  protected keys: Step = []
  protected entry: Entry | null = null
  protected lift = false

  get armed(): Key25 | null {
    return this.keys[this.keys.length - 1] ?? null
  }

  press(key: Key25): void {
    if (this.running) {
      this.running = false
      this.pause = 0
      return
    }
    if (this.error) {
      this.error = false
      this.keys = []
      if (key === 'clx') return
    }
    if (this.keys.length) {
      if (follows(this.keys, key)) this.keys.push(key)
      else this.keys = [key]
    } else this.keys = [key]
    if (!complete(this.keys)) return
    const step = this.keys
    this.keys = []
    this.command(step)
  }

  /** A whole instruction from the keyboard. */
  protected command(step: Step): void {
    const [a, b] = step
    // f ENTER only clears a prefix.
    if (a === 'f' && b === 'enter') return
    if (this.programMode) {
      this.resume = false
      if (a === 'sst') this.pc = Math.min(STEPS, this.pc + 1)
      else if (a === 'bst') this.pc = Math.max(0, this.pc - 1)
      else if (a === 'f' && b === 'chs') {
        this.program = Array.from({ length: STEPS }, () => EMPTY)
        this.pc = 0
      } else if (this.pc < STEPS) this.program[this.pc++] = step
      return
    }
    if (a === 'gto') {
      this.jump(step)
      this.resume = true
      return
    }
    if (a === 'sst' || a === 'rs') this.startHere()
    if (a === 'f' && b === 'chs') {
      this.pc = 0
      this.resume = false
    } else if (a === 'bst') {
      this.pc = Math.max(0, this.pc - 1)
      this.resume = false
    } else if (a === 'sst') {
      if (this.pc >= STEPS) this.pc = 0
      this.execute(this.program[this.pc++]!)
      this.running = false
    } else if (a === 'rs') {
      this.entry = null
      this.running = true
    } else this.execute(step)
  }

  /** Runs one program step. */
  step(): void {
    if (!this.running) return
    if (this.pause > 0) {
      this.pause--
      return
    }
    if (this.pc >= STEPS) return this.halt()
    this.execute(this.program[this.pc++]!)
  }

  protected startHere(): void {
    if (this.resume && this.pc > 0) this.pc--
    this.resume = false
  }

  protected halt(): void {
    this.running = false
    this.pc = 0
    this.entry = null
  }

  protected jump(step: Step): void {
    this.pc = digitOf(step[1]!)! * 10 + digitOf(step[2]!)!
  }

  protected execute(step: Step): void {
    const [a, b, c] = step as [Key25, Key25?, Key25?]
    const digit = digitOf(a)
    if (digit !== null) return this.type(String(digit))
    if (a === 'dot') return this.type('.')
    if (a === 'eex') return this.exponent()
    if (a === 'chs') {
      const e = this.entry
      if (!e) this.x = -this.x
      else {
        if (e.exponent !== null) e.exponentNegative = !e.exponentNegative
        else e.negative = !e.negative
        this.x = entryValue(e)
      }
      return
    }
    this.entry = null
    switch (a) {
      case 'gto':
        this.jump(step)
        // Running onto GTO 00 is the automatic stop; otherwise the named step runs next.
        if (this.pc === 0) this.halt()
        else this.pc--
        return
      case 'rs': this.running = false; return
      case 'enter':
        this.push()
        this.lift = false
        return
      case 'clx':
        this.x = 0
        this.lift = false
        return
      case 'sto': return this.store(b!, c)
      case 'rcl': return this.put(this.memory[digitOf(b!)!]!)
      case 'splus': return this.accumulate(1)
      case 'swap': [this.x, this.y] = [this.y, this.x]; break
      case 'rdn': [this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]; break
      case 'add': this.drop(this.y + this.x); break
      case 'sub': this.drop(this.y - this.x); break
      case 'mul': this.drop(this.y * this.x); break
      case 'div':
        if (this.x === 0) return this.fail()
        this.drop(this.y / this.x)
        break
      case 'f': return this.gold(b!, c)
      case 'g': return this.blue(b!)
    }
    this.lift = true
  }

  protected gold(key: Key25, then?: Key25): void {
    switch (key) {
      case 'sst': case 'bst': case 'gto':
        this.format = { style: key === 'sst' ? 'fix' : key === 'bst' ? 'sci' : 'eng', places: digitOf(then!)! }
        break
      case 'swap': case 'rdn': {
        const [n, sy, , sxx, sx] = this.memory.slice(3) as [number, number, number, number, number]
        const syy = this.sumY2
        if (key === 'swap') {
          if (n === 0) return this.fail()
          this.y = cap(sy / n)
          this.lastX = this.x
          this.x = cap(sx / n)
        } else {
          const a = sxx - (sx * sx) / n
          const b = syy - (sy * sy) / n
          if (n < 2 || a < 0) return this.fail()
          this.y = cap(Math.sqrt(Math.max(0, b) / (n - 1)))
          this.lastX = this.x
          this.x = cap(Math.sqrt(a / (n - 1)))
        }
        break
      }
      case 'splus': return this.accumulate(-1)
      case 'eex':
        this.memory.fill(0)
        this.sumY2 = 0
        break
      case 'clx': this.x = this.y = this.z = this.t = 0; break
      case 'sub': if (this.x < this.y) break; return this.skip()
      case 'add': if (this.x >= this.y) break; return this.skip()
      case 'mul': if (this.x !== this.y) break; return this.skip()
      case 'div': if (this.x === this.y) break; return this.skip()
      case 'd7':
        if (this.x <= 0) return this.fail()
        this.unary(Math.log(this.x))
        break
      case 'd8':
        if (this.x <= 0) return this.fail()
        this.unary(Math.log10(this.x))
        break
      case 'd9': {
        const a = this.radians(this.y)
        const r = this.x
        this.lastX = this.x
        this.x = cap(r * clean(Math.cos(a)))
        this.y = cap(r * clean(Math.sin(a)))
        break
      }
      case 'd4': this.unary(clean(Math.sin(this.radians(this.x)))); break
      case 'd5': this.unary(clean(Math.cos(this.radians(this.x)))); break
      case 'd6': {
        const a = this.radians(this.x)
        this.unary(clean(Math.cos(a)) === 0 ? LARGEST : clean(Math.tan(a)))
        break
      }
      case 'd1': this.unary(Math.trunc(this.x)); break
      case 'd2':
        if (this.x < 0) return this.fail()
        this.unary(Math.sqrt(this.x))
        break
      case 'd3':
        if (this.y < 0 || (this.y === 0 && this.x <= 0)) return this.fail()
        this.lastX = this.x
        this.drop(Math.pow(this.y, this.x))
        break
      case 'd0': this.unary(toDms(this.x)); break
      case 'dot':
        this.put(this.lastX)
        return
      case 'rs': this.pause = this.running ? 25 : 0; return
      default: return
    }
    this.lift = true
  }

  protected blue(key: Key25): void {
    switch (key) {
      case 'swap': this.lastX = this.x; this.x = cap((this.y * this.x) / 100); break
      case 'rdn':
        if (this.x === 0) return this.fail()
        this.unary(1 / this.x)
        break
      case 'chs': this.angle = 'deg'; break
      case 'eex': this.angle = 'rad'; break
      case 'clx': this.angle = 'grd'; break
      case 'sub': if (this.x < 0) break; return this.skip()
      case 'add': if (this.x >= 0) break; return this.skip()
      case 'mul': if (this.x !== 0) break; return this.skip()
      case 'div': if (this.x === 0) break; return this.skip()
      case 'd7': this.unary(Math.exp(this.x)); break
      case 'd8': this.unary(Math.pow(10, this.x)); break
      case 'd9': {
        const { x, y } = this
        this.lastX = x
        this.x = cap(Math.hypot(x, y))
        this.y = cap(this.angleOf(Math.atan2(y, x)))
        break
      }
      case 'd4': case 'd5':
        if (Math.abs(this.x) > 1) return this.fail()
        this.unary(this.angleOf((key === 'd4' ? Math.asin : Math.acos)(this.x)))
        break
      case 'd6': this.unary(this.angleOf(Math.atan(this.x))); break
      case 'd1': this.unary(this.x - Math.trunc(this.x)); break
      case 'd2': this.unary(this.x * this.x); break
      case 'd3': this.unary(Math.abs(this.x)); break
      case 'd0': this.unary(fromDms(this.x)); break
      case 'dot':
        this.put(Math.PI)
        this.x = cap(Math.PI)
        return
      default: return
    }
    this.lift = true
  }

  /** A test that fails jumps over the next step; from the keyboard there is nothing to jump. */
  protected skip(): void {
    this.lift = true
    if (this.running && this.pc < STEPS) this.pc++
  }

  protected store(first: Key25, second?: Key25): void {
    if (!ARITHMETIC.includes(first)) this.memory[digitOf(first)!] = this.x
    else {
      const at = digitOf(second!)!
      const m = this.memory[at]!
      if (first === 'div' && this.x === 0) return this.fail()
      const v = first === 'add' ? m + this.x : first === 'sub' ? m - this.x : first === 'mul' ? m * this.x : m / this.x
      if (Math.abs(v) > LARGEST) return this.fail()
      this.memory[at] = cap(v)
    }
    this.lift = true
  }

  /** The sum of squares of y is kept out of sight, as no register is listed for it. */
  protected sumY2 = 0

  protected accumulate(sign: 1 | -1): void {
    const { x, y, memory: m } = this
    const add = (i: number, v: number) => (m[i] = cap(m[i]! + sign * v))
    add(3, 1)
    add(4, y)
    add(5, x * y)
    add(6, x * x)
    add(7, x)
    this.sumY2 = cap(this.sumY2 + sign * y * y)
    this.lastX = x
    this.x = m[3]!
    this.lift = false
  }

  protected put(v: number): void {
    if (this.lift) this.push()
    this.x = v
    this.lift = true
  }

  protected radians(v: number): number {
    if (this.angle === 'rad') return v
    const turn = this.angle === 'deg' ? 360 : 400
    return ((v % turn) / turn) * 2 * Math.PI
  }

  protected angleOf(radians: number): number {
    return this.angle === 'rad' ? radians : (radians / Math.PI) * (this.angle === 'deg' ? 180 : 200)
  }

  protected fail(): void {
    this.entry = null
    this.error = true
    this.running = false
  }

  protected push(): void {
    this.t = this.z
    this.z = this.y
    this.y = this.x
  }

  protected unary(v: number): void {
    this.lastX = this.x
    this.x = cap(v)
  }

  protected drop(v: number): void {
    // Callers that have not yet saved LAST X are the four arithmetic keys.
    this.lastX = this.x
    this.x = cap(v)
    this.y = this.z
    this.z = this.t
  }

  protected begin(digits: string): void {
    if (this.lift) this.push()
    this.entry = { digits, negative: false, exponent: null, exponentNegative: false }
    this.lift = true
  }

  protected exponent(): void {
    if (!this.entry) this.begin('1')
    const e = this.entry!
    e.exponent ??= '00'
    this.x = entryValue(e)
  }

  protected type(c: string): void {
    const e = this.entry
    if (!e) this.begin(c === '.' ? '0.' : c)
    else if (e.exponent !== null) {
      if (c === '.') return
      e.exponent = (e.exponent + c).slice(-2)
    } else {
      if (c === '.' && e.digits.includes('.')) return
      if (c !== '.' && e.digits.replace('.', '').length >= 10) return
      e.digits = e.digits === '0' && c !== '.' ? c : e.digits + c
    }
    this.x = entryValue(this.entry!)
  }

  protected shown(): { mantissa: string; exponent: string } {
    const { style, places } = this.format
    // ENG always shows three digits, plus as many more as chosen, up to eight in all.
    const at = style === 'eng' ? Math.min(7, places + 2) : style === 'sci' ? Math.min(7, places) : places
    const d = format67(this.x, { style, places: at })
    if (d.exponent === '100') return { mantissa: `${this.x < 0 ? '-' : ''}9.9999999`, exponent: '99' }
    return d
  }

  get display(): { mantissa: string; exponent: string; blinking: boolean } {
    if (this.programMode) {
      const at = String(this.pc).padStart(2, '0')
      const codes = this.pc === 0 ? '' : merged(this.program[this.pc - 1]!)
      return { mantissa: codes ? `${at}  ${codes}` : at, exponent: '', blinking: false }
    }
    if (this.error) return { mantissa: 'Error', exponent: '', blinking: false }
    const blinking = this.running && this.pause === 0
    const e = this.entry
    if (e && !this.running) {
      const digits = e.digits.includes('.') ? e.digits : `${e.digits}.`
      const exponent = e.exponent === null ? '' : (e.exponentNegative ? '-' : '') + e.exponent
      return { mantissa: (e.negative ? '-' : '') + digits, exponent, blinking }
    }
    return { ...this.shown(), blinking }
  }

  get displayText(): string {
    const d = this.display
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  toJSON() {
    const { x, y, z, t, lastX, memory, program, pc, angle, format, sumY2 } = this
    return { x, y, z, t, lastX, memory, program, pc, angle, format, sumY2 }
  }

  static fromJSON(raw: unknown): Calculator25 {
    const c = new Calculator25()
    const s = (raw ?? {}) as Record<string, unknown>
    const ok = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= LARGEST
    for (const key of ['x', 'y', 'z', 't', 'lastX', 'sumY2'] as const) if (ok(s[key])) c[key] = s[key] as number
    if (Array.isArray(s.memory) && s.memory.length === 8 && s.memory.every(ok)) c.memory = [...s.memory]
    const isStep = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((k) => typeof k === 'string' && k in CODES) && complete(v as Step)
    if (Array.isArray(s.program) && s.program.length === STEPS && s.program.every(isStep)) c.program = s.program as Step[]
    if (typeof s.pc === 'number' && Number.isInteger(s.pc) && s.pc >= 0 && s.pc <= STEPS) c.pc = s.pc
    if (s.angle === 'rad' || s.angle === 'grd') c.angle = s.angle
    const f = s.format as Format25 | undefined
    if (f && ['fix', 'sci', 'eng'].includes(f.style) && Number.isInteger(f.places) && f.places >= 0 && f.places <= 9) c.format = { ...f }
    c.lift = true
    return c
  }
}

/** A prefix and its key share one step, shown as their codes side by side. */
function merged(step: Step): string {
  const [a, b, c] = step.map((k) => CODES[k])
  if (step[0] === 'gto') return `${a} ${b![1]}${c![1]}`
  return [a, b, c].filter(Boolean).join(' ')
}

/** Cosines and sines that should be zero come out as tiny remainders. */
function clean(v: number): number {
  return Math.abs(v) < 1e-12 ? 0 : v
}
