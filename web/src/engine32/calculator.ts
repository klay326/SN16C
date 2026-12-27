// HP-32S-style engine, written from the HP-32S Owner's Manual. Every operation is a short word such
// as "SIN", "STO+ A" or "FIX 4": keys and menus produce words, and a program is a list of them.

import { formatValue, type Format, type Style } from './format'

export const KEYS = [
  'sqrt', 'exp', 'ln', 'pow', 'recip', 'sum', 'sto', 'rcl', 'rdn', 'sin', 'cos', 'tan', 'enter', 'swap', 'chs', 'e', 'back',
  'xeq', 'd7', 'd8', 'd9', 'div', 'down', 'd4', 'd5', 'd6', 'mul', 'shift', 'd1', 'd2', 'd3', 'sub', 'c', 'd0', 'dot', 'rs', 'add',
] as const
export type Key32 = (typeof KEYS)[number]

/** The letter printed beside a key, for variables and labels. */
export const LETTERS: Partial<Record<Key32, string>> = {
  sqrt: 'A', exp: 'B', ln: 'C', pow: 'D', recip: 'E', sum: 'F', sto: 'G', rcl: 'H', rdn: 'I', sin: 'J', cos: 'K', tan: 'L',
  enter: 'M', swap: 'N', chs: 'O', e: 'P', d7: 'Q', d8: 'R', d9: 'S', d4: 'T', d5: 'U', d6: 'V', d1: 'W', d2: 'X', d3: 'Y', d0: 'Z',
  dot: 'i', rs: '(i)',
}

export const LARGEST = 9.99999999999e307
export const LINES = 400
const TOP_KEYS: Key32[] = ['sqrt', 'exp', 'ln', 'pow', 'recip', 'sum']

export type Angle = 'DG' | 'RD' | 'GR'
export interface MenuItem { label: string; run: () => void }
export interface Pending { op: string; arith?: string; dot?: boolean; line?: string }
type Base = 10 | 16 | 8 | 2

export class Fault extends Error {}
export const fail = (message: string): never => {
  throw new Fault(message)
}

export function check(v: number): number {
  if (Number.isNaN(v)) return fail('INVALID DATA')
  if (Math.abs(v) > LARGEST) return Math.sign(v) * LARGEST
  return Math.abs(v) < 1e-307 ? 0 : Number(v.toPrecision(12))
}

function gamma(x: number): number {
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x))
  const c = [0.9999999999998099, 676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7]
  const n = x - 1
  let a = c[0]!
  for (let i = 1; i < 9; i++) a += c[i]! / (n + i)
  const t = n + 7.5
  return Math.sqrt(2 * Math.PI) * Math.pow(t, n + 0.5) * Math.exp(-t) * a
}

function factorial(x: number): number {
  if (Number.isInteger(x)) {
    if (x < 0) return fail('INVALID x!')
    let v = 1
    for (let i = 2; i <= x && v <= LARGEST; i++) v *= i
    return v
  }
  return gamma(x + 1)
}

type C = [re: number, im: number]
const cmul = ([a, b]: C, [c, d]: C): C => [a * c - b * d, a * d + b * c]
const cdiv = ([a, b]: C, [c, d]: C): C => {
  const q = c * c + d * d
  return q === 0 ? fail('DIVIDE BY 0') : [(a * c + b * d) / q, (b * c - a * d) / q]
}
const cexp = ([a, b]: C): C => [Math.exp(a) * Math.cos(b), Math.exp(a) * Math.sin(b)]
const cln = ([a, b]: C): C => (a === 0 && b === 0 ? fail('LOG(0)') : [Math.log(Math.hypot(a, b)), Math.atan2(b, a)])
const csin = ([a, b]: C): C => [Math.sin(a) * Math.cosh(b), Math.cos(a) * Math.sinh(b)]
const ccos = ([a, b]: C): C => [Math.cos(a) * Math.cosh(b), -Math.sin(a) * Math.sinh(b)]

export const zeroSums = () => ({ n: 0, x: 0, y: 0, xx: 0, yy: 0, xy: 0 })

export class Calculator32 {
  x = 0
  y = 0
  z = 0
  t = 0
  lastX = 0
  vars: Record<string, number> = {}
  sums = zeroSums()
  angle: Angle = 'DG'
  format: Format = { style: 'FIX', digits: 4 }
  comma = false
  base: Base = 10
  flags = Array<boolean>(7).fill(false)
  program: string[] = []
  pc = 0
  programMode = false
  running = false
  fn = ''
  seed = 1

  shift = false
  /** The number being keyed in, as typed. */
  entry: string | null = null
  /** A message or labelled value in place of X, until the next key. */
  message: string | null = null
  menu: { name: string; items: MenuItem[] } | null = null
  protected catalog: { entries: string[]; at: number } | null = null
  protected pending: Pending | null = null
  protected lift = false
  protected returns: number[] = []
  protected pause = 0
  protected input: string | null = null
  protected solving = false
  /** Whether a running program, rather than the keyboard, asked to solve or integrate. */
  protected wasRunning = false

  get armed(): Key32 | null {
    return this.shift ? 'shift' : null
  }

  // Keys.

  press(key: Key32): void {
    if (this.running) {
      if (key === 'rs' || key === 'c') {
        this.running = false
        this.pause = 0
      }
      return
    }
    try {
      this.dispatch(key)
    } catch (error) {
      if (!(error instanceof Fault)) throw error
      this.report(error.message)
    }
  }

