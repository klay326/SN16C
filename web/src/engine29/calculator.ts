// HP-29C-style engine, written from the HP-19C/29C Owner's Handbook. It shares the 25's stack and
// functions, and adds 98-step programs with labels and subroutines, thirty registers and R0 indirection.

import { LARGEST } from '../classic/numeric'
import { cap } from '../engine21/calculator'
import { Calculator25, CODES, type Key25 } from '../engine25/calculator'

export type Key29 = Exclude<Key25, 'bst'> | 'gsb'

type Key = Key29 | Key25
type Step = Key[]

export const STEPS = 98
const EMPTY: Step = ['rs']
const ARITHMETIC: readonly Key[] = ['add', 'sub', 'mul', 'div']
const digitOf = (k: Key | undefined): number | null => (k && k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)

/** How an instruction's keys so far stand: whole, unfinished, or not an instruction. */
function judge(keys: Step): 'whole' | 'more' | 'bad' {
  const [a, ...rest] = keys
  const n = rest.length
  const last = rest[n - 1]
  if (a === 'sto' || a === 'rcl') {
    const from = a === 'sto' && ARITHMETIC.includes(rest[0]!) ? 1 : 0
    const address = rest.slice(from)
    if (!address.length) return 'more'
    if (address[0] === 'dot') return address.length === 1 ? 'more' : (digitOf(address[1]) ?? 9) <= 5 ? 'whole' : 'bad'
    return address[0] === 'rdn' || digitOf(address[0]) !== null ? 'whole' : 'bad'
  }
  if (a === 'gsb' || a === 'gto') {
    if (!n) return 'more'
    // GTO . n n goes to a step, from the keyboard only.
    if (a === 'gto' && rest[0] === 'dot') {
      if (n > 1 && digitOf(last) === null) return 'bad'
      return n === 3 ? 'whole' : 'more'
    }
    return rest[0] === 'rdn' || digitOf(rest[0]) !== null ? 'whole' : 'bad'
  }
  if (a === 'f' || a === 'g') {
    if (!n) return 'more'
    const takesDigit = a === 'f' ? rest[0] === 'sst' || rest[0] === 'gsb' || rest[0] === 'gto' : rest[0] === 'gto'
    if (takesDigit) return n === 1 ? 'more' : digitOf(last) !== null ? 'whole' : 'bad'
    return rest[0] === 'f' || rest[0] === 'g' ? 'bad' : 'whole'
  }
  return 'whole'
}

export class Calculator29 extends Calculator25 {
  /** Steps still to return to; three may be pending. */
  private returns: number[] = []

  constructor() {
    super()
    this.memory = Array<number>(30).fill(0)
    this.program = Array.from({ length: STEPS }, () => EMPTY as Key25[])
  }

  override press(key: Key): void {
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
    const held = this.keys as Step
    // (i) may be keyed with or without its prefix.
    if (key === 'g' && ['sto', 'rcl', 'gsb', 'gto'].includes(held[0]!)) return
    let next: Step = [...held, key]
    if (judge(next) === 'bad') next = [key]
    this.keys = next as Key25[]
    if (judge(next) !== 'whole') return
    this.keys = []
    this.enterStep(next)
  }

