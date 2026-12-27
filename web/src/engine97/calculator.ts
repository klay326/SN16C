// HP-97-style calculator, from the HP-97 Owner's Handbook: the 67's twin with one shift key, a
// wider keyboard and a printer. Each key is turned into the 67's keys for the same instruction.

import { Calculator67, type Command, type Key67 } from '../engine67/calculator'

export type Digit = 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
export type Key97 =
  | Digit | 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'lbl' | 'gto' | 'gsb' | 'rtn' | 'bst' | 'sst'
  | 'pow' | 'ln' | 'exp' | 'polar' | 'sto' | 'rcl' | 'sin' | 'cos' | 'tan' | 'rect' | 'ind' | 'i'
  | 'rs' | 'recip' | 'sq' | 'sqrt' | 'pct' | 'sigma' | 'fix' | 'sci' | 'eng' | 'print'
  | 'enter' | 'chs' | 'eex' | 'div' | 'rdn' | 'mul' | 'swap' | 'sub' | 'clx' | 'add' | 'dot' | 'dsp'

const PLAIN: Partial<Record<Key97, Key67[]>> = {
  a: ['a'], b: ['b'], c: ['c'], d: ['d'], e: ['e'], rtn: ['h', 'gto'], bst: ['h', 'sst'], sst: ['sst'],
  pow: ['h', 'd5'], ln: ['f', 'd7'], exp: ['g', 'd7'], polar: ['g', 'd1'], sin: ['f', 'd4'], cos: ['f', 'd5'], tan: ['f', 'd6'], rect: ['f', 'd1'],
  ind: ['ind'], rs: ['rs'], recip: ['h', 'd4'], sq: ['g', 'd9'], sqrt: ['f', 'd9'], pct: ['f', 'd0'], sigma: ['sigma'],
  fix: ['f', 'dsp'], sci: ['g', 'dsp'], eng: ['h', 'dsp'], print: ['f', 'rs'],
  enter: ['enter'], chs: ['chs'], eex: ['eex'], div: ['div'], rdn: ['h', 'd8'], mul: ['mul'], swap: ['h', 'd7'], sub: ['sub'], clx: ['clx'], add: ['add'],
  dot: ['dot'], dsp: ['dsp'],
  d0: ['d0'], d1: ['d1'], d2: ['d2'], d3: ['d3'], d4: ['d4'], d5: ['d5'], d6: ['d6'], d7: ['d7'], d8: ['d8'], d9: ['d9'],
}

const GOLD: Partial<Record<Key97, Key67[]>> = {
  a: ['g', 'gto', 'a'], b: ['g', 'gto', 'b'], c: ['g', 'gto', 'c'], d: ['g', 'gto', 'd'], e: ['g', 'gto', 'e'],
  lbl: ['h', 'sub'], gto: ['h', 'add'], gsb: ['h', 'mul'], rtn: ['f', 'ind'],
  pow: ['h', 'd6'], ln: ['f', 'd8'], exp: ['g', 'd8'], polar: ['f', 'dot'], sto: ['g', 'd3'], rcl: ['f', 'd3'],
  sin: ['g', 'd4'], cos: ['g', 'd5'], tan: ['g', 'd6'], rect: ['g', 'dot'], ind: ['g', 'd2'], i: ['f', 'd2'],
  rs: ['h', 'd1'], recip: ['h', 'div'], sq: ['f', 'sigma'], sqrt: ['g', 'sigma'], pct: ['g', 'd0'], sigma: ['h', 'sigma'],
  fix: ['h', 'rs'], eng: ['h', 'd3'], print: ['g', 'rs'],
  enter: ['h', 'enter'], chs: ['h', 'chs'], eex: ['h', 'eex'], div: ['h', 'd2'], rdn: ['h', 'd9'], swap: ['h', 'ind'], mul: ['g', 'mul'], sub: ['f', 'mul'], clx: ['f', 'chs'],
  d4: ['f', 'add'], d5: ['f', 'sub'], d6: ['f', 'div'], d7: ['g', 'add'], d8: ['g', 'sub'], d9: ['g', 'div'],
  d1: ['h', 'clx'], d2: ['f', 'eex'], d3: ['f', 'clx'], dsp: ['h', 'd0'], add: ['h', 'dot'],
}

type Waiting = 'sto' | 'rcl' | 'gto' | 'gsb' | 'lbl' | 'dsp' | 'dsz' | 'isz'

const isDigit = (k: Key97) => k.length === 2 && k[0] === 'd'
const isLetter = (k: Key97): k is 'a' | 'b' | 'c' | 'd' | 'e' => k.length === 1 && 'abcde'.includes(k)
const LENGTH = 300

export class Calculator97 extends Calculator67 {
  paper: string[] = []
  private shift = false
  private waiting: Waiting | null = null
  /** The keys already given for an unfinished instruction, such as STO +. */
  private middle: Key67[] = []

  override get armed(): Key67 | null {
    return (this.shift ? 'f' : this.waiting) as Key67 | null
  }