  protected report(message: string): void {
    this.message = message
    this.running = false
    this.pending = null
    this.menu = null
    this.entry = null
    this.shift = false
  }

  protected dispatch(key: Key32): void {
    if (key === 'shift') {
      this.shift = !this.shift
      return
    }
    const shift = this.shift
    this.shift = false
    if (this.message !== null) {
      this.message = null
      if (key === 'c' || key === 'back') return
    }
    if (this.catalog) {
      const c = this.catalog
      if (key === 'down') c.at = (c.at + (shift ? c.entries.length - 1 : 1)) % c.entries.length
      else this.catalog = null
      return
    }
    if (key === 'c') return shift ? undefined : this.clearKey()
    if (this.pending) return this.argument(key, shift)
    if (this.menu) {
      const at = TOP_KEYS.indexOf(key)
      if (!shift && at >= 0) {
        const item = this.menu.items[at]
        if (item) {
          this.menu = null
          item.run()
        }
        return
      }
      this.menu = null
      if (key === 'back') return
    }
    if (shift) return this.shifted(key)
    this.plain(key)
  }

  protected clearKey(): void {
    if (this.pending) this.pending = null
    else if (this.menu) this.menu = null
    else if (this.programMode) {
      this.finishNumber()
      this.programMode = false
    } else if (this.input !== null || this.entry !== null) {
      this.entry = null
      this.x = 0
      this.lift = false
    } else this.run('CLx')
  }

  protected plain(key: Key32): void {
    const digit = /^d(\d)$/.exec(key)?.[1]
    if (this.base === 16 && TOP_KEYS.includes(key)) return this.type(LETTERS[key]!)
    if (digit !== undefined) return this.type(digit)
    switch (key) {
      case 'dot': return this.type('.')
      case 'e': return this.type('E')
      case 'back': return this.backspace()
      case 'chs':
        if (this.entry !== null) {
          const [m = '', e] = this.entry.split('E')
          const flip = (s: string) => (s.startsWith('-') ? s.slice(1) : `-${s}`)
          this.entry = e === undefined ? flip(m) : `${m}E${flip(e)}`
          if (!this.programMode) this.x = this.entryValue()
          return
        }
        return this.run('+/-')
      case 'sqrt': return this.run('SQRT')
      case 'exp': return this.run('e^x')
      case 'ln': return this.run('LN')
      case 'pow': return this.run('y^x')
      case 'recip': return this.run('1/x')
      case 'sum': return this.run('Σ+')
      case 'sto': case 'rcl': return this.ask(key.toUpperCase())
      case 'rdn': return this.run('R↓')
      case 'sin': case 'cos': case 'tan': return this.run(key.toUpperCase())
      case 'enter': return this.run('ENTER')
      case 'swap': return this.run('x<>y')
      case 'xeq': return this.ask('XEQ')
      case 'div': return this.run('÷')
      case 'mul': return this.run('×')
      case 'sub': return this.run('-')
      case 'add': return this.run('+')
      case 'down': return this.step1(false)
      case 'rs': return this.runStop()
    }
  }

  protected shifted(key: Key32): void {
    const simple: Partial<Record<Key32, string>> = {
      sqrt: 'x^2', exp: '10^x', ln: 'LOG', pow: '%', recip: '%CHG', sum: 'Σ-', rcl: 'π', sin: 'ASIN', cos: 'ACOS', tan: 'ATAN', enter: 'LASTx',
    }
    const word = simple[key]
    if (word) return this.run(word)
    const items = (name: string, ...list: (string | [string, () => void])[]) => {
      this.menu = { name, items: list.map((i) => (typeof i === 'string' ? { label: i, run: () => this.run(i) } : { label: i[0], run: i[1] })) }
    }
    const named = (label: string, word: string): [string, () => void] => [label, () => this.run(word)]
    const asks = (label: string, op = label): [string, () => void] => [label, () => this.ask(op)]
    switch (key) {
      case 'sto': return this.ask('CMPLX')
      case 'rdn': return this.ask('HYP')
      case 'swap': return items('PARTS', 'IP', 'FP', 'RN', 'ABS')
      case 'chs': return items('MODES', 'DG', 'RD', 'GR', 'RADIX.', 'RADIX,')
      case 'e': return items('DISP', asks('FX', 'FIX'), asks('SC', 'SCI'), asks('EN', 'ENG'), 'ALL')
      case 'back': return items('CLEAR', named('x', 'CLx'), named('VARS', 'CLVARS'), ['ALL', () => this.clearAll()], this.programMode ? ['PGM', () => this.clearProgram()] : named('Σ', 'CLΣ'))
      case 'xeq': return this.ask('GTO')
      case 'd7': return items('P-R', named('y,x>θ,r', '>θ,r'), named('θ,r>y,x', '>y,x'))
      case 'd8': return items('H-HMS', named('>HR', '>HR'), named('>HMS', '>HMS'))
      case 'd9': return items('D-RAD', named('>DEG', '>DEG'), named('>RAD', '>RAD'))
      case 'div': return items('BASE', 'DEC', 'HEX', 'OCT', 'BIN')
      case 'down': return this.step1(true)
      case 'd4': return items('LBL/RTN', asks('LBL'), 'RTN', 'PSE')
      case 'd5': return items('LOOP', asks('DSE'), asks('ISG'))
      case 'd6': return items('FLAGS', asks('SF'), asks('CF'), asks('FS?'))
      case 'mul': return items('TESTS', ['x?y', () => items('x?y', 'x≠y?', 'x≤y?', 'x<y?', 'x>y?', 'x≥y?', 'x=y?')], ['x?0', () => items('x?0', 'x≠0?', 'x≤0?', 'x<0?', 'x>0?', 'x≥0?', 'x=0?')])
      case 'd1': return items('SOLVE/∫', asks('FN='), asks('SOLVE'), asks('∫FN d', '∫'))
      case 'd2': return items('STAT',
        ['x̄,ȳ', () => items('x̄', named('x̄', 'MEANx'), named('ȳ', 'MEANy'), named('x̄w', 'MEANw'))],
        ['s', () => items('s', named('sx', 'SDx'), named('sy', 'SDy'))],
        ['L.R.', () => items('L.R.', named('x̂', 'XEST'), named('ŷ', 'YEST'), 'r', 'm', 'b')],
        ['Σ', () => items('Σ', named('n', 'SUMn'), named('x', 'SUMx'), named('y', 'SUMy'), named('x²', 'SUMxx'), named('y²', 'SUMyy'), named('xy', 'SUMxy'))])
      case 'd3': return items('PROB', 'Cn,r', 'Pn,r', 'x!', ['R', () => items('R', 'RANDOM', 'SEED')])
      case 'sub': return items('MEM', ['VAR', () => this.list(Object.entries(this.vars).filter(([, v]) => v !== 0).map(([n, v]) => `${n}=${this.show(v)}`), 'ALL VARS=0')], ['PGM', () => this.list(this.program.filter((l) => l.startsWith('LBL ')), 'NO LABELS')])
      case 'd0': return this.ask('INPUT')
      case 'dot': {
        const [digits = '0', exponent = '0'] = Math.abs(this.entry === null ? this.x : this.entryValue()).toExponential(11).split('e')
        this.message = `${digits.replace('.', '')}  E${Number(exponent)}`
        return
      }
      case 'rs':
        this.finishNumber()
        this.programMode = !this.programMode
        return
      case 'add': return this.ask('VIEW')
    }
  }

