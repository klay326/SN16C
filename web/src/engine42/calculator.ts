// HP-42S-style engine, written from the HP-42S Owner's Manual. This file holds the state, the
// keyboard, the menus and the display; the functions themselves are in functions.ts.

import { BOTH, Fault, ONE } from '../engine28/commands'
import { ArrayFault } from '../engine28/matrix'
import { FUNCTIONS, type Param } from './functions'
import { MENUS } from './menus'
import { defaultModes, Err, err, formatReal, formatValue, num, type Modes, type Obj } from './value'
import { listing, resume, type Instr } from './program'
import { display as matrixText } from './matrices'

export type Key42 =
  | 'sigma' | 'inv' | 'sqrt' | 'log' | 'ln' | 'xeq'
  | 'sto' | 'rcl' | 'rdn' | 'sin' | 'cos' | 'tan'
  | 'enter' | 'swap' | 'chs' | 'eex' | 'back'
  | 'up' | 'd7' | 'd8' | 'd9' | 'div'
  | 'down' | 'd4' | 'd5' | 'd6' | 'mul'
  | 'shift' | 'd1' | 'd2' | 'd3' | 'sub'
  | 'exit' | 'd0' | 'dot' | 'rs' | 'add'

export const TOP_KEYS: Key42[] = ['sigma', 'inv', 'sqrt', 'log', 'ln', 'xeq']

/** What each key does: unshifted, shifted. A name starting with > opens a menu. */
export const KEYS: Record<Key42, [string, string]> = {
  sigma: ['Σ+', 'Σ-'], inv: ['1/X', 'Y↑X'], sqrt: ['SQRT', 'X↑2'], log: ['LOG', '10↑X'], ln: ['LN', 'E↑X'], xeq: ['XEQ', 'GTO'],
  sto: ['STO', 'COMPLEX'], rcl: ['RCL', '%'], rdn: ['R↓', 'PI'], sin: ['SIN', 'ASIN'], cos: ['COS', 'ACOS'], tan: ['TAN', 'ATAN'],
  enter: ['ENTER', 'ALPHA'], swap: ['X<>Y', 'LASTX'], chs: ['+/-', '>MODES'], eex: ['E', '>DISP'], back: ['←', '>CLEAR'],
  up: ['▲', 'BST'], d7: ['7', '>SOLVER'], d8: ['8', '>∫f(x)'], d9: ['9', '>MATRIX'], div: ['÷', '>STAT'],
  down: ['▼', 'SST'], d4: ['4', '>BASE'], d5: ['5', '>CONVERT'], d6: ['6', '>FLAGS'], mul: ['×', '>PROB'],
  shift: ['', ''], d1: ['1', 'ASSIGN'], d2: ['2', '>CUSTOM'], d3: ['3', '>PGM.FCN'], sub: ['-', '>PRINT'],
  exit: ['EXIT', 'OFF'], d0: ['0', '>TOP.FCN'], dot: ['.', 'SHOW'], rs: ['R/S', 'PRGM'], add: ['+', '>CATALOG'],
}

export type Arg = { n: number; ind?: boolean } | { name: string; ind?: boolean } | { st: string; ind?: boolean }

interface Prompt { command: string; kind: Param; digits: string; ind: boolean; stack: boolean; name: string | null; op: string; extra?: string }

export interface Item { label: string; run: () => void }
/** A menu: fixed names, or a catalog built when it is shown. */
export interface Menu { name: string; page: number; items?: () => Item[] }

