// HP-37E and HP-38E style calculators, from their owner's handbooks. Their functions are a subset of
// the 12C's, so each key here presses the matching 12C key. The one difference kept: these two
// give the number of periods as a fraction, where the 12C rounds it up.

import { Calculator12C, type Prefix } from '../engine12c/calculator'
import type { Key12 } from '../engine12c/layout'

export type Model = '37E' | '38E'
export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
export type KeyF =
  | Digit | 'n' | 'i' | 'pv' | 'pmt' | 'fv' | 'sto' | 'rcl' | 'pct' | 'pctT' | 'f' | 'g'
  | 'enter' | 'chs' | 'swap' | 'clx' | 'sub' | 'add' | 'mul' | 'div' | 'dot' | 'last'

class Core extends Calculator12C {
  protected override periods(n: number): number {
    return n > 0.995 && n < 1 ? 1 : n
  }

  /** 37E PRICE: the selling price from the cost in X and a markup, as a percent of price, in Y. */
  price(): void {
    this.binary((markup, cost) => (markup === 100 ? null : cost / (1 - markup / 100)))
  }
}

/** The 12C keys that do one thing: [shift, key]. */
type Send = [Prefix, Key12]
type Table = Partial<Record<KeyF, Send>>

const PLAIN: Table = {
  n: ['none', 'n'], i: ['none', 'i'], pv: ['none', 'pv'], pmt: ['none', 'pmt'], fv: ['none', 'fv'],
  sto: ['none', 'sto'], rcl: ['none', 'rcl'], pct: ['none', 'pct'], enter: ['none', 'enter'], chs: ['none', 'chs'],
  swap: ['none', 'swap'], pctT: ['none', 'pctT'], clx: ['none', 'clx'], sub: ['none', 'subtract'], add: ['none', 'add'], mul: ['none', 'multiply'],
  div: ['none', 'divide'], dot: ['none', 'dot'],
  ...(Object.fromEntries(Array.from({ length: 10 }, (_, d) => [`d${d}`, ['none', `d${d}`]])) as Table),
}

const GOLD: Record<Model, Table> = {
  '37E': {
    n: ['g', 'n'], i: ['g', 'i'], pv: ['none', 'recip'], pmt: ['g', 'yx'], fv: ['none', 'yx'],
    sto: ['g', 'recip'], rcl: ['g', 'pctT'], pct: ['none', 'deltaPct'], enter: ['f', 'n'], chs: ['f', 'swap'],
    swap: ['none', 'rollDown'], clx: ['f', 'clx'], sub: ['g', 'd0'], add: ['g', 'dot'], mul: ['g', 'd2'], div: ['g', 'd3'], last: ['g', 'sigma'],
  },
  '38E': {
    n: ['f', 'n'], i: ['f', 'i'], pv: ['f', 'pv'], pmt: ['f', 'pmt'], fv: ['f', 'fv'],
    sto: ['g', 'yx'], rcl: ['none', 'pctT'], pct: ['none', 'deltaPct'], enter: ['f', 'enter'], chs: ['f', 'swap'],
    swap: ['f', 'sst'], clx: ['f', 'clx'], sub: ['g', 'eex'], add: ['g', 'chs'], mul: ['g', 'pct'], div: ['none', 'recip'], last: ['none', 'sigma'],
  },
}

const BLUE: Table = {
  n: ['g', 'n'], i: ['g', 'i'], pv: ['g', 'pv'], pmt: ['g', 'pmt'], fv: ['g', 'fv'],
  sto: ['none', 'yx'], rcl: ['g', 'recip'], pct: ['g', 'pctT'], enter: ['g', 'enter'], chs: ['none', 'eex'],
  swap: ['none', 'rollDown'], clx: ['f', 'rollDown'], sub: ['f', 'rs'], d7: ['g', 'rollDown'], d8: ['g', 'sst'], d9: ['none', 'sst'],
  add: ['g', 'd9'], d4: ['g', 'rs'], d5: ['g', 'swap'], d6: ['g', 'clx'], mul: ['g', 'deltaPct'], d1: ['g', 'd2'], d2: ['g', 'd1'],
  d3: ['g', 'd3'], div: ['g', 'd6'], d0: ['g', 'd0'], dot: ['g', 'dot'], last: ['g', 'sigma'],
}

/** The last key: Σ+ on the 37E, R/S on the 38E. */
const LAST: Record<Model, Send> = { '37E': ['none', 'sigma'], '38E': ['none', 'rs'] }