  override press(k: Key97 | Key67): void {
    const key = k as Key97
    if (this.busy) return super.press('rs')
    if (this.error) {
      this.cancel()
      return super.press('rs')
    }
    if (this.waiting) return this.operand(key)
    if (this.shift) {
      this.shift = false
      if (key === 'f') return
      if (key === 'bst') return void (this.waiting = 'dsz')
      if (key === 'sst') return void (this.waiting = 'isz')
      return this.send(GOLD[key])
    }
    if (key === 'f') return void (this.shift = true)
    if (key === 'sto' || key === 'rcl' || key === 'gto' || key === 'gsb' || key === 'lbl' || key === 'dsp') return void (this.waiting = key)
    this.send(PLAIN[key])
  }

  private send(keys: Key67[] | undefined): void {
    keys?.forEach((key) => super.press(key))
  }

  private cancel(): void {
    this.shift = false
    this.waiting = null
    this.middle = []
  }

  /** The key or keys naming a register, label or digit count. */
  private operand(key: Key97): void {
    const waiting = this.waiting!
    const before = this.middle
    const finish = (keys: Key67[]) => {
      this.cancel()
      this.send(keys)
    }
    if (waiting === 'dsz' || waiting === 'isz') {
      const at: Key67 = waiting === 'dsz' ? 'sto' : 'rcl'
      return key === 'i' ? finish(['f', at]) : key === 'ind' ? finish(['g', at]) : this.cancel()
    }
    const plain = PLAIN[key]?.[0]
    if (waiting === 'sto' || waiting === 'rcl') {
      if (waiting === 'sto' && !before.length && (key === 'add' || key === 'sub' || key === 'mul' || key === 'div')) return void this.middle.push(key)
      if (waiting === 'rcl' && key === 'sigma') return finish(['rcl', 'sigma'])
      if (key === 'i' && !before.length) return finish(['h', waiting])
      if (isDigit(key) || isLetter(key) || key === 'ind') return finish([waiting, ...before, plain!])
      return this.cancel()
    }
    if (waiting === 'dsp') return isDigit(key) ? finish(['dsp', plain!]) : key === 'i' || key === 'ind' ? finish(['dsp', 'ind']) : this.cancel()

    // Labels: 0-9, A-E, a-e after f, or the number in I.
    if (key === 'f' && !this.shift) return void (this.shift = true)
    const small = this.shift
    this.shift = false
    const start: Record<'gto' | 'gsb' | 'lbl', Key67[]> = { gto: ['gto'], gsb: ['f', 'gto'], lbl: ['f', 'sst'] }
    if (small) {
      if (!isLetter(key)) return this.cancel()
      return finish(waiting === 'lbl' ? ['g', 'sst', 'f', key] : [...start[waiting], 'f', key])
    }
    if (waiting === 'gto' && key === 'dot' && !before.length) return void this.middle.push('dot')
    if (before[0] === 'dot') {
      if (!isDigit(key)) return this.cancel()
      this.middle.push(plain!)
      return this.middle.length === 4 ? finish(['gto', ...this.middle]) : undefined
    }
    if (waiting !== 'lbl' && (key === 'i' || key === 'ind')) return finish([...start[waiting], 'ind'])
    return isDigit(key) || isLetter(key) ? finish([...start[waiting], plain!]) : this.cancel()
  }

  override setMode(mode: 'run' | 'prgm'): void {
    this.cancel()
    super.setMode(mode)
  }

  // The printer.

  private line(value: number, name: string): void {
    const kept = this.x
    const frames = this.frames
    this.frames = []
    this.x = value
    const text = this.displayText.trim()
    this.x = kept
    this.frames = frames
    this.paper = [...this.paper, `${text.padStart(16)}  ${name}`].slice(-LENGTH)
  }

  protected override execute(command: Command, inProgram: boolean, at = 0): void {
    super.execute(command, inProgram, at)
    const { op } = command
    if (op !== 'printx' && op !== 'stk' && op !== 'regs' && op !== 'space') return
    this.frames = []
    if (op === 'space') this.paper = [...this.paper, ''].slice(-LENGTH)
    else if (op === 'printx') this.line(this.x, '***')
    else if (op === 'stk') (['t', 'z', 'y', 'x'] as const).forEach((n) => this.line(this[n], n.toUpperCase()))
    else this.r.forEach((v, i) => this.line(v, i < 10 ? `R${i}` : i < 20 ? `S${i - 10}` : 'ABCDEI'[i - 20]!))
  }

  static override fromJSON(raw: unknown): Calculator97 {
    const c = new Calculator97()
    Object.assign(c, Calculator67.fromJSON(raw))
    const paper = (raw as { paper?: unknown } | null)?.paper
    c.paper = Array.isArray(paper) ? paper.filter((l): l is string => typeof l === 'string').slice(-LENGTH) : []
    return c
  }

  override toJSON() {
    return { ...super.toJSON(), paper: this.paper }
  }
}