export class Calculator42 {
  x: Obj = num(0)
  y: Obj = num(0)
  z: Obj = num(0)
  t: Obj = num(0)
  lastx: Obj = num(0)
  lift = false
  entry: string | null = null
  shift = false
  modes: Modes = defaultModes()
  flags = new Set<number>([26, 27, 29, 74])
  registers: Obj[] = Array.from({ length: 25 }, () => num(0))
  vars = new Map<string, Obj>()
  alpha = ''
  /** 'on' while typing into the Alpha register. */
  alphaMode = false
  alphaAppend = false
  menus: Menu[] = []
  prompt: Prompt | null = null
  message: string | null = null
  program: Instr[] = [{ op: 'END' }]
  pc = 0
  returns: number[] = []
  programming = false
  running = false
  waiting = 0
  /** Set by STOP, PROMPT and INPUT. */
  halt = false
  /** Set while the program is halted for a menu choice or a key. */
  keyWait = false
  waitingForKey = false
  lastKey = 0
  custom: (string | null)[] = []
  assigning: string | null = null
  keyMenu: ({ op: 'GTO' | 'XEQ'; label: Arg } | null)[] = []
  solveProgram: string | null = null
  integrateProgram: string | null = null
  integrateVariable: string | null = null
  solveVariable: string | null = null
  solveGuesses = 0
  indexed: string | null = null
  i = 0
  j = 0
  grow = false
  /** The matrix editor: the name of the matrix, or null for the one in X. */
  editor: { name: string | null; i: number; j: number; value: Obj } | null = null
  sigmaReg = 11
  sigmaSix = false
  fit: 'LIN' | 'LOG' | 'EXP' | 'PWR' = 'LIN'
  seed = 0.5284163
  paper: string[] = []
  beeps: [number, number][] = []
  pixels: Uint8Array | null = null
  inputName: Arg | null = null
  /** Set while a solver or integrator is calling a program. */
  nested = 0

  // ----- what the functions use

  get angleFactor(): number {
    return this.modes.angle === 'DEG' ? Math.PI / 180 : this.modes.angle === 'GRAD' ? Math.PI / 200 : 1
  }
  flag(n: number): boolean {
    return this.flags.has(n)
  }
  setFlag(n: number, on: boolean): void {
    if (on) this.flags.add(n)
    else this.flags.delete(n)
  }
  format(v: Obj): string {
    return formatValue(v, this.modes, this.angleFactor)
  }

  push(v: Obj): void {
    if (this.lift) {
      this.t = this.z
      this.z = this.y
      this.y = this.x
    }
    this.x = v
    this.lift = true
  }
  /** Replaces X by a result, saving it in LAST X. */
  result(v: Obj): void {
    this.lastx = this.x
    this.x = v
    this.lift = true
  }
  /** Replaces X and Y by a result and drops the stack. */
  combine(v: Obj): void {
    this.lastx = this.x
    this.x = v
    this.y = this.z
    this.z = this.t
    this.lift = true
  }
  drop(): Obj {
    const v = this.x
    this.x = this.y
    this.y = this.z
    this.z = this.t
    return v
  }
  real(v: Obj = this.x): number {
    if (v.t === 'str') return err('Alpha Data is Invalid')
    return v.t === 'real' ? v.v : err('Invalid Type')
  }
  integer(v: Obj = this.x): number {
    return Math.trunc(Math.abs(this.real(v)))
  }

  // ----- storage

  private stackGet(name: string): Obj {
    return name === 'X' ? this.x : name === 'Y' ? this.y : name === 'Z' ? this.z : name === 'T' ? this.t : this.lastx
  }
  private stackSet(name: string, v: Obj): void {
    if (name === 'X') this.x = v
    else if (name === 'Y') this.y = v
    else if (name === 'Z') this.z = v
    else if (name === 'T') this.t = v
    else this.lastx = v
  }
  /** Follows an indirect parameter to the one it names. */
  target(arg: Arg): Arg {
    if (!arg.ind) return arg
    const v = this.read({ ...arg, ind: false })
    return v.t === 'str' ? { name: v.v } : v.t === 'real' ? { n: Math.trunc(Math.abs(v.v)) } : err('Invalid Type')
  }
  read(arg: Arg): Obj {
    const a = this.target(arg)
    if ('st' in a) return this.stackGet(a.st)
    if ('name' in a) return this.vars.get(a.name) ?? err('Nonexistent')
    const matrix = this.vars.get('REGS')
    if (matrix) return err('Restricted Operation')
    return this.registers[a.n] ?? err('Nonexistent')
  }
  write(arg: Arg, v: Obj): void {
    const a = this.target(arg)
    if ('st' in a) return this.stackSet(a.st, v)
    if ('name' in a) return void this.vars.set(a.name, v)
    if (a.n >= this.registers.length) return err('Nonexistent')
    if (v.t === 'arr') return err('Invalid Type')
    this.registers[a.n] = v
  }