  protected list(entries: string[], none: string): void {
    if (entries.length) this.catalog = { entries, at: 0 }
    else this.message = none
  }

  protected ask(op: string): void {
    this.pending = { op }
  }

  /** Takes the letter, digit or operator that a waiting operation needs. */
  protected argument(key: Key32, shift: boolean): void {
    const p = this.pending!
    const digit = /^d(\d)$/.exec(key)?.[1]
    const done = (word: string) => {
      this.pending = null
      this.run(word)
    }
    const cancel = () => void (this.pending = null)
    if (key === 'back') return cancel()
    if (p.op === 'CMPLX' || p.op === 'HYP') {
      const plain: Partial<Record<Key32, string>> = { add: '+', sub: '-', mul: '×', div: '÷', recip: '1/x', ln: 'LN', exp: 'e^x', sin: 'SIN', cos: 'COS', tan: 'TAN', pow: 'y^x', chs: '+/-' }
      const inverse: Partial<Record<Key32, string>> = { sin: 'ASIN', cos: 'ACOS', tan: 'ATAN' }
      const name = shift ? inverse[key] : plain[key]
      if (!name || (p.op === 'HYP' && !/^A?(SIN|COS|TAN)$/.test(name))) return cancel()
      return done(`${p.op}${name}`)
    }
    if (p.op === 'FIX' || p.op === 'SCI' || p.op === 'ENG') {
      if (key === 'dot') return void (p.dot = true)
      if (digit === undefined || (p.dot && Number(digit) > 1)) return cancel()
      return done(`${p.op} ${(p.dot ? 10 : 0) + Number(digit)}`)
    }
    if (p.op === 'SF' || p.op === 'CF' || p.op === 'FS?') return digit !== undefined && Number(digit) < 7 ? done(`${p.op} ${digit}`) : cancel()
    if ((p.op === 'STO' || p.op === 'RCL') && !p.arith) {
      const arith = ({ add: '+', sub: '-', mul: '×', div: '÷' } as Partial<Record<Key32, string>>)[key]
      if (arith) return void (p.arith = arith)
    }
    if (p.op === 'GTO') {
      // GTO . . goes to the top; GTO . A nn to a line of label A's routine.
      if (key === 'dot' && !p.dot) return void (p.dot = true)
      if (p.dot) {
        if (key === 'dot') {
          this.pending = null
          this.pc = 0
          return
        }
        if (p.line === undefined) return /^[A-Z]$/.test(LETTERS[key] ?? '') ? void (p.line = LETTERS[key]!) : cancel()
        if (digit === undefined) return cancel()
        p.line += digit
        if (p.line.length < 3) return
        this.pending = null
        this.pc = Math.min(this.program.length, this.find(p.line[0]!) + Number(p.line.slice(1)))
        return
      }
    }
    const letter = LETTERS[key]
    const labels = ['LBL', 'XEQ', 'GTO', 'FN='].includes(p.op)
    if (!letter || (labels && !/^([A-Z]|\(i\))$/.test(letter))) return cancel()
    done(`${p.op}${p.arith ?? ''} ${letter}`)
  }

  // Number entry.

