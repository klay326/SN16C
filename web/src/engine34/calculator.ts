// HP-34C-style engine, written from the HP-34C Owner's Handbook. The stack and functions are the
// 25's; it adds three shifts, labelled programs, flags, the I register, SOLVE and integration.

import { LARGEST } from '../classic/numeric'
import { cap } from '../engine21/calculator'
import { Calculator25, type Key25 } from '../engine25/calculator'

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
export type Key34 =
  | Digit | 'a' | 'b' | 'gsb' | 'f' | 'g' | 'h' | 'swap' | 'gto' | 'sto' | 'rcl'
  | 'enter' | 'chs' | 'eex' | 'clx' | 'sub' | 'add' | 'mul' | 'div' | 'dot' | 'rs'

export const LINES = 210
const BASE_LINES = 70

const CODES: Record<string, string> = {
  a: '11', b: '12', gsb: '13', f: '14', g: '15', swap: '21', gto: '22', sto: '23', rcl: '24', h: '25',
  enter: '31', chs: '32', eex: '33', clx: '34', sub: '41', add: '51', mul: '61', div: '71', dot: '73', rs: '74',
}

const digitOf = (k: string | undefined): number | null => (k && k.length === 2 && k[0] === 'd' ? Number(k[1]) : null)
const ARITHMETIC = ['add', 'sub', 'mul', 'div']

/** Each shifted key's operation. Plain keys are named for themselves. */
const SHIFTED: Record<'f' | 'g' | 'h', Partial<Record<Key34, string>>> = {
  f: {
    a: 'fix', b: 'sci', gsb: 'eng', swap: 'xI', gto: 'rup', enter: 'prefix', chs: 'clprgm', eex: 'clreg', clx: 'clsum',
    sub: 'x<=y', d7: 'sin', d8: 'cos', d9: 'tan', add: 'x>y', d4: 'rect', d5: 'todeg', d6: 'hms', mul: 'x!=y', d1: 'ln', d2: 'log', d3: 'sqrt',
    div: 'x=y', d0: 'integrate', dot: 'solve', rs: 'sum+',
  },
  g: {
    a: 'deg', b: 'rad', gsb: 'grd', gto: 'rdn', sto: 'dse', rcl: 'isg', enter: 'mem',
    sub: 'x<0', d7: 'asin', d8: 'acos', d9: 'atan', add: 'x>0', d4: 'polar', d5: 'torad', d6: 'hours', mul: 'x!=0', d1: 'exp', d2: 'tenx', d3: 'sq',
    div: 'x=0', rs: 'sum-',
  },
  h: {
    a: 'dspI', b: 'rtn', gsb: 'lbl', swap: 'xi', gto: 'del', sto: 'bst', rcl: 'sst', enter: 'mant', chs: 'int', eex: 'frac', clx: 'abs',
    sub: 'pct', d7: 'delta', d8: 'mean', d9: 'sdev', add: 'sf', d4: 'yhat', d5: 'corr', d6: 'line', mul: 'cf', d1: 'fact', d2: 'recip', d3: 'pow',
    div: 'ftest', d0: 'lastx', dot: 'pi', rs: 'pse',
  },
}

/** The 25's instruction for each function the two share. */
const SHARED: Record<string, Key25[]> = {
  sin: ['f', 'd4'], cos: ['f', 'd5'], tan: ['f', 'd6'], asin: ['g', 'd4'], acos: ['g', 'd5'], atan: ['g', 'd6'],
  ln: ['f', 'd7'], exp: ['g', 'd7'], log: ['f', 'd8'], tenx: ['g', 'd8'], sqrt: ['f', 'd2'], sq: ['g', 'd2'], pow: ['f', 'd3'], recip: ['g', 'rdn'],
  int: ['f', 'd1'], frac: ['g', 'd1'], abs: ['g', 'd3'], pct: ['g', 'swap'], rect: ['f', 'd9'], polar: ['g', 'd9'], hms: ['f', 'd0'], hours: ['g', 'd0'],
  pi: ['g', 'dot'], lastx: ['f', 'dot'],
}

export type Instruction = { op: string; arg?: string; arith?: string }

