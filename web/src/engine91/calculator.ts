// HP-91-style calculator, from the HP-91 Owner's Handbook: a desktop scientific with a printer.
// The arithmetic is the 34C's; each key is turned into the 34C's keys for the same function.

import { cap } from '../engine21/calculator'
import { Calculator34, type Key34 } from '../engine34/calculator'
import type { Key25 } from '../engine25/calculator'

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
export type Key91 =
  | Digit | 'f' | 'sqrt' | 'sq' | 'pow' | 'recip' | 'sin' | 'cos' | 'tan' | 'rect' | 'pct' | 'pctsum' | 'yhat' | 'polar'
  | 'exp' | 'ln' | 'splus' | 'swap' | 'rdn' | 'rup' | 'print' | 'enter' | 'chs' | 'eex' | 'div' | 'sto' | 'mul'
  | 'rcl' | 'sub' | 'clx' | 'add' | 'dot' | 'fix'
export type PrintMode = 'man' | 'norm' | 'all'

const PLAIN: Partial<Record<Key91, Key34[]>> = {
  sqrt: ['f', 'd3'], sq: ['g', 'd3'], pow: ['h', 'd3'], recip: ['h', 'd2'], sin: ['f', 'd7'], cos: ['f', 'd8'], tan: ['f', 'd9'], rect: ['f', 'd4'],
  pct: ['h', 'sub'], yhat: ['h', 'd4'], polar: ['g', 'd4'], exp: ['g', 'd1'], ln: ['f', 'd1'], splus: ['f', 'rs'], swap: ['swap'], rdn: ['g', 'gto'], rup: ['f', 'gto'],
  enter: ['enter'], chs: ['chs'], eex: ['eex'], div: ['div'], sto: ['sto'], mul: ['mul'], rcl: ['rcl'], sub: ['sub'], clx: ['clx'], add: ['add'], dot: ['dot'], fix: ['f', 'a'],
  d0: ['d0'], d1: ['d1'], d2: ['d2'], d3: ['d3'], d4: ['d4'], d5: ['d5'], d6: ['d6'], d7: ['d7'], d8: ['d8'], d9: ['d9'],
}

const GOLD: Partial<Record<Key91, Key34[]>> = {
  pow: ['f', 'd6'], recip: ['g', 'd6'], sin: ['g', 'd7'], cos: ['g', 'd8'], tan: ['g', 'd9'], rect: ['h', 'd9'],
  pct: ['h', 'd7'], pctsum: ['h', 'd1'], yhat: ['h', 'd6'], polar: ['h', 'd8'], exp: ['g', 'd2'], ln: ['f', 'd2'], splus: ['g', 'rs'],
  div: ['f', 'eex'], sto: ['h', 'dot'], mul: ['f', 'clx'], rcl: ['h', 'd0'], dot: ['f', 'gsb'], fix: ['f', 'b'],
}

/** What the tape calls each key, plain and shifted. */
const NAMES: Partial<Record<Key91, [plain: string, gold?: string]>> = {
  sqrt: ['√X', 'H.MS+'], sq: ['X²', 'H.MS−'], pow: ['Yˣ', '→H.MS'], recip: ['1/X', 'H.MS→'], sin: ['SIN', 'SIN⁻¹'], cos: ['COS', 'COS⁻¹'], tan: ['TAN', 'TAN⁻¹'],
  rect: ['→R', 's'], pct: ['%', 'Δ%'], pctsum: ['%Σ', 'N!'], yhat: ['ŷ', 'L.R.'], polar: ['→P', 'x̄'], exp: ['eˣ', '10ˣ'], ln: ['LN', 'LOG'], splus: ['Σ+', 'Σ−'],
  swap: ['X⇄Y'], rdn: ['R↓'], rup: ['R↑'], enter: ['ENT↑'], chs: ['CHS'], div: ['÷', 'CL REG'], sto: ['ST', 'π'], mul: ['×', 'CL Σ'], rcl: ['RC', 'LSTX'],
  sub: ['−'], clx: ['CLX'], add: ['+'],
}

const LENGTH = 300