/** Keys by row and position, for the codes a program line shows. */
export const ROWS: KeyF[][] = [
  ['n', 'i', 'pv', 'pmt', 'fv'],
  ['sto', 'rcl', 'pct', 'f', 'g'],
  ['enter', 'chs', 'swap', 'clx'],
  ['sub', 'd7', 'd8', 'd9'],
  ['add', 'd4', 'd5', 'd6'],
  ['mul', 'd1', 'd2', 'd3'],
  ['div', 'd0', 'dot', 'last'],
]

function code(key: KeyF): string {
  if (/^d\d$/.test(key)) return `0${key[1]}`
  const row = ROWS.findIndex((r) => r.includes(key))
  // ENTER is as wide as two keys, so its row counts on from 1 like the others.
  return `${row + 1}${ROWS[row]!.indexOf(key) + 1}`
}

export class CalculatorF {
  core: Calculator12C = new Core()
  prefix: 'f' | 'g' | null = null

  constructor(readonly model: Model) {}

  get armed(): KeyF | null {
    return this.prefix
  }

  press(key: KeyF): void {
    const core = this.core
    if (core.running || core.error !== null) {
      this.prefix = null
      core.press('n')
      return
    }
    if (key === 'f' || (key === 'g' && this.model === '38E')) {
      this.prefix = this.prefix === key ? null : key
      return
    }
    const shift = this.prefix
    this.prefix = null
    // PRICE has no 12C counterpart.
    if (shift === 'f' && key === 'pctT' && this.model === '37E') return (core as Core).price()
    // f and a digit sets the number of decimals.
    const send: Send | undefined =
      shift === 'f' && /^d\d$/.test(key) ? ['f', key as Key12]
      : shift === 'f' ? GOLD[this.model][key]
      : shift === 'g' ? BLUE[key]
      : key === 'last' ? LAST[this.model]
      : PLAIN[key]
    if (!send) return
    const [prefix, to] = send
    if (prefix === 'f') core.press('shiftF')
    if (prefix === 'g') core.press('shiftG')
    core.press(to)
  }

  /** Ticks left of a PSE. */
  private pause = 0

  /** Runs one program line; true if the display may have changed. */
  step(): boolean {
    const core = this.core
    if (!core.running) return false
    if (core.pausing) {
      if (this.pause === 0) this.pause = 25
      else if (--this.pause === 0) core.pausing = false
      return true
    }
    core.step()
    return true
  }

  /** The key on this calculator that stores as the given 12C line. */
  private lineCodes(prefix: Prefix, to: Key12): string {
    const is = (s?: Send) => s && s[0] === prefix && s[1] === to
    const find = (t: Table) => (Object.keys(t) as KeyF[]).find((k) => is(t[k]))
    const plain = is(LAST[this.model]) ? 'last' : find(PLAIN)
    if (plain) return code(plain)
    const gold = find(GOLD[this.model])
    if (gold) return `${code('f')} ${code(gold)}`
    const blue = find(BLUE)
    if (blue) return `${code('g')} ${code(blue)}`
    return `${prefix === 'f' ? code('f') : prefix === 'g' ? code('g') : ''} ${to}`.trim()
  }

  get display(): { mantissa: string; exponent: string; blinking: boolean } {
    const c = this.core
    const plain = (mantissa: string) => ({ mantissa, exponent: '', blinking: false })
    if (c.programMode && c.error === null) {
      const at = String(c.pc).padStart(2, '0')
      const line = c.program[c.pc - 1]
      return plain(line ? `${at}  ${this.lineCodes(line.prefix, line.key)}` : at)
    }
    if (c.running && !c.pausing) return { mantissa: 'running', exponent: '', blinking: true }
    const text = c.displayText.replace(/,/g, '')
    if (c.error !== null) return plain(text)
    const [mantissa = '', exponent = ''] = text.split(' ')
    return { mantissa, exponent, blinking: false }
  }

  get displayText(): string {
    const d = this.display
    return d.exponent ? `${d.mantissa} ${d.exponent}` : d.mantissa
  }

  get begin(): boolean {
    return this.core.begin
  }

  /** One switch sets payments at the start or end of the period, and on the 38E the date order. */
  setSwitch(begin: boolean): void {
    this.core.begin = begin
    if (this.model === '38E') this.core.dayFirst = begin
  }

  toJSON() {
    return this.core.toJSON()
  }

  static fromJSON(model: Model, raw: unknown): CalculatorF {
    const c = new CalculatorF(model)
    if (raw && typeof raw === 'object') c.core = Object.setPrototypeOf(Calculator12C.fromJSON(raw as Record<string, unknown>), Core.prototype)
    return c
  }
}