/** What the keys so far mean: an instruction, 'more' if unfinished, or null if they are not one. */
export function decode(keys: Key34[]): Instruction | 'more' | null {
  const [first, ...more] = keys
  if (!first) return 'more'
  let op: string = first
  let rest = more
  if (first === 'f' || first === 'g' || first === 'h') {
    if (!rest.length) return 'more'
    const found = SHIFTED[first][rest[0]!]
    if (!found) return null
    op = found
    rest = rest.slice(1)
  } else if (first === 'a' || first === 'b') return { op: 'gsb', arg: first }

  const done = (i: Instruction, used: number) => (rest.length === used ? i : null)
  switch (op) {
    case 'fix': case 'sci': case 'eng': case 'sf': case 'cf': case 'ftest': {
      if (!rest.length) return 'more'
      const d = digitOf(rest[0])
      return d === null || (['sf', 'cf', 'ftest'].includes(op) && d > 3) ? null : done({ op, arg: String(d) }, 1)
    }
    case 'lbl': case 'gsb': case 'gto': case 'solve': case 'integrate': {
      if (!rest.length) return 'more'
      // GTO . nnn goes to a line, from the keyboard only.
      if (op === 'gto' && rest[0] === 'dot') {
        if (rest.slice(1).some((k) => digitOf(k) === null)) return null
        return rest.length < 4 ? 'more' : done({ op: 'goline', arg: rest.slice(1).map((k) => digitOf(k)).join('') }, 4)
      }
      if (rest[0] === 'a' || rest[0] === 'b') return done({ op, arg: rest[0] }, 1)
      if (rest[0] === 'f' && op !== 'lbl') {
        if (rest.length < 2) return 'more'
        return rest[1] === 'sto' ? done({ op, arg: 'I' }, 2) : null
      }
      const d = digitOf(rest[0])
      return d === null ? null : done({ op, arg: String(d) }, 1)
    }
    case 'sto': case 'rcl': {
      const arith = op === 'sto' && ARITHMETIC.includes(rest[0]!) ? rest[0] : undefined
      const at = arith ? rest.slice(1) : rest
      const used = arith ? 1 : 0
      if (!at.length) return 'more'
      if (at[0] === 'f') {
        if (at.length < 2) return 'more'
        return at[1] === 'sto' ? done({ op, arg: 'I', arith }, used + 2) : at[1] === 'rcl' ? done({ op, arg: '(i)', arith }, used + 2) : null
      }
      if (at[0] === 'dot') {
        if (at.length < 2) return 'more'
        const d = digitOf(at[1])
        return d === null ? null : done({ op, arg: String(10 + d), arith }, used + 2)
      }
      const d = digitOf(at[0])
      return d === null ? null : done({ op, arg: String(d), arith }, used + 1)
    }
    default:
      return done({ op }, 0)
  }
}

/** Gamma of x + 1, for x! of numbers that are not whole. */
function factorialOf(x: number): number {
  if (Number.isInteger(x)) {
    let v = 1
    for (let i = 2; i <= x && v <= LARGEST; i++) v *= i
    return v
  }
  if (x < -0.5) return Math.PI / (Math.sin(Math.PI * -x) * factorialOf(-x - 1))
  const c = [0.9999999999998099, 676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7]
  let a = c[0]!
  for (let i = 1; i < 9; i++) a += c[i]! / (x + i)
  const t = x + 7.5
  return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a
}

export class Calculator34 extends Calculator25 {
  lines: Key34[][] = []
  index = 0
  flags = [false, false, false, false]
  private returns: number[] = []
  private held: Key34[] = []
  private code: number | null = null
  private peek: 'mant' | 'mem' | null = null
  /** The first of the six statistics registers. */
  protected statBase = 0
  /** True while SOLVE or integration is running the program. */
  private solving = false

  constructor() {
    super()
    this.memory = Array<number>(20).fill(0)
    this.format = { style: 'fix', places: 4 }
  }

  override get armed(): Key25 | null {
    const shift = [...this.held].reverse().find((k) => k === 'f' || k === 'g' || k === 'h')
    return (shift ?? this.held[0] ?? null) as Key25 | null
  }

  /** Registers not yet given over to program lines: seven lines each, past the first seventy. */
  get registerCount(): number {
    return 20 - Math.ceil(Math.max(0, this.lines.length - BASE_LINES) / 7)
  }