  private enterStep(step: Step): void {
    const [a, b] = step
    if (a === 'f' && b === 'enter') return
    const toStep = a === 'gto' && b === 'dot'
    const back = a === 'g' && b === 'sst'
    if (this.programMode) {
      this.resume = false
      const steps = this.program as Step[]
      if (toStep) this.pc = Math.min(STEPS, digitOf(step[2])! * 10 + digitOf(step[3])!)
      else if (a === 'sst') this.pc = Math.min(STEPS, this.pc + 1)
      else if (back) this.pc = Math.max(0, this.pc - 1)
      else if (a === 'f' && b === 'chs') {
        this.program = Array.from({ length: STEPS }, () => EMPTY as Key25[])
        this.pc = 0
      } else if (a === 'g' && b === 'splus') {
        if (this.pc > 0) {
          steps.splice(this.pc - 1, 1)
          steps.push(EMPTY)
          this.pc--
        }
      } else if (this.pc < STEPS) {
        steps.splice(this.pc++, 0, step)
        steps.length = STEPS
      }
      return
    }
    // Digits keep the entry open; anything that moves or runs the program ends it.
    if (a === 'gto' || a === 'gsb' || a === 'sst' || a === 'rs' || toStep || back) this.entry = null
    if (a === 'f' && b === 'chs') return
    if (a === 'sst' || a === 'rs') this.startHere()
    else if (a === 'gto' || a === 'gsb' || back) this.resume = false
    if (toStep) {
      this.pc = Math.min(STEPS, digitOf(step[2])! * 10 + digitOf(step[3])!)
      this.resume = true
    } else if (back) this.pc = Math.max(0, this.pc - 1)
    else if (a === 'g' && b === 'gsb') {
      this.pc = 0
      this.returns = []
    } else if (a === 'sst') {
      if (this.pc >= STEPS) this.pc = 0
      this.running = true
      this.run29(this.program[this.pc++]!)
      this.running = false
    } else if (a === 'rs') {
      this.returns = []
      this.running = true
    } else if (a === 'gto') this.transfer(b!, false)
    else if (a === 'gsb') {
      this.returns = []
      if (this.transfer(b!, false)) this.running = true
    } else this.run29(step as Key25[])
  }

  override step(): void {
    if (!this.running) return
    if (this.pause > 0) {
      this.pause--
      return
    }
    if (this.pc >= STEPS) this.pc = 0
    this.run29(this.program[this.pc++]!)
  }

  /** Moves to a label, or with R0 indirect either to a label or back a number of steps. */
  private transfer(to: Key, call: boolean): boolean {
    let label = digitOf(to)
    let target: number
    if (to === 'rdn') {
      const v = Math.trunc(this.memory[0]!)
      if (v > 9 || v < -99) return this.stop()
      if (v >= 0) label = v
    }
    if (label !== null) {
      const steps = this.program as Step[]
      let found = -1
      for (let i = 0; i < STEPS && found < 0; i++) {
        const at = (this.pc + i) % STEPS
        const [a, b, c] = steps[at]!
        if (a === 'g' && b === 'gto' && digitOf(c) === label) found = at
      }
      if (found < 0) return this.stop()
      target = found
    } else target = (((this.pc + Math.trunc(this.memory[0]!) - 1) % STEPS) + STEPS) % STEPS
    // A fourth call runs, but has nowhere to return to.
    if (call && this.returns.length < 3) this.returns.push(this.pc)
    this.pc = target
    return true
  }

  private stop(): false {
    this.fail()
    return false
  }

  /** The register an address names: R0-R9, .0-.5, or whichever R0 points to. */
  private address(keys: Step): number | null {
    if (keys[0] === 'dot') return 10 + digitOf(keys[1])!
    if (keys[0] !== 'rdn') return digitOf(keys[0])
    const at = Math.trunc(Math.abs(this.memory[0]!))
    return at <= 29 ? at : null
  }