  // ----- entry

  parseNumber(text: string): number {
    if (this.modes.base !== 10 && !/^[0-9A-F]+$/.test(text)) return err('Invalid Data')
    if (this.modes.base !== 10) {
      return Number(BigInt.asIntN(36, [...text].reduce((v, d) => v * BigInt(this.modes.base) + BigInt(parseInt(d, 16)), 0n)))
    }
    const [m, e] = text.split('E')
    const mantissa = m === '' || m === '-' ? (m === '-' ? -1 : 1) : Number(m)
    return mantissa * 10 ** Number(e && e !== '-' ? e : 0)
  }

  /** Shows the number being keyed in as X, unless it belongs to a program line or a matrix. */
  private show(): void {
    if (!this.programming && !this.editor) this.x = num(this.parseNumber(this.entry ?? ''))
  }

  private digit(d: string): void {
    // Only the digits of the current base.
    if (parseInt(d, 16) >= this.modes.base) return
    if (this.entry === null) {
      if (this.lift && !this.programming && !this.editor) this.push(this.x)
      this.entry = ''
    }
    const next = this.entry + d
    if (next.replace(/[-.]|E.*$/g, '').length > (this.modes.base === 10 ? 12 : 36)) return
    if (this.modes.base === 10 && !Number.isFinite(this.parseNumber(next))) return
    this.entry = next
    this.show()
  }

  finishEntry(): void {
    const text = this.entry
    if (text === null) return
    this.entry = null
    if (this.programming) return this.record({ op: '#', extra: text })
    const value = num(this.parseNumber(text))
    if (this.editor) return void (this.editor.value = value)
    this.x = value
    this.lift = true
  }

  private typeKey(key: 'dot' | 'eex' | 'chs'): boolean {
    if (key === 'chs') {
      if (this.entry === null) return false
      if (this.modes.base !== 10) {
        this.finishEntry()
        return false
      }
      const [m, e] = this.entry.split('E')
      const flip = (s: string) => (s.startsWith('-') ? s.slice(1) : `-${s}`)
      const next = e === undefined ? flip(m!) : `${m}E${flip(e)}`
      if (!Number.isFinite(this.parseNumber(next))) return true
      this.entry = next
      this.show()
      return true
    }
    // Points and exponents belong to decimal numbers.
    if (this.modes.base !== 10) return true
    if (key === 'eex') {
      if (this.entry === null) this.digit('1')
      if (!this.entry!.includes('E')) this.entry += 'E'
      return true
    }
    if (this.entry === null || !/[.E]/.test(this.entry)) this.digit(this.entry ? '.' : '0.')
    return true
  }

  // ----- running functions

  /** Runs one function, from the keyboard or a program. Returns false if a test failed. */
  execute(op: string, arg?: Arg, extra?: string): boolean {
    this.finishEntry()
    const f = FUNCTIONS[op]
    if (!f) return err('Nonexistent')
    return f.run(this, arg!, extra) !== false
  }

  /** Runs a function typed on the keyboard, or records it in program mode. */
  command(op: string, arg?: Arg, extra?: string): void {
    const f = FUNCTIONS[op]
    if (!f) return void (this.message = 'Nonexistent')
    if (this.programming && !f.immediate) return this.record({ op, ...(arg ? { arg } : {}), ...(extra === undefined ? {} : { extra }) })
    const before = [this.x, this.y, this.z, this.t, this.lastx] as const
    try {
      const passed = this.execute(op, arg, extra)
      if (f.test) this.message = passed ? 'Yes' : 'No'
      if (this.flag(55) && this.flag(21) && !f.test) this.paper.push(op)
    } catch (error) {
      ;[this.x, this.y, this.z, this.t, this.lastx] = before
      this.fault(error)
    }
  }

  fault(error: unknown): void {
    if (error instanceof Err || error instanceof Fault || error instanceof ArrayFault) this.message = error.message
    else throw error
    this.beeps.push([220, 0.1])
  }