  override press(key: Key34 | Key25): void {
    this.peek = null
    if (this.running) {
      this.running = false
      this.pause = 0
      return
    }
    if (this.error) {
      this.error = false
      this.held = []
      return
    }
    let held = [...this.held, key as Key34]
    let ins = decode(held)
    if (ins === null) {
      held = [key as Key34]
      ins = decode(held)
    }
    if (ins === null) return
    if (ins === 'more') {
      this.held = held
      return
    }
    this.held = []
    this.enter(held, ins)
  }

  private enter(keys: Key34[], ins: Instruction): void {
    const { op } = ins
    if (op === 'prefix') return
    if (op === 'mem') {
      this.peek = 'mem'
      return
    }
    const end = this.lines.length
    if (op === 'sst' || op === 'bst' || op === 'goline') {
      this.entry = null
      if (op === 'goline') {
        const at = Number(ins.arg)
        if (at > end) return this.error34(4)
        this.pc = at
      } else if (op === 'bst') this.pc = this.pc === 0 ? end : this.pc - 1
      else if (this.programMode) this.pc = this.pc >= end ? 0 : this.pc + 1
      else {
        // SST in run mode runs the next line.
        if (!end) return
        if (this.pc >= end) this.pc = 0
        this.running = true
        this.perform(this.lines[this.pc++]!)
        this.running = false
      }
      return
    }
    if (this.programMode) {
      if (op === 'del') {
        if (this.pc > 0) this.lines.splice(--this.pc, 1)
      } else if (op === 'clprgm') {
        this.lines = []
        this.pc = 0
      } else if (end >= LINES) this.error34(4)
      else this.lines.splice(this.pc++, 0, keys)
      return
    }
    if (op === 'clprgm') {
      this.pc = 0
      return
    }
    if (op === 'del') return
    if (op === 'rs') {
      this.entry = null
      if (end) {
        if (this.pc >= end) this.pc = 0
        this.running = true
      }
      return
    }
    if (op === 'rtn') {
      this.entry = null
      this.pc = 0
      this.returns = []
      return
    }
    if (op === 'gsb') {
      this.entry = null
      this.returns = []
      if (this.branch(ins.arg!, false)) this.running = true
      return
    }
    this.apply(ins)
  }

  override step(): void {
    if (!this.running) return
    if (this.pause > 0) {
      this.pause--
      return
    }
    if (this.pc >= this.lines.length) return this.back()
    this.perform(this.lines[this.pc++]!)
  }

  /** Runs one program line. */
  private perform(keys: Key34[]): void {
    const ins = decode(keys)
    if (ins && ins !== 'more') this.apply(ins)
  }

  private back(): void {
    const to = this.returns.pop()
    this.entry = null
    if (to === undefined) return this.halt()
    this.pc = to
  }

  private error34(code: number): void {
    this.fail()
    this.code = code
    this.held = []
  }

  /** Goes to a label, searching onward from here, or with I negative to a line. */
  private branch(to: string, call: boolean): boolean {
    let label = to
    let target = -1
    if (to === 'I') {
      const v = Math.trunc(this.index)
      if (v < 0) {
        if (-v <= this.lines.length) target = -v - 1
        label = ''
      } else label = v === 10 ? 'a' : v === 11 ? 'b' : String(v)
    }
    const n = this.lines.length
    for (let i = 0; i < n && target < 0 && label; i++) {
      const at = (this.pc + i) % n
      const ins = decode(this.lines[at]!)
      if (ins && ins !== 'more' && ins.op === 'lbl' && ins.arg === label) target = at
    }
    if (target < 0) {
      this.error34(4)
      return false
    }
    if (call) {
      if (this.returns.length >= 6) {
        this.error34(8)
        return false
      }
      this.returns.push(this.pc)
    }
    this.pc = target
    return true
  }

