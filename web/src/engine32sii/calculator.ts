// HP-32SII-style engine, written from the HP-32SII Owner's Manual: the 32S engine with two shift
// keys, fractions, an equation list and unit conversions.

import { Calculator32, check, fail, Fault, LETTERS, type Key32 } from '../engine32/calculator'
import { evaluate as evaluateEquation, variablesIn, type Token } from './equation'

export { LETTERS }
export type Key32SII = Exclude<Key32, 'shift' | 'down'> | 'lshift' | 'rshift'
type Side = 'f' | 'g'

/** Words for the shifted keys that act at once: [left shift, right shift]. */
const DIRECT: Partial<Record<Key32SII, [string?, string?]>> = {
  sqrt: ['x^2'], exp: ['10^x'], ln: ['LOG'], pow: ['XROOT'], recip: ['x!'], sum: ['Σ-'],
  rcl: ['RN'], rdn: [undefined, 'R↑'], sin: ['ASIN', 'π'], cos: ['ACOS', '%'], tan: ['ATAN', '%CHG'],
  enter: ['LASTx'],
  d4: ['>θ,r', '>y,x'], d5: ['>HR', '>HMS'], d6: ['>DEG', '>RAD'],
  d1: ['>kg', '>lb'], d2: ['>°C', '>°F'], d3: ['>cm', '>in'], sub: ['>l', '>gal'],
  rs: [undefined, 'PSE'], add: [undefined, 'RTN'],
}

const CONVERT: Record<string, (x: number) => number> = {
  '>kg': (x) => x * 0.45359237,
  '>lb': (x) => x / 0.45359237,
  '>°C': (x) => (x - 32) / 1.8,
  '>°F': (x) => x * 1.8 + 32,
  '>cm': (x) => x * 2.54,
  '>in': (x) => x / 2.54,
  '>l': (x) => x * 3.785411784,
  '>gal': (x) => x / 3.785411784,
}

/** Functions as they are typed into an equation. */
const IN_EQUATION: Record<string, Token> = {
  SQRT: 'SQRT(', 'e^x': 'EXP(', LN: 'LN(', '1/x': 'INV(', SIN: 'SIN(', COS: 'COS(', TAN: 'TAN(',
  'x^2': 'SQ(', '10^x': 'ALOG(', LOG: 'LOG(', 'x!': 'FACT(', ASIN: 'ASIN(', ACOS: 'ACOS(', ATAN: 'ATAN(', π: 'π',
  IP: 'IP(', FP: 'FP(', ABS: 'ABS(', RN: 'RND(',
  HYPSIN: 'SINH(', HYPCOS: 'COSH(', HYPTAN: 'TANH(', HYPASIN: 'ASINH(', HYPACOS: 'ACOSH(', HYPATAN: 'ATANH(',
}
const FROM_EQUATION = Object.fromEntries(Object.entries(IN_EQUATION).map(([word, t]) => [t.slice(0, -1), word]))

interface Equations { list: Token[][]; at: number; editing: boolean; draft: Token[]; variable: boolean }

const FRACTION = /^(-?)(\d*)\.(\d*)\.(\d+)$/

export class Calculator32SII extends Calculator32 {
  side: Side | null = null
  equations: Token[][] = []
  eq: Equations | null = null
  fractions = false
  denominator = 4095
  private prompt: { name: string; rest: string[]; done: () => void } | null = null
  private solvingEquation: Token[] | null = null

  constructor() {
    super()
    this.flags = Array<boolean>(12).fill(false)
  }

  get armedKey(): Key32SII | null {
    return this.side === 'f' ? 'lshift' : this.side === 'g' ? 'rshift' : null
  }

  pressKey(key: Key32SII): void {
    this.press(key as Key32)
  }

  protected override dispatch(raw: Key32): void {
    const key = raw as Key32SII
    if (key === 'lshift' || key === 'rshift') {
      const side = key === 'lshift' ? 'f' : 'g'
      this.side = this.side === side ? null : side
      return
    }
    const side = this.side
    this.side = null
    if (this.message !== null) {
      this.message = null
      if (key === 'c' || key === 'back') return
    }
    if (this.catalog) {
      const c = this.catalog
      if (side === 'f' && (key === 'd7' || key === 'd8')) c.at = (c.at + (key === 'd8' ? c.entries.length - 1 : 1)) % c.entries.length
      else this.catalog = null
      return
    }
    if (this.prompt && !this.pending && !this.menu) {
      if (key === 'c' && this.entry === null) {
        this.prompt = null
        this.solvingEquation = null
        return
      }
      if (key === 'rs' && side === null) return this.answer()
    }
    if (this.eq && !this.pending && !this.menu) return this.equationKey(key, side)
    if (this.pending || this.menu) {
      this.shift = side !== null
      return super.dispatch(raw)
    }
    if (side === null) return super.dispatch(raw)
    if (key === 'c') return
    this.shiftedKey(key, side)
  }