  protected type(c: string): void {
    if (this.base !== 10) {
      if (!'0123456789ABCDEF'.slice(0, this.base).includes(c)) return
      if (this.entry === null) this.open()
      const next = this.entry! + c
      if (parseInt(next, this.base) < 2 ** 36) this.entry = next
    } else {
      if (this.entry === null) this.open()
      const [mantissa = '', exponent] = this.entry!.split('E')
      if (c === '.') {
        if (exponent !== undefined || mantissa.includes('.')) return
        this.entry += mantissa.replace('-', '') === '' ? '0.' : '.'
      } else if (c === 'E') {
        if (exponent !== undefined) return
        this.entry = `${mantissa || '1'}E`
      } else if (exponent !== undefined) {
        this.entry = `${mantissa}E${(exponent + c).replace(/^(-?)\d*?(\d{1,3})$/, '$1$2')}`
      } else if (mantissa.replace(/\D/g, '').length < 12) this.entry += c
    }
    if (!this.programMode) this.x = this.entryValue()
  }

  protected open(): void {
    this.entry = ''
    if (this.programMode) return
    if (this.lift) this.raise()
    this.lift = true
  }

  protected entryValue(): number {
    const text = this.entry ?? ''
    if (this.base !== 10) {
      const v = parseInt(text || '0', this.base)
      return v >= 2 ** 35 ? v - 2 ** 36 : v
    }
    const v = Number(text.replace(/E-?$/, '') || '0')
    return Number.isFinite(v) ? v : LARGEST
  }

  protected backspace(): void {
    if (this.entry !== null) {
      this.entry = this.entry.slice(0, -1)
      if (this.entry === '' || this.entry === '-') {
        this.entry = null
        if (!this.programMode) {
          this.x = 0
          this.lift = false
        }
      } else if (!this.programMode) this.x = this.entryValue()
      return
    }
    if (!this.programMode) return this.run('CLx')
    if (this.pc > 0) this.program.splice(--this.pc, 1)
  }

  /** Ends number entry; in program mode the number becomes a line. */
  protected finishNumber(): void {
    if (this.entry === null) return
    const text = this.entry
    this.entry = null
    if (this.programMode) this.record(this.base === 10 ? text.replace(/E-?$/, '') : String(parseInt(text, this.base)))
  }

  protected record(word: string): void {
    if (this.program.length >= LINES) return fail('MEMORY FULL')
    if (word.startsWith('LBL ') && this.program.includes(word)) return fail('DUPLICAT. LBL')
    this.program.splice(this.pc++, 0, word)
  }

  // Running.

  /** Carries out a word from the keyboard: recorded in program mode, done otherwise. */
  protected run(word: string): void {
    this.finishNumber()
    const editing = ['CLVARS', 'CLΣ'].includes(word) ? false : this.programMode
    if (editing && !/^(GTO\.|FIX\.)/.test(word)) return this.record(word)
    if (/^(XEQ|GTO) /.test(word)) {
      const [op, name] = word.split(' ') as [string, string]
      const at = this.find(name)
      this.pc = at
      if (op === 'XEQ') {
        this.returns = []
        this.running = true
      }
      return
    }
    if (word.startsWith('LBL ') || word === 'RTN' || word === 'PSE') {
      if (word === 'RTN') this.pc = 0
      return
    }
    this.execute(word)
  }

  protected runStop(): void {
    this.finishNumber()
    if (this.programMode) return this.record('STOP')
    if (this.input !== null) {
      this.vars[this.input] = this.x
      this.input = null
    }
    if (!this.program.length) return
    if (this.pc >= this.program.length) this.pc = 0
    this.running = true
  }

  /** ▼ and ▲: move through the program, or run it one line at a time. */
  protected step1(back: boolean): void {
    this.finishNumber()
    const n = this.program.length
    if (back) this.pc = this.pc === 0 ? n : this.pc - 1
    else if (this.programMode) this.pc = this.pc >= n ? 0 : this.pc + 1
    else if (n) {
      if (this.pc >= n) this.pc = 0
      this.running = true
      this.advance()
      this.running = false
    }
  }

  /** Called while running: does the next program line. */
  step(): boolean {
    if (!this.running) return false
    if (this.pause > 0) {
      this.pause--
      return true
    }
    try {
      for (let i = 0; i < 4 && this.running && this.pause === 0; i++) this.advance()
    } catch (error) {
      if (!(error instanceof Fault)) throw error
      this.report(error.message)
    }
    return true
  }

  protected advance(): void {
    const word = this.program[this.pc]
    if (word === undefined) {
      this.running = false
      this.pc = 0
      return
    }
    this.pc++
    if (/^-?[\d.]+(E-?\d*)?$/.test(word)) {
      if (this.lift) this.raise()
      this.x = check(Number(word))
      this.lift = true
      return
    }
    const [op, name = ''] = word.split(' ')
    switch (op) {
      case 'LBL': return
      case 'STOP': this.running = false; return
      case 'PSE': this.pause = 25; return
      case 'RTN': {
        const to = this.returns.pop()
        this.pc = to ?? 0
        if (to === undefined) this.running = false
        return
      }
      case 'GTO': this.pc = this.find(name); return
      case 'XEQ':
        if (this.returns.length >= 7) return fail('XEQ OVERFLOW')
        this.returns.push(this.pc)
        this.pc = this.find(name)
        return
    }
    this.execute(word)
  }

  protected find(name: string): number {
    const label = name === '(i)' ? this.indirect() : name
    const at = this.program.indexOf(`LBL ${label}`)
    return at >= 0 ? at : fail('NONEXISTENT')
  }

  protected indirect(): string {
    const i = Math.trunc(Math.abs(this.vars.i ?? 0))
    return i >= 1 && i <= 26 ? String.fromCharCode(64 + i) : i === 27 ? 'i' : fail('INVALID (i)')
  }