  private apply(ins: Instruction): void {
    const { op, arg } = ins
    const d = digitOf(op)
    if (d !== null || op === 'dot' || op === 'eex') {
      this.flags[3] = true
      return d !== null ? this.type(String(d)) : op === 'dot' ? this.type('.') : this.exponent()
    }
    if (op === 'chs') return super.execute(['chs'])
    this.entry = null
    const { x, y } = this
    if (SHARED[op]) {
      super.execute(SHARED[op]!)
      return
    }
    const tests: Record<string, boolean> = { 'x<=y': x <= y, 'x>y': x > y, 'x!=y': x !== y, 'x=y': x === y, 'x<0': x < 0, 'x>0': x > 0, 'x!=0': x !== 0, 'x=0': x === 0 }
    if (op in tests) return this.test(tests[op]!)
    switch (op) {
      case 'enter': case 'clx': case 'swap': case 'add': case 'sub': case 'mul': case 'div':
        return super.execute([op as Key25])
      case 'rs': this.running = false; return
      case 'rtn': return this.back()
      case 'gsb': case 'gto': this.branch(arg!, op === 'gsb'); return
      case 'lbl': return
      case 'sto': return this.save(ins)
      case 'rcl': {
        const v = this.read(arg!)
        if (v !== null) this.put(v)
        return
      }
      case 'xI': [this.x, this.index] = [this.index, this.x]; break
      case 'xi': {
        const at = this.address('(i)')
        if (at === null) return
        ;[this.x, this.memory[at]] = [this.memory[at]!, this.x]
        break
      }
      case 'isg': case 'dse': return this.count(op === 'isg')
      case 'fix': case 'sci': case 'eng': this.format = { style: op, places: Number(arg) }; break
      case 'dspI': this.format = { ...this.format, places: Math.min(9, Math.abs(Math.trunc(this.index))) }; break
      case 'deg': case 'rad': case 'grd': this.angle = op; break
      case 'rdn': [this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]; break
      case 'rup': [this.x, this.y, this.z, this.t] = [this.t, this.x, this.y, this.z]; break
      case 'todeg': this.unary((x / Math.PI) * 180); break
      case 'torad': this.unary((x / 180) * Math.PI); break
      case 'delta':
        if (y === 0) return this.error34(0)
        this.unary((100 * (x - y)) / y)
        break
      case 'fact':
        if (x < 0 && Number.isInteger(x)) return this.error34(0)
        this.unary(factorialOf(x))
        break
      case 'pse': this.pause = this.running ? 25 : 0; return
      case 'mant': this.peek = 'mant'; break
      case 'clreg':
        this.memory.fill(0)
        this.index = 0
        break
      case 'clsum':
        this.memory.fill(0, this.statBase, this.statBase + 6)
        this.x = this.y = this.z = this.t = 0
        break
      case 'sf': this.flags[Number(arg)] = true; break
      case 'cf': this.flags[Number(arg)] = false; break
      case 'ftest': {
        const set = this.flags[Number(arg)]!
        // Flag 3 marks that digits were keyed, and testing it clears it.
        if (arg === '3') this.flags[3] = false
        return this.test(set)
      }
      case 'sum+': return this.sum(1)
      case 'sum-': return this.sum(-1)
      case 'mean': return this.statistic(true)
      case 'sdev': return this.statistic(false)
      case 'line': return this.line()
      case 'yhat': return this.estimate()
      case 'corr': return this.correlation()
      case 'solve': return this.solve(arg!)
      case 'integrate': return this.integrate(arg!)
      default: return
    }
    this.lift = true
  }

  protected override fail(): void {
    super.fail()
    this.code = 0
  }

  private test(passed: boolean): void {
    this.lift = true
    if (!passed && this.running) this.pc++
  }

  // Registers.

  private address(arg: string): number | null {
    const at = arg === '(i)' ? Math.abs(Math.trunc(this.index)) : Number(arg)
    if (at >= this.registerCount) {
      this.error34(4)
      return null
    }
    return at
  }

  private read(arg: string): number | null {
    if (arg === 'I') return this.index
    const at = this.address(arg)
    return at === null ? null : this.memory[at]!
  }

  private save({ arg, arith }: Instruction): void {
    const at = arg === 'I' ? null : this.address(arg!)
    if (arg !== 'I' && at === null) return
    let v = this.x
    if (arith) {
      const m = at === null ? this.index : this.memory[at]!
      if (arith === 'div' && v === 0) return this.error34(0)
      v = arith === 'add' ? m + v : arith === 'sub' ? m - v : arith === 'mul' ? m * v : m / v
      if (Math.abs(v) > LARGEST) return this.error34(1)
    }
    if (at === null) this.index = cap(v)
    else this.memory[at] = cap(v)
    this.lift = true
  }