  private shiftedKey(key: Key32SII, side: Side): void {
    const word = DIRECT[key]?.[side === 'f' ? 0 : 1]
    if (word) return this.run(word)
    const items = (name: string, ...list: (string | [string, string])[]) => {
      this.menu = {
        name,
        items: list.map((i) => {
          const [label, word] = typeof i === 'string' ? [i, i] : i
          return { label, run: () => this.run(word) }
        }),
      }
    }
    const f = side === 'f'
    switch (key) {
      case 'sqrt': return items('PARTS', 'IP', 'FP', 'RN', 'ABS')
      case 'exp': return items('PROB', 'Cn,r', 'Pn,r', ['SD', 'SEED'], ['R', 'RANDOM'])
      case 'ln': return items('L.R.', ['x̂', 'XEST'], ['ŷ', 'YEST'], 'r', 'm', 'b')
      case 'pow': return items('x̄,ȳ', ['x̄', 'MEANx'], ['ȳ', 'MEANy'], ['x̄w', 'MEANw'])
      case 'recip': return items('s,σ', ['sx', 'SDx'], ['sy', 'SDy'], ['σx', 'PSDx'], ['σy', 'PSDy'])
      case 'sum': return items('SUMS', ['n', 'SUMn'], ['x', 'SUMx'], ['y', 'SUMy'], ['x²', 'SUMxx'], ['y²', 'SUMyy'], ['xy', 'SUMxy'])
      case 'sto':
        if (f) return this.ask('CMPLX')
        this.finishNumber()
        this.eq = { list: this.equations, at: Math.max(0, this.equations.length - 1), editing: false, draft: [], variable: false }
        return
      case 'rdn': return this.ask('HYP')
      case 'swap':
        if (!f) return this.ask('x<>')
        return void (this.menu = {
          name: 'MEM',
          items: [
            { label: 'VAR', run: () => this.list(Object.entries(this.vars).filter(([, v]) => v !== 0).map(([n, v]) => `${n}=${this.show(v)}`), 'ALL VARS=0') },
            { label: 'PGM', run: () => this.list(this.program.filter((l) => l.startsWith('LBL ')), 'NO LABELS') },
          ],
        })
      case 'chs': return f ? items('MODES', 'DG', 'RD', 'GR', ['.', 'RADIX.'], [',', 'RADIX,']) : undefined
      case 'e': return f ? void this.shifted('e') : undefined
      case 'back': return f ? void this.shifted('back') : undefined
      case 'xeq': return this.ask(f ? 'GTO' : 'FN=')
      case 'd7': return f ? this.step1(false) : this.ask('SOLVE')
      case 'd8': return f ? this.step1(true) : this.ask('∫')
      case 'd9': return this.ask(f ? 'ISG' : 'DSE')
      case 'div': return f
        ? items('x?y', 'x≠y?', 'x≤y?', 'x<y?', 'x>y?', 'x≥y?', 'x=y?')
        : items('x?0', 'x≠0?', 'x≤0?', 'x<0?', 'x>0?', 'x≥0?', 'x=0?')
      case 'mul':
        if (f) return items('BASE', 'DEC', 'HEX', 'OCT', 'BIN')
        return void (this.menu = { name: 'FLAGS', items: ['SF', 'CF', 'FS?'].map((op) => ({ label: op, run: () => this.ask(op) })) })
      case 'd0': return this.ask(f ? 'INPUT' : 'VIEW')
      case 'dot': return this.run(f ? 'FDISP' : '/c')
      case 'enter': case 'rs': case 'add':
        if (key === 'enter') return void this.shifted('dot')
        if (key === 'rs') return void this.shifted('rs')
        return this.ask('LBL')
    }
  }

  protected override argument(key: Key32, shift: boolean): void {
    const op = this.pending!.op
    if (op === 'SF' || op === 'CF' || op === 'FS?') {
      // Flags 10 and 11 are keyed as . 0 and . 1.
      const p = this.pending!
      if (key === 'dot') return void (p.dot = true)
      const digit = /^d(\d)$/.exec(key)?.[1]
      this.pending = null
      const n = (p.dot ? 10 : 0) + Number(digit)
      if (digit !== undefined && n < 12) this.run(`${op} ${n}`)
      return
    }
    super.argument(key, shift)
  }