  protected skip(passed: boolean): void {
    if (!this.running) this.message = passed ? 'YES' : 'NO'
    else if (!passed) this.pc++
  }

  // Operations.

  protected raise(): void {
    this.t = this.z
    this.z = this.y
    this.y = this.x
  }

  protected put(v: number): void {
    const checked = check(v)
    if (this.lift) this.raise()
    this.x = checked
    this.lift = true
  }

  protected one(v: number): void {
    const checked = check(v)
    this.lastX = this.x
    this.x = checked
    this.lift = true
  }

  protected two(v: number): void {
    const checked = check(v)
    this.lastX = this.x
    this.x = checked
    this.y = this.z
    this.z = this.t
    this.lift = true
  }

  protected pair(x: number, y: number): void {
    const [a, b] = [check(x), check(y)]
    this.lastX = this.x
    this.x = a
    this.y = b
    this.lift = true
  }

  protected radians(a: number): number {
    return this.angle === 'DG' ? (a * Math.PI) / 180 : this.angle === 'GR' ? (a * Math.PI) / 200 : a
  }

  protected angleOf(r: number): number {
    return this.angle === 'DG' ? (r * 180) / Math.PI : this.angle === 'GR' ? (r * 200) / Math.PI : r
  }

  protected trig(name: string, a: number): number {
    const quarter = this.angle === 'DG' ? 90 : this.angle === 'GR' ? 100 : null
    if (quarter !== null && a % quarter === 0) {
      const q = (((a / quarter) % 4) + 4) % 4
      if (name === 'SIN') return [0, 1, 0, -1][q]!
      if (name === 'COS') return [1, 0, -1, 0][q]!
      return q % 2 ? fail('INVALID DATA') : 0
    }
    const r = this.radians(a)
    return name === 'SIN' ? Math.sin(r) : name === 'COS' ? Math.cos(r) : Math.tan(r)
  }

  protected data(min: number) {
    const s = this.sums
    if (s.n < min) return fail('STAT ERROR')
    const { n } = s
    return { ...s, dx: n * s.xx - s.x * s.x, dy: n * s.yy - s.y * s.y, dxy: n * s.xy - s.x * s.y }
  }

  protected line(): { m: number; b: number } {
    const d = this.data(2)
    if (d.dx <= 0) return fail('STAT ERROR')
    const m = d.dxy / d.dx
    return { m, b: (d.y - m * d.x) / d.n }
  }

  protected accumulate(sign: 1 | -1): void {
    const { x, y, sums: s } = this
    s.n += sign
    s.x = check(s.x + sign * x)
    s.y = check(s.y + sign * y)
    s.xx = check(s.xx + sign * x * x)
    s.yy = check(s.yy + sign * y * y)
    s.xy = check(s.xy + sign * x * y)
    this.lastX = x
    this.x = s.n
    this.lift = false
  }

  protected variable(name: string): string {
    return name === '(i)' ? this.indirect() : name
  }