  /** ISG and DSE read I as nnnnn.xxxyy: the count, the value to test against, and the step. */
  private count(up: boolean): void {
    const whole = Math.trunc(this.index)
    const digits = Math.abs(this.index - whole).toFixed(5).slice(2)
    const limit = Number(digits.slice(0, 3))
    const by = Number(digits.slice(3, 5)) || 1
    const next = whole + (up ? by : -by)
    const sign = next < 0 || (next === 0 && this.index < 0) ? -1 : 1
    this.index = sign * cap(Math.abs(next) + Number(`0.${digits}`))
    this.test(up ? next <= limit : next > limit)
  }

  // Statistics, kept in R0 to R5.

  private sum(sign: 1 | -1): void {
    const base = this.statBase
    if (this.registerCount < base + 6) return this.error34(4)
    const { x, y, memory: m } = this
    const add = (i: number, v: number) => (m[base + i] = cap(m[base + i]! + sign * v))
    add(0, 1)
    add(1, x)
    add(2, x * x)
    add(3, y)
    add(4, y * y)
    add(5, x * y)
    this.lastX = x
    this.x = m[base]!
    this.lift = false
  }

  private sums() {
    const [n, sx, sxx, sy, syy, sxy] = this.memory.slice(this.statBase) as [number, number, number, number, number, number]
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
    if (mean) return n === 0 ? this.error34(3) : this.pair(sx / n, sy / n)
    if (n < 2 || dx < 0 || dy < 0) return this.error34(3)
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
    if (!fit) return this.error34(3)
    this.pair(fit.intercept, fit.slope)
  }

  private estimate(): void {
    const fit = this.fit()
    if (!fit) return this.error34(3)
    this.unary(fit.intercept + fit.slope * this.x)
    this.lift = true
  }

  private correlation(): void {
    const { n, dx, dy, dxy } = this.sums()
    if (n < 2 || dx <= 0 || dy <= 0) return this.error34(3)
    this.put(cap(dxy / Math.sqrt(dx * dy)))
  }

  // SOLVE and integration.

  /** Runs the routine at `label` with `value` filling the stack; returns X at its end. */
  private evaluate(label: string, value: number): number | null {
    const kept = { pc: this.pc, running: this.running, returns: this.returns }
    this.returns = []
    this.entry = null
    this.x = this.y = this.z = this.t = value
    this.lift = true
    const found = this.branch(label, false)
    this.running = found
    for (let i = 0; this.running && i < 5000; i++) {
      this.pause = 0
      this.step()
    }
    const ok = found && !this.running && !this.error
    const result = this.x
    Object.assign(this, kept)
    return ok ? result : null
  }

  /** Wraps SOLVE or integration: neither may run inside itself, and the stack is rebuilt after. */
  private iterate(work: () => void): void {
    if (this.solving) return this.error34(7)
    this.solving = true
    const lastX = this.lastX
    work()
    this.lastX = lastX
    this.solving = false
  }

  private solve(label: string): void {
    this.iterate(() => {
      const f = (v: number) => this.evaluate(label, v)
      let a = this.y
      let b = this.x
      if (a === b) b = a + Math.max(1e-7, Math.abs(a) * 1e-7)
      let fa = f(a)
      let fb = f(b)
      let found = false
      for (let i = 0; i < 100 && fa !== null && fb !== null; i++) {
        if (fb === 0) {
          found = true
          break
        }
        const bracketed = fa * fb < 0
        let next = fb === fa ? b + (b - a || 1) * 2 : b - (fb * (b - a)) / (fb - fa)
        // Keep the secant step inside a bracket once there is one, and bounded before then.
        if (bracketed && !(next > Math.min(a, b) && next < Math.max(a, b))) next = (a + b) / 2
        if (!bracketed) next = Math.max(b - 100 * Math.abs(b - a), Math.min(b + 100 * Math.abs(b - a), next))
        next = cap(next)
        if (next === b || (bracketed && Math.abs(b - a) <= Math.abs(b) * 2e-10)) {
          found = bracketed
          break
        }
        const fn = f(next)
        if (fn === null) {
          fa = null
          break
        }
        if (!bracketed || fn * fb < 0) {
          a = b
          fa = fb
        } else if (fa !== null) fa /= 2
        b = next
        fb = fn
      }
      if (fa === null || fb === null) return this.code === null ? this.error34(0) : undefined
      this.x = cap(b)
      this.y = cap(a)
      this.z = cap(fb)
      this.lift = true
      // In a program a root that is not found skips the next line.
      if (this.running) return this.test(found)
      if (!found) this.error34(6)
    })
  }