  // Fractions.

  protected override type(c: string): void {
    if (c === '.' && this.base === 10 && this.entry !== null && !this.entry.includes('E') && /^-?\d*\.\d*$/.test(this.entry)) {
      this.entry += '.'
      return
    }
    super.type(c)
  }

  protected override entryValue(): number {
    const m = FRACTION.exec(this.entry ?? '')
    if (!m) return /\..*\./.test(this.entry ?? '') ? this.x : super.entryValue()
    const [, sign, a = '', b = '', den = '1'] = m
    const value = b === '' ? Number(a || '0') / Number(den) : Number(a || '0') + Number(b) / Number(den)
    return Number.isFinite(value) ? (sign ? -value : value) : 0
  }

  protected override finishNumber(): void {
    if (this.entry !== null && /\..*\./.test(this.entry)) {
      if (!FRACTION.test(this.entry)) {
        this.entry = null
        return fail('INVALID DATA')
      }
      const value = this.entryValue()
      this.entry = String(Number(value.toPrecision(12)))
      if (!this.programMode) this.x = Number(this.entry)
    }
    super.finishNumber()
  }

  /** The fraction nearest v under flags 8 and 9 and the /c setting. */
  fraction(v: number): { text: string; off: number } {
    const a = Math.abs(v)
    let whole = Math.floor(a)
    const part = a - whole
    const c = this.denominator
    let num = 0
    let den = 1
    if (this.flags[8] && this.flags[9]) {
      den = c
      num = Math.round(part * c)
    } else {
      let best = Infinity
      for (let d = 1; d <= c; d++) {
        if (this.flags[8] && c % d !== 0) continue
        const n = Math.round(part * d)
        const error = Math.abs(part - n / d)
        if (error < best - 1e-15) [best, num, den] = [error, n, d]
      }
    }
    if (num === den) [whole, num] = [whole + 1, 0]
    const shown = whole + num / den
    const off = Math.abs(a - shown) < 1e-11 * Math.max(1, a) ? 0 : Math.sign(a - shown)
    const sign = v < 0 ? '-' : ''
    return { text: num === 0 && !(this.flags[8] && this.flags[9]) ? `${sign}${whole}` : `${sign}${whole} ${num}/${den}`, off }
  }

  override show(v: number): string {
    return this.fractions && this.base === 10 && Math.abs(v) < 1e12 ? this.fraction(v).text : super.show(v)
  }

  override get annunciators(): string[] {
    const off = this.fractions && !this.eq && !this.programMode ? this.fraction(this.x).off : 0
    return [
      this.side === 'f' ? '◄SHIFT' : this.side === 'g' ? 'SHIFT►' : '',
      off > 0 ? '▲' : off < 0 ? '▼' : '',
      this.eq ? 'EQN' : '',
      ...super.annunciators,
    ].filter(Boolean)
  }

  // Operations.

  protected override execute(word: string): void {
    const space = word.indexOf(' ')
    const op = space < 0 ? word : word.slice(0, space)
    const arg = space < 0 ? '' : word.slice(space + 1)
    const { x, y } = this
    if (CONVERT[op]) return this.one(CONVERT[op](x))
    switch (op) {
      case 'XROOT': {
        if (x === 0) return fail('INVALID y^x')
        if (y < 0 && Math.abs(x % 2) === 1) return this.two(-Math.pow(-y, 1 / x))
        if (y < 0 || (y === 0 && x < 0)) return fail('INVALID y^x')
        return this.two(Math.pow(y, 1 / x))
      }
      case 'R↑': [this.x, this.y, this.z, this.t] = [this.t, this.x, this.y, this.z]; this.lift = true; return
      case 'x<>': {
        const name = this.variable(arg)
        this.x = this.vars[name] ?? 0
        this.vars[name] = x
        this.lift = true
        return
      }
      case 'PSDx': case 'PSDy': {
        const d = this.data(1)
        return this.put(Math.sqrt(Math.max(0, op === 'PSDx' ? d.dx : d.dy)) / d.n)
      }
      case 'FDISP': this.fractions = !this.fractions; this.flags[7] = this.fractions; return
      case '/c': {
        const n = Math.trunc(Math.abs(x))
        if (n === 1) return this.put(this.denominator)
        this.denominator = n === 0 || n > 4095 ? 4095 : n
        this.fractions = this.flags[7] = true
        this.lift = true
        return
      }
      case 'FIX': case 'SCI': case 'ENG': case 'ALL': this.fractions = this.flags[7] = false; break
      case 'SF': case 'CF': if (arg === '7') this.fractions = op === 'SF'; break
      case 'EQN': {
        const v = check(this.value(arg.split(' ')))
        return this.put(v)
      }
      case 'EQSOLVE': return this.solveEquation(this.variable(arg))
      case 'EQINT': return this.integrateEquation(this.variable(arg))
    }
    super.execute(word)
  }