  protected execute(word: string): void {
    const space = word.indexOf(' ')
    const op = space < 0 ? word : word.slice(0, space)
    const arg = space < 0 ? '' : word.slice(space + 1)
    const { x, y } = this

    const store = /^STO([+\-×÷]?)$/.exec(op)
    const recall = /^RCL([+\-×÷]?)$/.exec(op)
    const apply = (sign: string, a: number, b: number) =>
      sign === '+' ? a + b : sign === '-' ? a - b : sign === '×' ? a * b : b === 0 ? fail('DIVIDE BY 0') : a / b
    if (store) {
      const name = this.variable(arg)
      this.vars[name] = store[1] ? check(apply(store[1], this.vars[name] ?? 0, x)) : x
      this.lift = true
      return
    }
    if (recall) {
      const v = this.vars[this.variable(arg)] ?? 0
      return recall[1] ? this.one(apply(recall[1], x, v)) : this.put(v)
    }
    if (op.startsWith('CMPLX')) return this.complex(op.slice(5))
    if (op.startsWith('HYP')) {
      const f: Record<string, (v: number) => number> = { SIN: Math.sinh, COS: Math.cosh, TAN: Math.tanh, ASIN: Math.asinh, ACOS: Math.acosh, ATAN: Math.atanh }
      const v = f[op.slice(3)]!(x)
      return Number.isFinite(v) ? this.one(v) : fail('INVALID DATA')
    }
    const test = /^x([≠≤<>≥=])([y0])\?$/.exec(op)
    if (test) {
      const b = test[2] === 'y' ? y : 0
      const passed = { '≠': x !== b, '≤': x <= b, '<': x < b, '>': x > b, '≥': x >= b, '=': x === b }[test[1] as '≠']
      this.lift = true
      return this.skip(passed)
    }

    switch (op) {
      case '+': return this.two(y + x)
      case '-': return this.two(y - x)
      case '×': return this.two(y * x)
      case '÷': return x === 0 ? fail('DIVIDE BY 0') : this.two(y / x)
      case 'y^x':
        if ((y === 0 && x <= 0) || (y < 0 && !Number.isInteger(x))) return fail('INVALID y^x')
        return this.two(Math.pow(y, x))
      case '1/x': return x === 0 ? fail('DIVIDE BY 0') : this.one(1 / x)
      case '+/-': this.x = -x; return
      case 'SQRT': return x < 0 ? fail('SQRT(NEG)') : this.one(Math.sqrt(x))
      case 'x^2': return this.one(x * x)
      case 'e^x': return this.one(Math.exp(x))
      case '10^x': return this.one(Math.pow(10, x))
      case 'LN': case 'LOG': return x <= 0 ? fail(x === 0 ? 'LOG(0)' : 'LOG(NEG)') : this.one(op === 'LN' ? Math.log(x) : Math.log10(x))
      case '%': { const v = check((y * x) / 100); this.lastX = x; this.x = v; this.lift = true; return }
      case '%CHG': {
        if (y === 0) return fail('DIVIDE BY 0')
        const v = check(((x - y) * 100) / y)
        this.lastX = x
        this.x = v
        this.lift = true
        return
      }
      case 'π': return this.put(Math.PI)
      case 'LASTx': return this.put(this.lastX)
      case 'ENTER': this.raise(); this.lift = false; return
      case 'CLx': this.x = 0; this.lift = false; return
      case 'R↓': [this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, x]; this.lift = true; return
      case 'x<>y': [this.x, this.y] = [y, x]; this.lift = true; return
      case 'SIN': case 'COS': case 'TAN': return this.one(this.trig(op, x))
      case 'ASIN': case 'ACOS': return Math.abs(x) > 1 ? fail('INVALID DATA') : this.one(this.angleOf(op === 'ASIN' ? Math.asin(x) : Math.acos(x)))
      case 'ATAN': return this.one(this.angleOf(Math.atan(x)))
      case 'IP': return this.one(Math.trunc(x))
      case 'FP': return this.one(x - Math.trunc(x))
      case 'ABS': return this.one(Math.abs(x))
      case 'RN': {
        const { style, digits } = this.format
        return this.one(style === 'FIX' ? Number(x.toFixed(digits)) : style === 'ALL' ? x : Number(x.toPrecision(Math.min(12, digits + 1))))
      }
      case 'x!': return this.one(factorial(x))
      case 'Cn,r': case 'Pn,r': {
        if (!(Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x <= y && y < 1e12)) return fail('INVALID DATA')
        let v = 1
        for (let i = 0; i < x && v <= LARGEST; i++) v *= op === 'Pn,r' ? y - i : (y - i) / (i + 1)
        return this.two(op === 'Cn,r' ? Math.round(v) : v)
      }
      case 'RANDOM':
        this.seed = (this.seed * 16807) % 2147483647
        return this.put(this.seed / 2147483647)
      case 'SEED': this.seed = (Math.floor(Math.abs(x) * 1e6) % 2147483646) + 1; return
      case '>θ,r': return this.pair(Math.hypot(x, y), this.angleOf(Math.atan2(y, x)))
      case '>y,x': return this.pair(x * this.trig('COS', y), x * this.trig('SIN', y))
      case '>DEG': return this.one((x * 180) / Math.PI)
      case '>RAD': return this.one((x * Math.PI) / 180)
      case '>HR': case '>HMS': {
        const a = Math.abs(x)
        const h = Math.floor(a)
        let v: number
        if (op === '>HR') {
          const m = Math.floor((a - h) * 100 + 1e-9)
          v = h + m / 60 + ((a - h) * 100 - m) / 36
        } else {
          const seconds = Number(((a - h) * 3600).toFixed(6))
          const m = Math.floor(seconds / 60)
          v = h + m / 100 + (seconds - m * 60) / 10000
        }
        return this.one(Math.sign(x) * v)
      }
      case 'DEC': this.base = 10; return
      case 'HEX': this.base = 16; return
      case 'OCT': this.base = 8; return
      case 'BIN': this.base = 2; return
      case 'DG': case 'RD': case 'GR': this.angle = op; return
      case 'RADIX.': this.comma = false; return
      case 'RADIX,': this.comma = true; return
      case 'FIX': case 'SCI': case 'ENG': this.format = { style: op as Style, digits: Number(arg) }; return
      case 'ALL': this.format = { style: 'ALL', digits: 0 }; return
      case 'SF': this.flags[Number(arg)] = true; return
      case 'CF': this.flags[Number(arg)] = false; return
      case 'FS?': return this.skip(this.flags[Number(arg)]!)
      case 'CLVARS': this.vars = {}; return
      case 'CLΣ': this.sums = zeroSums(); return
      case 'Σ+': return this.accumulate(1)
      case 'Σ-': return this.accumulate(-1)
      case 'MEANx': case 'MEANy': { const d = this.data(1); return this.put((op === 'MEANx' ? d.x : d.y) / d.n) }
      case 'MEANw': { const d = this.data(1); return d.y === 0 ? fail('STAT ERROR') : this.put(d.xy / d.y) }
      case 'SDx': case 'SDy': { const d = this.data(2); return this.put(Math.sqrt(Math.max(0, op === 'SDx' ? d.dx : d.dy) / (d.n * (d.n - 1)))) }
      case 'XEST': { const { m, b } = this.line(); return m === 0 ? fail('STAT ERROR') : this.one((x - b) / m) }
      case 'YEST': { const { m, b } = this.line(); return this.one(m * x + b) }
      case 'm': return this.put(this.line().m)
      case 'b': return this.put(this.line().b)
      case 'r': { const d = this.data(2); return d.dx <= 0 || d.dy <= 0 ? fail('STAT ERROR') : this.put(d.dxy / Math.sqrt(d.dx * d.dy)) }
      case 'SUMn': return this.put(this.sums.n)
      case 'SUMx': return this.put(this.sums.x)
      case 'SUMy': return this.put(this.sums.y)
      case 'SUMxx': return this.put(this.sums.xx)
      case 'SUMyy': return this.put(this.sums.yy)
      case 'SUMxy': return this.put(this.sums.xy)
      case 'DSE': case 'ISG': return this.count(op === 'ISG', this.variable(arg))
      case 'VIEW': {
        const name = this.variable(arg)
        if (this.solving) return
        this.message = `${name}=${this.show(this.vars[name] ?? 0)}`
        this.running = false
        return
      }
      case 'INPUT': {
        const name = this.variable(arg)
        this.put(this.vars[name] ?? 0)
        // While solving or integrating the variables already hold their values.
        if (this.solving) return
        this.lift = false
        this.input = name
        this.running = false
        return
      }
      case 'FN=': this.fn = arg === '(i)' ? this.indirect() : arg; return
      case 'SOLVE': return this.solve(this.variable(arg))
      case '∫': return this.integrate(this.variable(arg))
      case 'STOP': this.running = false; return
    }
  }

