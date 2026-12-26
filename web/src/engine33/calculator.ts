// HP-33E-style engine, written from the HP-33E/33C Owner's Handbook. The stack and functions are
// the 25's; the keys sit in other places, and it adds subroutines and linear regression.

import { cap } from '../engine21/calculator'
import { Calculator25, CODES, STEPS, type Key25 } from '../engine25/calculator'

export { STEPS }
export type Key33 = Exclude<Key25, 'bst'> | 'gsb'

type Key = Key33 | Key25
type Step = Key[]

const EMPTY: Step = ['gto', 'd0', 'd0']
const ARITHMETIC: readonly Key[] = ['add', 'sub', 'mul', 'div']
const digitOf = (k: Key | undefined): number | null => (k && k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)

/** The 25's key for each shifted function the two share. */
const GOLD: Partial<Record<Key, Key25>> = {
  d7: 'd4', d8: 'd5', d9: 'd6', d4: 'd9', d6: 'd0', d1: 'd7', d2: 'd8', d3: 'd3', d0: 'd2', dot: 'dot', rs: 'rs', eex: 'eex', clx: 'clx',
}
const BLUE: Partial<Record<Key, ['f' | 'g', Key25]>> = {
  d7: ['g', 'd4'], d8: ['g', 'd5'], d9: ['g', 'd6'], d4: ['g', 'd9'], d6: ['g', 'd0'], d1: ['g', 'd7'], d2: ['g', 'd8'], d3: ['g', 'rdn'],
  d0: ['g', 'd2'], dot: ['g', 'dot'], rs: ['g', 'swap'], chs: ['f', 'd1'], eex: ['g', 'd1'], clx: ['g', 'd3'],
  swap: ['g', 'chs'], rdn: ['g', 'eex'], sto: ['g', 'clx'],
}

/** How an instruction's keys so far stand: whole, unfinished, or not an instruction. */
function judge(keys: Step): 'whole' | 'more' | 'bad' {
  const [a, ...rest] = keys
  const n = rest.length
  if (a === 'sto' || a === 'rcl') {
    const address = a === 'sto' && ARITHMETIC.includes(rest[0]!) ? rest.slice(1) : rest
    if (!address.length) return 'more'
    return (digitOf(address[0]) ?? 9) <= 7 ? 'whole' : 'bad'
  }
  if (a === 'gsb' || a === 'gto') {
    const digits = a === 'gto' && rest[0] === 'dot' ? rest.slice(1) : rest
    if (digits.some((k) => digitOf(k) === null)) return 'bad'
    if (digits.length < 2) return 'more'
    return digitOf(digits[0])! * 10 + digitOf(digits[1])! <= STEPS ? 'whole' : 'bad'
  }
  if (a === 'f' || a === 'g') {
    if (!n) return 'more'
    if (a === 'f' && (rest[0] === 'sst' || rest[0] === 'gsb' || rest[0] === 'gto')) return n === 1 ? 'more' : digitOf(rest[1]) !== null ? 'whole' : 'bad'
    return rest[0] === 'f' || rest[0] === 'g' ? 'bad' : 'whole'
  }
  return 'whole'
}

export class Calculator33 extends Calculator25 {
  /** Steps still to return to; three may be pending. */
  private returns: number[] = []
  /** Shows all ten digits until the next key. */
  private mantissa = false

  override press(key: Key): void {
    this.mantissa = false
    if (this.running) {
      this.running = false
      this.pause = 0
      return
    }
    if (this.error) {
      this.error = false
      this.keys = []
      return
    }
    const held = this.keys as Step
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
    const move = () => (this.pc = digitOf(step[2])! * 10 + digitOf(step[3])!)
    if (this.programMode) {
      this.resume = false
      if (toStep) move()
      else if (a === 'sst') this.pc = Math.min(STEPS, this.pc + 1)
      else if (back) this.pc = Math.max(0, this.pc - 1)
      else if (a === 'f' && b === 'chs') {
        this.program = Array.from({ length: STEPS }, () => EMPTY as Key25[])
        this.pc = 0
      } else if (this.pc < STEPS) (this.program as Step[])[this.pc++] = step
      return
    }
    if (toStep || a === 'gto') {
      this.entry = null
      if (toStep) move()
      else this.jump(step as Key25[])
      this.resume = true
    } else if (back || (a === 'f' && b === 'chs') || (a === 'g' && b === 'gsb')) {
      this.entry = null
      this.pc = back ? Math.max(0, this.pc - 1) : 0
      this.returns = []
      this.resume = false
    } else if (a === 'sst') {
      this.entry = null
      this.startHere()
      if (this.pc >= STEPS) this.pc = 0
      this.running = true
      this.execute((this.program as Step[])[this.pc++] as Key25[])
      this.running = false
    } else if (a === 'rs') {
      this.entry = null
      this.startHere()
      this.running = true
    } else if (a === 'gsb') {
      this.entry = null
      this.resume = false
      this.returns = []
      this.pc = Math.max(0, digitOf(step[1])! * 10 + digitOf(step[2])! - 1)
      this.running = true
    } else this.execute(step as Key25[])
  }

  override step(): void {
    if (!this.running) return
    if (this.pause > 0) {
      this.pause--
      return
    }
    if (this.pc >= STEPS) return this.back()
    this.execute((this.program as Step[])[this.pc++] as Key25[])
  }

  /** RTN, or reaching line 00: back to the caller, or stop at the top. */
  private back(): void {
    const to = this.returns.pop()
    if (to === undefined) return this.halt()
    this.pc = to
    this.entry = null
  }