  record(line: Instr): void {
    this.finishEntry()
    // Lines go in after the current one; END stays last.
    const at = this.atEnd() ? this.pc : this.pc + 1
    this.program.splice(at, 0, line)
    this.pc = at
  }
  private atEnd(): boolean {
    return this.program[this.pc]?.op === 'END'
  }

  /** Starts a command that takes a parameter, or runs it. */
  select(name: string): void {
    if (name.startsWith('>')) return this.openMenu(name.slice(1))
    if (this.assigning === '') {
      this.assigning = name
      return void (this.message = `ASSIGN "${name}" To _`)
    }
    const f = FUNCTIONS[name]
    if (!f) return void (this.message = 'Not Supported')
    this.finishEntry()
    if (f.param) {
      this.prompt = { command: name, op: name, kind: f.param, digits: '', ind: false, stack: false, name: null }
      return
    }
    this.command(name)
  }

  openMenu(name: string): void {
    this.finishEntry()
    if (name === 'ALPHA') {
      this.alphaMode = true
      this.alphaAppend = false
    }
    const top = this.menus[this.menus.length - 1]
    if (top?.name !== name) this.menus.push({ name, page: 0 })
  }
  closeMenus(): void {
    this.menus = []
  }

  private variableNames(test: (v: Obj) => boolean = () => true): string[] {
    return [...this.vars].filter(([, v]) => test(v)).map(([k]) => k)
  }
  labels(): string[] {
    return this.program.flatMap((l) => (l.op === 'LBL' && l.arg && 'name' in l.arg ? [l.arg.name] : []))
  }

  /** The six menu keys of the current page. */
  menuItems(): (Item | null)[] {
    const all = this.allItems()
    if (!all) return []
    const page = this.page()
    const shown = all.slice(page * 6, page * 6 + 6)
    return Array.from({ length: 6 }, (_, k) => shown[k] ?? null)
  }
  private page(): number {
    const menu = this.menus[this.menus.length - 1]
    const count = Math.max(1, Math.ceil((this.allItems()?.length ?? 0) / 6))
    return menu ? ((menu.page % count) + count) % count : 0
  }
  private scroll(by: number): void {
    const menu = this.menus[this.menus.length - 1]
    if (menu) menu.page = this.page() + by
  }

  private names(list: string[]): Item[] {
    return list.map((n) => ({ label: n.replace(/^>/, ''), run: () => this.select(n) }))
  }

  private allItems(): Item[] | null {
    const p = this.prompt
    if (p) {
      // While a parameter is wanted the menu lists what could be named.
      const names = p.kind === 'label' ? this.labels() : p.kind === 'register' || p.kind === 'variable' ? this.variableNames() : p.kind === 'matrix' ? this.variableNames((v) => v.t === 'arr') : []
      return names.length ? names.map((n) => ({ label: n, run: () => this.parameter({ name: n, ind: p.ind }) })) : null
    }
    if (this.editor) return this.names(['←', 'OLD', '↑', '↓', 'GOTO', '→', 'INSR', '', 'DELR', '', 'WRAP', 'GROW'])
    const menu = this.menus[this.menus.length - 1]
    if (!menu) return null
    if (menu.items) return menu.items()
    switch (menu.name) {
      case 'CUSTOM': return Array.from({ length: 18 }, (_, k) => ({ label: this.custom[k] ?? '', run: () => this.custom[k] && this.select(this.custom[k]!) }))
      case 'MENU': return this.keyMenu.slice(0, 6).map((m, k) => ({ label: this.menuLabels[k] ?? '', run: () => m && this.chooseKey(k) }))
      case 'VARMENU': return this.mvars(this.varProgram!).map((n) => ({ label: n, run: () => this.variableKey(n) }))
      case 'SOLVER': return this.programCatalog((name) => this.pickSolver(name))
      case '∫f(x)': return this.programCatalog((name) => this.pickIntegrand(name))
      case 'PGM': return this.programCatalog((name) => this.command('XEQ', { name }))
      case 'FCN': return Object.keys(FUNCTIONS).filter((n) => !['#', '"', 'KEYG2', 'KEYX2'].includes(n)).sort().map((n) => ({ label: n, run: () => this.select(n) }))
      case 'REAL': case 'CPX': case 'MAT': {
        const want = menu.name === 'REAL' ? 'real' : menu.name === 'CPX' ? 'cplx' : 'arr'
        return this.variableNames((v) => v.t === want).map((n) => ({ label: n, run: () => this.command('RCL', { name: n }) }))
      }
      case 'LIMITS': return ['LLIM', 'ULIM', 'ACC', '∫'].map((n) => ({ label: n, run: () => this.limitKey(n) }))
      case 'SIMQ': return ['MATA', 'MATB', 'MATX'].map((n) => ({ label: n, run: () => this.simultaneous(n) }))
    }
    if (menu.name.startsWith('ALPHA:')) return [...menu.name.slice(6)].map((ch) => ({ label: ch, run: () => this.typeAlpha(ch) }))
    return this.names(MENUS[menu.name] ?? [])
  }