  protected count(up: boolean, name: string): void {
    const v = this.vars[name] ?? 0
    const whole = Math.trunc(v)
    const digits = Math.abs(v - whole).toFixed(5).slice(2)
    const limit = Number(digits.slice(0, 3))
    const by = Number(digits.slice(3, 5)) || 1
    const next = whole + (up ? by : -by)
    const sign = next < 0 || (next === 0 && v < 0) ? -1 : 1
    this.vars[name] = sign * check(Math.abs(next) + Number(`0.${digits}`))
    const skip = up ? next > limit : next <= limit
    if (this.running && skip) this.pc++
  }

  /** Complex arithmetic: z1 is Z + iT, and z2 (or the only operand) is X + iY. */
  protected complex(op: string): void {
    const a: C = [this.x, this.y]
    const b: C = [this.z, this.t]
    let v: C
    switch (op) {
      case '+': v = [b[0] + a[0], b[1] + a[1]]; break
      case '-': v = [b[0] - a[0], b[1] - a[1]]; break
      case '×': v = cmul(b, a); break
      case '÷': v = cdiv(b, a); break
      case 'y^x': v = b[0] === 0 && b[1] === 0 ? (a[0] > 0 ? [0, 0] : fail('INVALID y^x')) : cexp(cmul(a, cln(b))); break
      case '+/-': v = [-a[0], -a[1]]; break
      case '1/x': v = cdiv([1, 0], a); break
      case 'LN': v = cln(a); break
      case 'e^x': v = cexp(a); break
      case 'SIN': v = csin([this.radians(a[0]), this.radians(a[1])]); break
      case 'COS': v = ccos([this.radians(a[0]), this.radians(a[1])]); break
      case 'TAN': {
        const at: C = [this.radians(a[0]), this.radians(a[1])]
        v = cdiv(csin(at), ccos(at))
        break
      }
      default: return
    }
    this.pair(v[0], v[1])
  }

  // SOLVE and integration.

  /** Runs the current function with `name` set to `value`, and returns X at its end. */
  protected evaluate(name: string, value: number): number {
    const kept = { pc: this.pc, returns: this.returns, running: this.running }
    this.vars[name] = value
    this.returns = []
    this.pc = this.find(this.fn)
    this.x = this.y = this.z = this.t = value
    this.lift = true
    this.running = true
    for (let i = 0; this.running && i < 5000; i++) this.advance()
    if (this.running) {
      this.running = false
      fail('NO ROOT FND')
    }
    const result = this.x
    Object.assign(this, kept)
    return result
  }

  protected iterate(work: () => void): void {
    if (this.solving) return fail('SOLVE(SOLVE)')
    if (!this.fn) return fail('SELECT FN')
    this.solving = true
    const { lastX, running } = this
    this.wasRunning = running
    try {
      work()
    } finally {
      this.solving = false
      this.lastX = lastX
      this.running = running
    }
  }

  protected solve(name: string): void {
    this.iterate(() => {
      const f = (v: number) => this.evaluate(name, v)
      let a = this.vars[name] ?? 0
      let b = this.x
      if (a === b) b = a + Math.max(1e-7, Math.abs(a) * 1e-7)
      let fa = f(a)
      let fb = f(b)
      let found = fb === 0
      for (let i = 0; i < 100 && !found; i++) {
        const bracketed = fa * fb < 0
        let next = fb === fa ? b + (b - a || 1) * 2 : b - (fb * (b - a)) / (fb - fa)
        if (bracketed && !(next > Math.min(a, b) && next < Math.max(a, b))) next = (a + b) / 2
        if (!bracketed) next = Math.max(b - 100 * Math.abs(b - a), Math.min(b + 100 * Math.abs(b - a), next))
        next = check(next)
        if (next === b || (bracketed && Math.abs(b - a) <= Math.abs(b) * 2e-11)) {
          found = bracketed
          break
        }
        const fn = f(next)
        if (!bracketed || fn * fb < 0) {
          a = b
          fa = fb
        } else fa /= 2
        b = next
        fb = fn
        found = fb === 0
      }
      this.vars[name] = b
      this.x = b
      this.y = a
      this.z = fb
      this.lift = true
      if (this.wasRunning) {
        if (!found) this.pc++
        return
      }
      if (!found) return fail('NO ROOT FND')
      this.message = `${name}=${this.show(b)}`
    })
  }