  protected override execute(step: Key25[]): void {
    const [a, b] = step as Step
    if (a !== 'f' && a !== 'g' && a !== 'gto' && a !== 'gsb') return super.execute(step)
    this.entry = null
    if (a === 'gto' || a === 'gsb') {
      const target = digitOf(step[1])! * 10 + digitOf(step[2])!
      if (target === 0) return this.back()
      // A fourth call runs, but has nowhere to return to.
      if (a === 'gsb' && this.returns.length < 3) this.returns.push(this.pc)
      this.pc = target - 1
      return
    }
    const { x, y } = this
    if (a === 'f') {
      const tests: Partial<Record<Key, boolean>> = { sub: x <= y, add: x > y, mul: x !== y, div: x === y }
      if (b! in tests) return this.test(tests[b!]!)
      if (b === 'sst' || b === 'gsb' || b === 'gto') {
        this.format = { style: b === 'sst' ? 'fix' : b === 'gsb' ? 'sci' : 'eng', places: digitOf(step[2])! }
      } else if (b === 'd5') this.unary((x / 180) * Math.PI)
      else if (b === 'swap') return this.estimate('x')
      else if (b === 'rdn') return this.estimate('y')
      else if (b === 'sto') return this.correlation()
      else if (b === 'rcl') return this.line()
      else if (b === 'splus') return this.accumulate(-1)
      else if (GOLD[b!]) return super.execute(['f', GOLD[b!]!])
      else return
    } else {
      const tests: Partial<Record<Key, boolean>> = { sub: x < 0, add: x > 0, mul: x !== 0, div: x === 0 }
      if (b! in tests) return this.test(tests[b!]!)
      if (b === 'gsb') return this.back()
      if (b === 'enter') this.mantissa = true
      else if (b === 'd5') this.unary((x / Math.PI) * 180)
      else if (b === 'rcl') return this.statistic(true)
      else if (b === 'splus') return this.statistic(false)
      else if (BLUE[b!]) return super.execute(BLUE[b!]!)
      else return
    }
    this.lift = true
  }

  private test(passed: boolean): void {
    this.lift = true
    if (!passed && this.running) this.pc++
  }

  // Statistics, kept in R2 to R7.

  protected override accumulate(sign: 1 | -1): void {
    const { x, y, memory: m } = this
    const add = (i: number, v: number) => (m[i] = cap(m[i]! + sign * v))
    add(2, 1)
    add(3, x)
    add(4, x * x)
    add(5, y)
    add(6, y * y)
    add(7, x * y)
    this.lastX = x
    this.x = m[2]!
    this.lift = false
  }

  private sums() {
    const [n, sx, sxx, sy, syy, sxy] = this.memory.slice(2) as [number, number, number, number, number, number]
    return { n, sx, sy, dx: n * sxx - sx * sx, dy: n * syy - sy * sy, dxy: n * sxy - sx * sy }
  }

  private pair(x: number, y: number): void {
    if (this.lift) this.push()
    this.lastX = this.x
    this.x = cap(x)
    this.y = cap(y)
    this.lift = true
  }

  private statistic(mean: boolean): void {
    const { n, sx, sy, dx, dy } = this.sums()
    if (mean) return n === 0 ? this.fail() : this.pair(sx / n, sy / n)
    if (n < 2 || dx < 0 || dy < 0) return this.fail()
    this.pair(Math.sqrt(dx / (n * (n - 1))), Math.sqrt(dy / (n * (n - 1))))
  }

  private fit(): { slope: number; intercept: number } | null {
    const { n, sx, sy, dx, dxy } = this.sums()
    if (n < 2 || dx === 0) return null
    const slope = dxy / dx
    return { slope, intercept: (sy - slope * sx) / n }
  }

  private line(): void {
    const fit = this.fit()
    if (!fit) return this.fail()
    this.pair(fit.intercept, fit.slope)
  }

  private estimate(of: 'x' | 'y'): void {
    const fit = this.fit()
    if (!fit || (of === 'x' && fit.slope === 0)) return this.fail()
    this.unary(of === 'y' ? fit.intercept + fit.slope * this.x : (this.x - fit.intercept) / fit.slope)
    this.lift = true
  }

  private correlation(): void {
    const { n, dx, dy, dxy } = this.sums()
    if (n < 2 || dx <= 0 || dy <= 0) return this.fail()
    this.put(cap(dxy / Math.sqrt(dx * dy)))
  }

  override get display(): { mantissa: string; exponent: string; blinking: boolean } {
    if (this.mantissa && !this.programMode) {
      const [m = '0'] = Math.abs(this.x).toExponential(9).split('e')
      return { mantissa: m.replace('.', ''), exponent: '', blinking: false }
    }
    if (!this.programMode) return super.display
    const at = String(this.pc).padStart(2, '0')
    if (this.pc === 0) return { mantissa: at, exponent: '', blinking: false }
    const step = (this.program as Step[])[this.pc - 1]!
    const codes = step.map((k) => CODES[k as Key25 | 'gsb'])
    const text = step[0] === 'gto' || step[0] === 'gsb' ? `${codes[0]} ${codes[1]![1]}${codes[2]![1]}` : codes.join(' ')
    return { mantissa: `${at}  ${text}`, exponent: '', blinking: false }
  }

  static override fromJSON(raw: unknown): Calculator33 {
    const s = (raw ?? {}) as Record<string, unknown>
    const c = new Calculator33()
    const base = Calculator25.fromJSON({ ...s, program: undefined })
    for (const key of ['x', 'y', 'z', 't', 'lastX', 'memory', 'pc', 'angle', 'format'] as const) Object.assign(c, { [key]: base[key] })
    const isStep = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((k) => typeof k === 'string' && k in CODES) && judge(v as Step) === 'whole'
    if (Array.isArray(s.program) && s.program.length === STEPS && s.program.every(isStep)) c.program = s.program as Key25[][]
    c.lift = true
    return c
  }
}