  menuLabels: string[] = []
  varProgram: string | null = null
  private programCatalog(pick: (name: string) => void): Item[] {
    return this.labels().map((n) => ({ label: n, run: () => pick(n) }))
  }
  mvars(label: string): string[] {
    const start = this.program.findIndex((l) => l.op === 'LBL' && l.arg && 'name' in l.arg && l.arg.name === label)
    const found: string[] = []
    for (let k = start + 1; start >= 0 && this.program[k]?.op === 'MVAR'; k++) found.push((this.program[k]!.arg as { name: string }).name)
    return found
  }

  private pickSolver(name: string): void {
    this.solveProgram = name
    this.varProgram = name
    this.menus.push({ name: 'VARMENU', page: 0 })
    this.solveGuesses = 0
    this.integrating = false
  }
  private pickIntegrand(name: string): void {
    this.integrateProgram = name
    this.varProgram = name
    this.menus.push({ name: 'VARMENU', page: 0 })
    this.integrating = true
  }
  integrating = false

  /** A variable key in the solver or integrator: stores a typed value, else solves for it. */
  private variableKey(name: string): void {
    const typed = this.typed
    this.finishEntry()
    if (this.integrating) {
      if (typed) {
        this.vars.set(name, this.x)
        this.message = `${name}=${this.format(this.x)}`
      } else {
        this.integrateVariable = name
        this.menus.push({ name: 'LIMITS', page: 0 })
      }
      return
    }
    if (typed) {
      this.vars.set(name, this.x)
      this.solveGuesses = this.solveVariable === name ? this.solveGuesses + 1 : 1
      this.solveVariable = name
      this.message = `${name}=${this.format(this.x)}`
    } else this.command('SOLVE', { name })
  }
  /** Whether a number has been keyed in since the last menu choice. */
  private typed = false

  private simultaneous(name: string): void {
    const typed = this.typed
    this.finishEntry()
    if (name === 'MATX') return this.command('SIMQX')
    if (typed) this.command('STO', { name })
    else this.command('EDITN', { name })
  }

  private limitKey(name: string): void {
    const typed = this.typed
    this.finishEntry()
    if (name === '∫') return this.command('∫', { name: this.integrateVariable! })
    if (typed) {
      this.vars.set(name, this.x)
      this.message = `${name}=${this.format(this.x)}`
    } else if (this.vars.has(name)) this.push(this.vars.get(name)!)
  }

  private chooseKey(k: number): void {
    const entry = this.keyMenu[k]
    if (!entry) return
    this.finishEntry()
    this.lastKey = k + 1
    this.keyWait = false
    this.running = true
    this.command(entry.op, entry.label)
  }

  menuKey(index: number): void {
    if (this.message !== null) this.message = null
    if (this.shift && this.menus.length === 0 && !this.prompt && !this.editor) return this.press(TOP_KEYS[index]!)
    if (!this.allItems()) return this.press(TOP_KEYS[index]!)
    this.shift = false
    this.menuItems()[index]?.run()
    this.typed = false
  }

  // ----- parameters