  private value(tokens: Token[]): number {
    return evaluateEquation(tokens, {
      variable: (name) => this.vars[name] ?? 0,
      invalid: () => fail('INVALID EQN'),
      apply: (op, a, b) => {
        if (op === '+') return check(a + b)
        if (op === '-') return check(a - b)
        if (op === '×') return check(a * b)
        if (op === '÷') return b === 0 ? fail('DIVIDE BY 0') : check(a / b)
        if ((a === 0 && b <= 0) || (a < 0 && !Number.isInteger(b))) return fail('INVALID y^x')
        return check(Math.pow(a, b))
      },
      call: (name, value) => this.call(FROM_EQUATION[name]!, value),
    })
  }

  /** A one-number function, worked out without disturbing the stack. */
  private call(word: string, value: number): number {
    const { x, y, z, t, lastX, lift } = this
    this.x = value
    super.execute(word)
    const result = this.x
    Object.assign(this, { x, y, z, t, lastX, lift })
    return result
  }

  // SOLVE and integration of an equation.

  protected override evaluate(name: string, value: number): number {
    if (!this.solvingEquation) return super.evaluate(name, value)
    this.vars[name] = value
    return check(this.value(this.solvingEquation))
  }

  private equationWork(work: () => void): void {
    const fn = this.fn
    this.fn = fn || '='
    try {
      work()
    } finally {
      this.fn = fn
      this.solvingEquation = null
    }
  }

  private solveEquation(name: string): void {
    this.equationWork(() => super.execute(`SOLVE ${name}`))
  }

  private integrateEquation(name: string): void {
    this.equationWork(() => super.execute(`∫ ${name}`))
  }

  // The equation list.

  /** Asks for each variable in turn, then does the work. */
  private ask4(names: string[], done: () => void): void {
    const [name, ...rest] = names
    if (name === undefined) return done()
    this.put(this.vars[name] ?? 0)
    this.lift = false
    this.prompt = { name, rest, done }
  }

  private answer(): void {
    const p = this.prompt!
    this.finishNumber()
    this.vars[p.name] = this.x
    this.prompt = null
    this.ask4(p.rest, p.done)
  }

  private useEquation(how: 'enter' | 'xeq' | 'solve' | 'integrate', unknown?: string): void {
    const eq = this.eq!
    const tokens = this.equations[eq.at]
    if (!tokens) return
    this.eq = null
    this.lift = true
    const names = variablesIn(tokens)
    if (how === 'solve' || how === 'integrate') {
      this.solvingEquation = tokens
      const bounds = how === 'integrate' ? { x: this.x, y: this.y } : null
      return this.ask4(names.filter((n) => n !== unknown), () => {
        if (bounds) [this.x, this.y] = [bounds.x, bounds.y]
        this.solvingEquation = tokens
        this.execute(`${how === 'solve' ? 'EQSOLVE' : 'EQINT'} ${unknown}`)
      })
    }
    // ENTER on "V=…" works out the right side and stores it in V.
    const assignment = how === 'enter' && tokens[1] === '=' && /^[A-Z]$/.test(tokens[0]!)
    const work = assignment ? tokens.slice(2) : tokens
    this.ask4(variablesIn(work), () => {
      const v = check(this.value(work))
      this.put(v)
      if (assignment) this.vars[tokens[0]!] = v
    })
  }

  private insert(token: Token): void {
    const eq = this.eq!
    if (!eq.editing) Object.assign(eq, { editing: true, draft: [] })
    eq.draft.push(token)
  }

  private keep(): void {
    const eq = this.eq!
    eq.editing = false
    eq.variable = false
    if (!eq.draft.length) return
    if (this.programMode) {
      this.record(`EQN ${eq.draft.join(' ')}`)
      this.eq = null
      return
    }
    eq.at = this.equations.length ? eq.at + 1 : 0
    this.equations.splice(eq.at, 0, eq.draft)
    eq.draft = []
  }

