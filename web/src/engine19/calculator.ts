// HP-19C-style calculator: the 29C with a printer, from the HP-19C/29C Owner's Handbook. The paper
// tape is kept as text.

import { Calculator29, type Key29 } from '../engine29/calculator'
import { CODES, type Key25 } from '../engine25/calculator'

export type Key19 = Key29 | 'prx'
export type PrintMode = 'man' | 'norm'

/** Each key's row and place, as the 19C's program listing shows them. */
const PLACES: Partial<Record<Key19 | Key25, string>> = {
  swap: '11', rdn: '12', gsb: '13', gto: '14', sst: '15', f: '16', enter: '21', chs: '22', eex: '23', clx: '24', g: '25',
  sub: '31', splus: '35', add: '41', sto: '45', mul: '51', rcl: '55', div: '61', dot: '63', rs: '64', prx: '65',
}

const NAMES: Partial<Record<Key19, string>> = {
  enter: 'ENT↑', chs: 'CHS', eex: 'EEX', clx: 'CLX', add: '+', sub: '−', mul: '×', div: '÷', swap: 'X⇄Y', rdn: 'R↓', splus: 'Σ+',
  sto: 'ST', rcl: 'RC', gto: 'GTO', gsb: 'GSB', rs: 'R/S', dot: '.', sst: 'SST',
}

const LENGTH = 300

export class Calculator19 extends Calculator29 {
  paper: string[] = []
  printMode: PrintMode = 'man'
  private recent: Key19[] = []

  override press(k: Key19 | Key25): void {
    const key = k as Key19
    this.recent = [...this.recent, key].slice(-4)
    const wasRunning = this.running
    super.press(key as Key29)
    // NORM notes each finished keyboard function on the tape.
    const done = this.keys.length === 0
    if (done && this.printMode === 'norm' && !wasRunning && !this.programMode && !/^d\d$|^prx$|^dot$/.test(key)) {
      const name = NAMES[key]
      if (name) this.print(`${this.number(this.x).padStart(16)}  ${name}`)
    }
  }

  private print(line: string): void {
    this.paper = [...this.paper, line].slice(-LENGTH)
  }

  private number(v: number): string {
    const kept = this.x
    this.x = v
    const d = this.shown()
    this.x = kept
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  private labelled(name: string, v: number): void {
    this.print(`${this.number(v).padStart(16)}  ${name}`)
  }

  protected override run29(step: Key25[]): void {
    const [a, b] = step as Key19[]
    const listing = a === 'g' && b === 'enter'
    const printing = a === 'prx' || ((a === 'f' || a === 'g') && b === 'prx') || (a === 'f' && (b === 'sto' || b === 'rcl')) || listing
    if (!printing) return super.run29(step)
    this.entry = null
    if (a === 'prx') this.labelled('***', this.x)
    else if (a === 'g' && b === 'prx') this.print('')
    else if (b === 'prx') for (const [n, v] of [['T', this.t], ['Z', this.z], ['Y', this.y], ['X', this.x]] as const) this.labelled(n, v)
    else if (b === 'rcl') this.memory.forEach((v, i) => this.labelled(`R${i < 10 ? i : i < 16 ? `.${i - 10}` : i}`, v))
    else if (b === 'sto') ['n', 'Σx', 'Σx²', 'Σy', 'Σy²', 'Σxy'].forEach((n, i) => this.labelled(n, this.memory[10 + i]!))
    else this.listProgram()
    this.lift = true
  }

  /** PRT PRGM: from the current step until two R/S in a row, or the end of memory. */
  private listProgram(): void {
    const steps = this.program as Key19[][]
    for (let i = Math.max(0, this.pc - 1); i < steps.length; i++) {
      const step = steps[i]!
      this.print(`${String(i + 1).padStart(2, '0')}  ${step.map((k) => this.codeOf(k as Key29)).join(' ')}`)
      if (step[0] === 'rs' && steps[i + 1]?.[0] === 'rs') break
    }
  }

  protected override codeOf(key: Key25 | Key29): string {
    return PLACES[key as Key25] ?? CODES[key as Key25]
  }

  static override fromJSON(raw: unknown): Calculator19 {
    const s = (raw ?? {}) as Record<string, unknown>
    const c = Object.assign(new Calculator19(), Calculator29.fromJSON(s))
    Object.setPrototypeOf(c, Calculator19.prototype)
    c.paper = Array.isArray(s.paper) ? s.paper.filter((l): l is string => typeof l === 'string').slice(-LENGTH) : []
    c.printMode = s.printMode === 'norm' ? 'norm' : 'man'
    c.recent = []
    return c
  }

  override toJSON() {
    return { ...super.toJSON(), paper: this.paper, printMode: this.printMode }
  }
}