  private parameter(arg: Arg): void {
    const p = this.prompt!
    this.prompt = null
    if (p.command === 'ASSIGN') {
      this.assigning = (arg as { name: string }).name
      return void (this.message = `ASSIGN "${this.assigning}" To _`)
    }
    this.command(p.op, arg, p.extra)
  }

  private promptKey(key: Key42): void {
    const p = this.prompt!
    const width = p.kind === 'size' ? 4 : p.kind === 'digits' ? 2 : 2
    if (key === 'exit') return void (this.prompt = null)
    if (key === 'back') {
      if (p.name !== null) p.name = p.name ? p.name.slice(0, -1) : null
      else if (p.digits) p.digits = p.digits.slice(0, -1)
      else if (p.stack) p.stack = false
      else if (p.ind) p.ind = false
      else this.prompt = null
      return
    }
    if (p.name !== null) {
      if (key === 'enter') return p.name ? this.parameter({ name: p.name, ind: p.ind }) : void (p.name = null)
      return
    }
    if (p.stack) {
      const st = ({ eex: 'X', swap: 'Y', rcl: 'Y', rdn: 'Z', sin: 'T', tan: 'T', log: 'L', ln: 'L' } as Partial<Record<Key42, string>>)[key]
      if (st) this.parameter({ st, ind: p.ind })
      return
    }
    // STO + - × ÷ and RCL + - × ÷.
    const arithmetic = ({ add: '+', sub: '-', mul: '×', div: '÷' } as Partial<Record<Key42, string>>)[key]
    if (arithmetic && (p.command === 'STO' || p.command === 'RCL') && !p.digits) {
      p.op = `${p.command}${arithmetic}`
      return
    }
    if (/^d\d$/.test(key)) {
      p.digits += key.slice(1)
      if (p.digits.length >= width) this.finishDigits()
      return
    }
    if (key === 'enter') {
      if (p.digits) return this.finishDigits()
      if (p.kind !== 'digits' && p.kind !== 'size' && (p.kind !== 'flag' || p.ind)) p.name = ''
      return
    }
    if (key === 'dot') {
      if (!p.digits && !p.ind && p.kind !== 'digits') p.ind = true
      else if (!p.digits && (p.kind === 'register' || p.ind)) p.stack = true
    }
  }
  private finishDigits(): void {
    const p = this.prompt!
    this.parameter({ n: Number(p.digits), ind: p.ind })
  }

  // ----- Alpha

  typeAlpha(ch: string): void {
    if (this.prompt) {
      if (this.prompt.name !== null && this.prompt.name.length < 7) this.prompt.name += ch
      return
    }
    if (!this.alphaMode) return
    this.alpha = ((this.alphaAppend ? this.alpha : '') + ch).slice(-44)
    this.alphaAppend = true
    // A letter leaves the group it was picked from.
    if (this.menus[this.menus.length - 1]?.name.startsWith('ALPHA:')) this.menus.pop()
  }
  private leaveAlpha(): void {
    if (!this.alphaMode) return
    this.alphaMode = false
    while (this.menus.some((m) => m.name.startsWith('ALPHA'))) this.menus.pop()
    if (this.programming && this.alphaAppend) this.record({ op: '"', extra: this.alpha })
    this.alphaAppend = false
  }

  /** Characters from a computer keyboard, while a name or the Alpha register wants them. */
  type(ch: string): boolean {
    if (this.prompt?.name !== null && this.prompt) return this.typeAlpha(ch), true
    if (this.alphaMode) return this.typeAlpha(ch), true
    return false
  }

  // ----- keys