  private equationKey(key: Key32SII, side: Side | null): void {
    const eq = this.eq!
    const letter = LETTERS[key as Key32]
    if (eq.variable) {
      eq.variable = false
      if (letter && /^[A-Z]$|^i$/.test(letter)) this.insert(letter)
      return
    }
    if (side === null) {
      const digit = /^d(\d)$/.exec(key)?.[1]
      if (digit !== undefined || key === 'dot' || key === 'e') {
        const last = eq.editing ? eq.draft[eq.draft.length - 1] : undefined
        const c = digit ?? (key === 'dot' ? '.' : 'E')
        if (last !== undefined && /^[\d.]+(E\d*)?$/.test(last)) eq.draft[eq.draft.length - 1] = last + c
        else if (c !== 'E') this.insert(c)
        return
      }
      const ops: Partial<Record<Key32SII, Token>> = { add: '+', sub: '-', mul: '×', div: '÷', pow: '^', chs: '-' }
      const op = ops[key]
      if (op) return this.insert(op)
      const word = ({ sqrt: 'SQRT', exp: 'e^x', ln: 'LN', recip: '1/x', sin: 'SIN', cos: 'COS', tan: 'TAN' } as Partial<Record<Key32SII, string>>)[key]
      if (word) return this.insert(IN_EQUATION[word]!)
      switch (key) {
        case 'rcl': return void (eq.variable = true)
        case 'back':
          if (!eq.editing) Object.assign(eq, { editing: true, draft: [...(this.equations[eq.at] ?? [])] })
          eq.draft.pop()
          if (!eq.draft.length) eq.editing = false
          return
        case 'enter': return eq.editing ? this.keep() : this.useEquation('enter')
        case 'xeq': return eq.editing ? undefined : this.useEquation('xeq')
        case 'c':
          if (eq.editing) this.keep()
          else this.eq = null
          return
      }
      return
    }
    if (side === 'g' && key === 'sto') {
      if (eq.editing) this.keep()
      this.eq = null
      return
    }
    const word = DIRECT[key]?.[side === 'f' ? 0 : 1]
    if (word && IN_EQUATION[word]) return this.insert(IN_EQUATION[word]!)
    if (side === 'g' && key === 'chs') return this.insert('(')
    if (side === 'g' && key === 'e') return this.insert(')')
    if (side === 'g' && key === 'back') return this.insert('=')
    if (eq.editing) return
    const n = this.equations.length
    if (side === 'f' && (key === 'd7' || key === 'd8') && n) {
      eq.at = (eq.at + (key === 'd8' ? n - 1 : 1)) % n
      return
    }
    if (side === 'f' && key === 'back') {
      this.equations.splice(eq.at, 1)
      eq.at = Math.max(0, eq.at - 1)
      return
    }
    if (side === 'g' && (key === 'd7' || key === 'd8') && n) {
      const how = key === 'd7' ? 'solve' : 'integrate'
      this.menu = null
      this.pending = { op: how === 'solve' ? 'EQ?' : 'EQ∫' }
    }
  }

  protected override run(word: string): void {
    const m = /^EQ([?∫]) (.+)$/.exec(word)
    if (m && this.eq) return this.useEquation(m[1] === '?' ? 'solve' : 'integrate', m[2])
    super.run(word)
  }

  override get text(): string {
    if (this.message !== null) return this.message
    const eq = this.eq
    if (eq && !this.pending && !this.menu) {
      if (eq.editing) return `${eq.draft.join('')}${eq.variable ? '?' : '■'}`
      if (eq.variable) return '?'
      return this.equations[eq.at]?.join('') ?? 'EQN LIST TOP'
    }
    if (this.prompt && !this.pending) {
      return `${this.prompt.name}?${this.entry !== null ? `${this.entry}_` : this.show(this.x)}`
    }
    return super.text
  }

  override toJSON() {
    return { ...super.toJSON(), equations: this.equations, fractions: this.fractions, denominator: this.denominator }
  }

  static restore(raw: unknown): Calculator32SII {
    const c = new Calculator32SII()
    const base = Calculator32.fromJSON(raw)
    const { x, y, z, t, lastX, vars, sums, angle, format, comma, base: radix, program, pc, fn, seed } = base
    Object.assign(c, { x, y, z, t, lastX, vars, sums, angle, format, comma, base: radix, program, pc, fn, seed, lift: true })
    const s = (raw ?? {}) as Record<string, unknown>
    if (Array.isArray(s.flags) && s.flags.length === 12) c.flags = s.flags.map(Boolean)
    if (Array.isArray(s.equations) && s.equations.every((e) => Array.isArray(e) && e.every((t) => typeof t === 'string'))) c.equations = s.equations as Token[][]
    c.fractions = s.fractions === true
    if (typeof s.denominator === 'number' && s.denominator >= 2 && s.denominator <= 4095) c.denominator = Math.trunc(s.denominator)
    return c
  }
}

export { Fault }