  protected integrate(name: string): void {
    this.iterate(() => {
      const lower = this.y
      const upper = this.x
      const half = (upper - lower) / 2
      const { style, digits } = this.format
      const tolerance = style === 'ALL' ? 1e-9 : 0.5 * Math.pow(10, -digits)
      // Romberg on a substitution that never samples the ends.
      const f = (u: number) => this.evaluate(name, (upper + lower) / 2 + (half * u * (3 - u * u)) / 2) * half * 1.5 * (1 - u * u)
      let previous: number[] = []
      let value = 0
      let doubt = Infinity
      let sum = 0
      for (let level = 0; level < 11; level++) {
        const h = 1 / 2 ** level
        for (let i = 0; i < 2 ** level; i++) sum += f(-1 + (2 * i + 1) * h)
        const row = [sum * h]
        for (let k = 1; k <= level; k++) row.push(row[k - 1]! + (row[k - 1]! - previous[k - 1]!) / (4 ** k - 1))
        const next = row[row.length - 1]!
        doubt = Math.abs(next - value)
        value = next
        previous = row
        if (level > 3 && doubt <= tolerance) break
      }
      this.x = check(value)
      this.y = check(Math.max(doubt, tolerance * Math.abs(value)))
      this.z = upper
      this.t = lower
      this.lift = true
      if (!this.wasRunning) this.message = `∫=${this.show(this.x)}`
    })
  }

  protected clearProgram(): void {
    this.program = []
    this.pc = 0
  }

  protected clearAll(): void {
    this.clearProgram()
    this.vars = {}
    this.sums = zeroSums()
    this.x = this.y = this.z = this.t = this.lastX = 0
    this.fn = ''
  }

  // Display.

  show(v: number): string {
    if (this.base !== 10) {
      const whole = Math.trunc(v)
      if (whole < -(2 ** 35) || whole >= 2 ** 35) return 'TOO BIG'
      return (whole < 0 ? whole + 2 ** 36 : whole).toString(this.base).toUpperCase()
    }
    return formatValue(v, this.format, this.comma)
  }

  /** The words for a program line, with its label and number. */
  protected listing(at: number): string {
    if (at === 0) return 'PRGM TOP'
    let start = at - 1
    while (start > 0 && !this.program[start]!.startsWith('LBL ')) start--
    const head = this.program[start]!
    const label = head.startsWith('LBL ') ? head.slice(4) : ' '
    return `${label}${String(at - start).padStart(2, '0')} ${this.program[at - 1]}`
  }

  get text(): string {
    if (this.message !== null) return this.message
    if (this.catalog) return this.catalog.entries[this.catalog.at]!
    const p = this.pending
    if (p) {
      const line = p.dot && p.op === 'GTO' ? ` .${p.line ?? ''}` : p.dot ? ' .' : ''
      return `${p.op}${p.arith ?? ''} _${line}`
    }
    if (this.programMode) return this.entry !== null ? `${this.entry}_` : this.listing(this.pc)
    if (this.running && this.pause === 0) return 'RUNNING'
    const value = this.entry !== null ? `${this.comma ? this.entry.replace('.', ',') : this.entry}_` : this.show(this.x)
    return this.input !== null ? `${this.input}?${value}` : value
  }

  get annunciators(): string[] {
    return [
      this.shift ? '▲SHIFT' : '',
      this.base === 16 ? 'HEX' : this.base === 8 ? 'OCT' : this.base === 2 ? 'BIN' : '',
      this.angle === 'RD' ? 'RAD' : this.angle === 'GR' ? 'GRAD' : '',
      this.flags.slice(0, 4).map((on, i) => (on ? String(i) : '')).join(''),
      this.programMode ? 'PRGM' : '',
    ].filter(Boolean)
  }

  toJSON() {
    const { x, y, z, t, lastX, vars, sums, angle, format, comma, base, flags, program, pc, fn, seed } = this
    return { x, y, z, t, lastX, vars, sums, angle, format, comma, base, flags, program, pc, fn, seed }
  }

  static fromJSON(raw: unknown): Calculator32 {
    const c = new Calculator32()
    const s = (raw ?? {}) as Record<string, unknown>
    const ok = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= LARGEST
    for (const k of ['x', 'y', 'z', 't', 'lastX'] as const) if (ok(s[k])) c[k] = s[k]
    for (const [name, v] of Object.entries((s.vars ?? {}) as object)) if (ok(v)) c.vars[name] = v
    const sums = (s.sums ?? {}) as Record<string, unknown>
    for (const k of Object.keys(c.sums) as (keyof typeof c.sums)[]) if (ok(sums[k])) c.sums[k] = sums[k]
    if (s.angle === 'RD' || s.angle === 'GR') c.angle = s.angle
    const format = s.format as Partial<Format> | undefined
    if (format && ['FIX', 'SCI', 'ENG', 'ALL'].includes(format.style!) && ok(format.digits) && format.digits >= 0 && format.digits <= 11) c.format = { style: format.style!, digits: Math.trunc(format.digits) }
    c.comma = s.comma === true
    if (s.base === 16 || s.base === 8 || s.base === 2) c.base = s.base
    if (Array.isArray(s.flags) && s.flags.length === 7) c.flags = s.flags.map(Boolean)
    if (Array.isArray(s.program) && s.program.length <= LINES && s.program.every((l) => typeof l === 'string')) c.program = [...(s.program as string[])]
    if (ok(s.pc) && Number.isInteger(s.pc) && s.pc >= 0 && s.pc <= c.program.length) c.pc = s.pc
    if (typeof s.fn === 'string') c.fn = s.fn
    if (ok(s.seed) && s.seed >= 1) c.seed = Math.trunc(s.seed)
    c.lift = true
    return c
  }
}