  private integrate(label: string): void {
    this.iterate(() => {
      const lower = this.y
      const upper = this.x
      const tolerance = 0.5 * Math.pow(10, -this.format.places)
      // Romberg on a substitution that never samples the ends.
      const f = (u: number) => {
        const half = (upper - lower) / 2
        const v = this.evaluate(label, (upper + lower) / 2 + (half * u * (3 - u * u)) / 2)
        return v === null ? null : v * half * 1.5 * (1 - u * u)
      }
      let previous: number[] = []
      let value = 0
      let doubt = Infinity
      let sum = 0
      for (let level = 0; level < 10; level++) {
        // Each level halves the spacing and adds only the new points; the ends weigh nothing.
        const h = 1 / 2 ** level
        for (let i = 0; i < 2 ** level; i++) {
          const v = f(-1 + (2 * i + 1) * h)
          if (v === null) return this.code === null ? this.error34(0) : undefined
          sum += v
        }
        const row = [sum * h]
        for (let k = 1; k <= level; k++) row.push(row[k - 1]! + (row[k - 1]! - previous[k - 1]!) / (4 ** k - 1))
        const next = row[row.length - 1]!
        doubt = Math.abs(next - value)
        value = next
        previous = row
        if (level > 3 && doubt <= tolerance) break
      }
      this.x = cap(value)
      this.y = cap(Math.max(doubt, tolerance))
      this.z = upper
      this.t = lower
      this.lift = true
    })
  }

  override get display(): { mantissa: string; exponent: string; blinking: boolean } {
    const plain = (mantissa: string) => ({ mantissa, exponent: '', blinking: false })
    if (this.programMode && !this.error) {
      const at = String(this.pc).padStart(3, '0')
      const line = this.lines[this.pc - 1]
      return plain(line ? `${at}- ${line.map((k) => CODES[k] ?? k.slice(1)).join(',')}` : `${at}-`)
    }
    if (this.error) return plain(`Error ${this.code ?? 0}`)
    if (this.peek === 'mant') {
      const [m = '0'] = Math.abs(this.x).toExponential(9).split('e')
      return plain(m.replace('.', ''))
    }
    if (this.peek === 'mem') {
      const last = this.registerCount - 1
      return plain(`P-${String(Math.max(BASE_LINES, BASE_LINES + (19 - last) * 7)).padStart(3, '0')} r ${last > 9 ? `.${last - 10}` : last}`)
    }
    return super.display
  }

  override toJSON() {
    const { x, y, z, t, lastX, memory, pc, angle, format, lines, index, flags } = this
    return { x, y, z, t, lastX, memory, pc, angle, format, lines, index, flags } as unknown as ReturnType<Calculator25['toJSON']>
  }

  static override fromJSON(raw: unknown): Calculator34 {
    const s = (raw ?? {}) as Record<string, unknown>
    const c = new Calculator34()
    const base = Calculator25.fromJSON({ ...s, memory: undefined, program: undefined, pc: undefined })
    for (const key of ['x', 'y', 'z', 't', 'lastX', 'angle'] as const) Object.assign(c, { [key]: base[key] })
    if (s.format) c.format = base.format
    const ok = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= LARGEST
    if (Array.isArray(s.memory) && s.memory.length === 20 && s.memory.every(ok)) c.memory = [...s.memory]
    const isLine = (v: unknown) => {
      if (!Array.isArray(v) || !v.every((k) => typeof k === 'string')) return false
      const ins = decode(v as Key34[])
      return ins !== null && ins !== 'more'
    }
    if (Array.isArray(s.lines) && s.lines.length <= LINES && s.lines.every(isLine)) c.lines = s.lines as Key34[][]
    if (typeof s.pc === 'number' && Number.isInteger(s.pc) && s.pc >= 0 && s.pc <= c.lines.length) c.pc = s.pc
    if (ok(s.index)) c.index = s.index
    if (Array.isArray(s.flags) && s.flags.length === 4) c.flags = s.flags.map(Boolean)
    c.lift = true
    return c
  }
}