  press(key: Key42): void {
    if (this.running) {
      if (this.keyWait && this.waitingForKey) {
        if (key === 'shift') return void (this.shift = !this.shift)
        const at = Object.keys(KEYS).indexOf(key)
        const [row, column] = at < 12 ? [Math.floor(at / 6), at % 6] : at < 17 ? [2, at - 12] : [3 + Math.floor((at - 17) / 5), (at - 17) % 5]
        this.lastKey = (row + 1) * 10 + column + 1 + (this.shift ? 37 : 0)
        this.shift = false
        this.keyWait = this.waitingForKey = false
        this.lift = true
        return this.push(num(this.lastKey))
      }
      if (this.keyWait && this.menus[this.menus.length - 1]?.name === 'MENU') {
        const top = TOP_KEYS.indexOf(key)
        if (top >= 0) return this.chooseKey(top)
      }
      this.running = false
      this.keyWait = false
      return void (this.message = null)
    }
    if (key === 'shift') return void (this.shift = !this.shift)
    const shifted = this.shift
    this.shift = false
    if (this.message !== null) {
      this.message = null
      if (key === 'back' || key === 'exit') return
    }
    if (this.prompt) return this.promptKey(key)
    const name = KEYS[key][shifted ? 1 : 0]

    if (this.assigning !== null && this.assigning !== '') {
      const slot = TOP_KEYS.indexOf(key)
      if (slot >= 0) {
        this.custom[slot + (shifted ? 6 : 0)] = this.assigning
        this.message = `"${this.assigning}" assigned`
      }
      this.assigning = null
      return
    }
    if (this.alphaMode) return this.alphaKey(key, name)

    if (!shifted) {
      const top = TOP_KEYS.indexOf(key)
      if (top >= 0 && this.allItems()) return this.menuKey(top)
      if (/^d\d$/.test(key)) {
        this.typed = true
        return this.digit(key.slice(1))
      }
      if (key === 'dot' || key === 'eex') {
        this.typed = true
        return void this.typeKey(key)
      }
      if (key === 'chs' && this.typeKey('chs')) return
    }
    switch (name) {
      case '←':
        if (this.entry !== null && this.entry.length > 1) {
          this.entry = this.entry.slice(0, -1)
          this.show()
          return
        }
        if (this.entry !== null) {
          this.entry = null
          if (this.programming || this.editor) return
          this.x = num(0)
          this.lift = false
          return
        }
        if (this.programming) return this.deleteLine()
        return this.command('CLX')
      case 'EXIT':
        this.finishEntry()
        if (this.editor) return this.command('EDITEXIT')
        if (this.menus.length) return void this.menus.pop()
        if (this.programming) return void (this.programming = false)
        return
      case '▲': case 'BST': case '▼': case 'SST': {
        const down = name === '▼' || name === 'SST'
        if (this.allItems() && !shifted) return this.scroll(down ? 1 : -1)
        this.finishEntry()
        return this.stepProgram(down)
      }
      case 'ENTER':
        if (this.programming && this.entry !== null) return this.finishEntry()
        return this.command('ENTER')
      case 'ALPHA': return this.openMenu('ALPHA')
      case 'OFF': return
      case 'R/S':
        this.finishEntry()
        if (this.programming) return this.record({ op: 'STOP' })
        if (this.inputName) {
          this.write(this.inputName, this.x)
          this.inputName = null
        }
        this.running = true
        return resume(this)
      case 'PRGM':
        this.finishEntry()
        this.programming = !this.programming
        return
      case 'ASSIGN':
        this.finishEntry()
        this.prompt = { command: 'ASSIGN', op: 'ASSIGN', kind: 'label', digits: '', ind: false, stack: false, name: '' }
        return
      case 'SHOW':
        this.finishEntry()
        return void (this.message = this.x.t === 'real' ? formatReal(this.x.v, { ...this.modes, format: 'ALL' }) : this.alpha)
    }
    this.select(name)
  }

  private alphaKey(key: Key42, name: string): void {
    if (key === 'exit') {
      if (this.menus[this.menus.length - 1]?.name.startsWith('ALPHA:')) return void this.menus.pop()
      return this.leaveAlpha()
    }
    const top = TOP_KEYS.indexOf(key)
    if (top >= 0) return this.menuKey(top)
    if (key === 'up' || key === 'down') return this.scroll(key === 'down' ? 1 : -1)
    if (key === 'enter') {
      if (name === 'ALPHA') return this.leaveAlpha()
      if (this.alphaAppend) return this.leaveAlpha()
      return void (this.alphaAppend = true)
    }
    if (key === 'back') {
      this.alpha = this.alphaAppend ? this.alpha.slice(0, -1) : ''
      return
    }
    const ch = ({ div: '÷', mul: '×', sub: '-', add: '+', dot: '.' } as Partial<Record<Key42, string>>)[key]
    if (/^d\d$/.test(key)) return this.typeAlpha(key.slice(1))
    if (ch) return this.typeAlpha(ch)
    if (key === 'rs') {
      this.leaveAlpha()
      return this.press('rs')
    }
    // Other functions, such as STO and RCL, act on the Alpha register.
    this.leaveAlpha()
    this.select(name === 'STO' ? 'ASTO' : name === 'RCL' ? 'ARCL' : name)
  }