  protected run29(step: Key25[]): void {
    const [a, b, c] = step as Step
    if (a === 'sto') {
      this.entry = null
      const op = ARITHMETIC.includes(b!) ? b! : null
      const at = this.address((step as Step).slice(op ? 2 : 1))
      if (at === null) return this.fail()
      if (op === null) this.memory[at] = this.x
      else {
        const m = this.memory[at]!
        if (op === 'div' && this.x === 0) return this.fail()
        const v = op === 'add' ? m + this.x : op === 'sub' ? m - this.x : op === 'mul' ? m * this.x : m / this.x
        if (Math.abs(v) > LARGEST) return this.fail()
        this.memory[at] = cap(v)
      }
      this.lift = true
      return
    }
    if (a === 'rcl') {
      this.entry = null
      const at = this.address((step as Step).slice(1))
      if (at === null) return this.fail()
      return this.put(this.memory[at]!)
    }
    if (a === 'gto' || a === 'gsb') {
      this.entry = null
      this.transfer(b!, a === 'gsb')
      return
    }
    if (a === 'f') {
      if (b === 'gsb') return super.execute(['f', 'bst', c as Key25])
      if (b === 'swap' || b === 'rdn') return this.statistic(b === 'swap')
      if (b === 'splus') return this.sum(-1)
      this.entry = null
      if (b === 'clx') {
        this.memory.fill(0, 10, 16)
        this.lift = true
        return
      }
      const tests: Partial<Record<Key, boolean>> = { sub: this.x <= this.y, add: this.x > this.y, mul: this.x !== this.y, div: this.x === this.y }
      if (b! in tests) return this.test(tests[b!]!)
    }
    if (a === 'g') {
      this.entry = null
      const tests: Partial<Record<Key, boolean>> = { sub: this.x < 0, add: this.x > 0, mul: this.x !== 0, div: this.x === 0 }
      if (b! in tests) return this.test(tests[b!]!)
      switch (b) {
        case 'gto': case 'rdn': case 'sst': case 'splus': return
        case 'gsb': {
          const to = this.returns.pop()
          if (to === undefined) return this.halt()
          this.pc = to
          return
        }
        case 'sto': case 'rcl': {
          const v = cap(this.memory[0]! + (b === 'sto' ? -1 : 1))
          this.memory[0] = v
          return this.test(Math.trunc(v) !== 0)
        }
        case 'chs': this.angle = 'grd'; break
        case 'eex': this.angle = 'rad'; break
        case 'clx': this.angle = 'deg'; break
        case 'rs':
          if (this.x === 0) return this.fail()
          this.unary(1 / this.x)
          break
        default: return super.execute(step)
      }
      this.lift = true
      return
    }
    if (a === 'splus') {
      this.entry = null
      return this.sum(1)
    }
    super.execute(step)
  }

  /** A test that fails jumps over the next step. */
  private test(passed: boolean): void {
    this.lift = true
    if (!passed && this.running) this.pc++
  }

  private sum(sign: 1 | -1): void {
    this.entry = null
    const { x, y } = this
    const add = (i: number, v: number) => (this.memory[i] = cap(this.memory[i]! + sign * v))
    add(10, 1)
    add(11, x)
    add(12, x * x)
    add(13, y)
    add(14, y * y)
    add(15, x * y)
    this.lastX = x
    this.x = this.memory[10]!
    this.lift = false
  }

  /** Means or standard deviations, x in X and y in Y. */
  private statistic(mean: boolean): void {
    this.entry = null
    const [n, sx, sxx, sy, syy] = this.memory.slice(10) as [number, number, number, number, number]
    const vx = (sxx - (sx * sx) / n) / (n - 1)
    const vy = (syy - (sy * sy) / n) / (n - 1)
    if (n === 0 || (!mean && (n < 2 || vx < 0))) return this.fail()
    this.lastX = this.x
    if (this.lift) this.push()
    this.x = cap(mean ? sx / n : Math.sqrt(vx))
    this.y = cap(mean ? sy / n : Math.sqrt(Math.max(0, vy)))
    this.lift = true
  }

  protected codeOf(key: Key25 | Key29): string {
    return CODES[key as Key25 | 'gsb']
  }

  override get display(): { mantissa: string; exponent: string; blinking: boolean } {
    if (!this.programMode) return super.display
    const at = String(this.pc).padStart(2, '0')
    const step = this.pc === 0 ? null : (this.program as Step[])[this.pc - 1]!
    const codes = step ? step.map((k) => this.codeOf(k)).join(' ') : ''
    return { mantissa: codes ? `${at}  ${codes}` : at, exponent: '', blinking: false }
  }

  static override fromJSON(raw: unknown): Calculator29 {
    const s = (raw ?? {}) as Record<string, unknown>
    const c = new Calculator29()
    const base = Calculator25.fromJSON({ ...s, memory: undefined, program: undefined, pc: undefined })
    for (const key of ['x', 'y', 'z', 't', 'lastX', 'angle', 'format'] as const) Object.assign(c, { [key]: base[key] })
    const ok = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= LARGEST
    if (Array.isArray(s.memory) && s.memory.length === 30 && s.memory.every(ok)) c.memory = [...s.memory]
    const isStep = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((k) => typeof k === 'string' && k in CODES) && judge(v as Step) === 'whole'
    if (Array.isArray(s.program) && s.program.length === STEPS && s.program.every(isStep)) c.program = s.program as Key25[][]
    if (typeof s.pc === 'number' && Number.isInteger(s.pc) && s.pc >= 0 && s.pc <= STEPS) c.pc = s.pc
    c.lift = true
    return c
  }
}