export class Calculator91 extends Calculator34 {
  paper: string[] = []
  printMode: PrintMode = 'man'
  private shift = false

  constructor() {
    super()
    this.statBase = 10
    this.format = { style: 'fix', places: 2 }
  }

  override get registerCount(): number {
    return 16
  }

  override get armed(): Key25 | null {
    return this.shift ? ('f' as Key25) : super.armed
  }

  override press(k: Key91 | Key34 | Key25): void {
    const key = k as Key91
    if (this.error) {
      this.shift = false
      return super.press('clx')
    }
    if (key === 'f') {
      this.shift = !this.shift
      return
    }
    const gold = this.shift
    this.shift = false
    const name = NAMES[key]?.[gold ? 1 : 0]
    // The tape shows the number a function was given, then its name.
    const given = this.x
    const operand = this.armed !== null
    if (key === 'print') {
      if (!gold) this.jot(this.x, '***')
      return
    }
    if (gold && key === 'enter') return (['t', 'z', 'y', 'x'] as const).forEach((n) => this.jot(this[n], n.toUpperCase()))
    if (gold && key === 'chs') return this.memory.slice(0, 16).forEach((v, i) => this.jot(v, i < 10 ? `R${i}` : `R.${i - 10}`))
    if (gold && key === 'eex') return ['n', 'Σx', 'Σx²', 'Σy', 'Σy²', 'Σxy'].forEach((n, i) => this.jot(this.memory[10 + i]!, n))
    if (gold && key === 'clx') this.clearAll()
    else if (gold && (key === 'sqrt' || key === 'sq')) this.addTime(key === 'sqrt' ? 'add' : 'sub')
    else if (!gold && key === 'pctsum') this.percentOfSum()
    else (gold ? GOLD[key] : PLAIN[key])?.forEach((step) => super.press(step))

    if (this.printMode === 'man' || !name || operand) return
    this.jot(key === 'enter' || key === 'chs' ? this.x : given, name)
    if (this.printMode === 'all' && !['enter', 'chs', 'sto', 'clx'].includes(key)) this.jot(this.x, '***')
  }

  protected number(v: number): string {
    const kept = this.x
    const entry = this.entry
    this.x = v
    this.entry = null
    const text = this.displayText.trim()
    this.x = kept
    this.entry = entry
    return text
  }

  protected jot(v: number, name: string): void {
    this.paper = [...this.paper, `${this.number(v).padStart(16)}  ${name}`].slice(-LENGTH)
  }

  private clearAll(): void {
    this.entry = null
    this.x = this.y = this.z = this.t = 0
    this.memory.fill(0)
    this.lift = false
  }

  /** H.MS+ and H.MS−: both numbers are hours, minutes and seconds. */
  private addTime(op: 'add' | 'sub'): void {
    const keys: Key34[] = ['g', 'd6', 'swap', 'g', 'd6', 'swap', op, 'f', 'd6']
    this.entry = null
    const last = this.x
    keys.forEach((k) => super.press(k))
    this.lastX = last
  }

  private percentOfSum(): void {
    this.entry = null
    const total = this.memory[11]!
    if (total === 0) return this.fail()
    this.lastX = this.x
    this.x = cap((this.x / total) * 100)
    this.lift = true
  }

  override get display() {
    const shown = super.display
    return this.error ? { ...shown, mantissa: 'Error' } : shown
  }

  static override fromJSON(raw: unknown): Calculator91 {
    const c = new Calculator91()
    const base = Calculator34.fromJSON(raw)
    for (const key of ['x', 'y', 'z', 't', 'lastX', 'angle', 'memory'] as const) Object.assign(c, { [key]: base[key] })
    const s = (raw ?? {}) as { paper?: unknown; printMode?: unknown; format?: unknown }
    if (s.format) c.format = base.format
    c.paper = Array.isArray(s.paper) ? s.paper.filter((l): l is string => typeof l === 'string').slice(-LENGTH) : []
    c.printMode = s.printMode === 'norm' || s.printMode === 'all' ? s.printMode : 'man'
    c.lift = true
    return c
  }

  override toJSON() {
    return { ...super.toJSON(), paper: this.paper, printMode: this.printMode }
  }
}