  // ----- programs

  stepProgram(forward: boolean): void {
    const n = this.program.length
    if (this.programming || !forward) {
      this.pc = (this.pc + (forward ? 1 : -1) + n) % n
      return
    }
    this.running = true
    resume(this, 1)
  }
  private deleteLine(): void {
    if (this.atEnd() && this.pc === this.program.length - 1) return
    this.program.splice(this.pc, 1)
    this.pc = Math.max(0, this.pc - 1)
  }

  resume(): void {
    this.waiting = 0
    resume(this)
  }

  // ----- display

  /** The two lines of the screen. */
  display(): [string, string] {
    const menu = this.allItems()
    const labels = menu ? this.menuItems().map((m) => m?.label ?? '') : null
    const bar = labels ? labels.map((l) => l.slice(0, 5)).join('│') : ''
    const two = (line: string): [string, string] => (labels ? [line, bar] : ['', line])
    if (this.message !== null) return two(this.message)
    const p = this.prompt
    if (p) {
      const shown = p.name !== null ? `"${p.name}_"` : p.stack ? 'ST _' : `${p.digits}${'_'.repeat(Math.max(0, (p.kind === 'size' ? 4 : 2) - p.digits.length))}`
      return two(`${p.op} ${p.ind ? 'IND ' : ''}${shown}`)
    }
    if (this.alphaMode) return two(`${this.alpha.slice(-21)}${this.alphaAppend ? '_' : ''}`)
    if (this.editor) {
      return two(matrixText(this))
    }
    const x = this.entry !== null ? `${this.entry.replace('E', 'ᴇ')}_` : this.format(this.x)
    if (this.programming) {
      const line = (k: number) => (this.program[k] ? `${String(k + 1).padStart(2, '0')}${k === this.pc ? '▸' : ' '}${listing(this.program[k]!)}` : '')
      if (this.entry !== null) return two(x)
      return labels ? [line(this.pc), bar] : [line(this.pc), line(this.pc + 1)]
    }
    if (labels) return [`x: ${x}`, bar]
    return [`y: ${this.format(this.y)}`, `x: ${x}`]
  }

  annunciators(): string[] {
    const on: string[] = []
    const menu = this.allItems()
    if (menu && menu.length > 6) on.push('▲▼')
    if (this.shift) on.push('▮')
    if (this.programming) on.push('PRGM')
    if (this.running) on.push('((•))')
    if (this.modes.angle !== 'DEG') on.push(this.modes.angle)
    for (let n = 0; n <= 4; n++) if (this.flag(n)) on.push(String(n))
    return on
  }

  // ----- saving

  toJSON(): object {
    const { x, y, z, t, lastx, modes, registers, alpha, program, pc, custom, sigmaReg, sigmaSix, fit, paper } = this
    return { x, y, z, t, lastx, modes, registers, alpha, program, pc, custom, sigmaReg, sigmaSix, fit, paper, flags: [...this.flags], vars: [...this.vars] }
  }
  static restore(data: unknown): Calculator42 {
    const c = new Calculator42()
    if (!data || typeof data !== 'object') return c
    const saved = data as Record<string, unknown>
    if (!Array.isArray(saved['program']) || !Array.isArray(saved['registers'])) return c
    const { flags, vars, ...rest } = saved
    Object.assign(c, rest)
    c.flags = new Set(flags as number[])
    c.vars = new Map(vars as [string, Obj][])
    return c
  }
}

export { ONE, BOTH }
