// Port of SN16C/Calculator.swift and Calculator+Program.swift: the 16C engine.
// Words are bigint, masked to the word size (and to 64 bits where Swift wraps).

import { Cell, CELL_COUNT, DecimalFloat, FloatEntry, blankCell, blankCells, isqrt } from './decimal'

export type Key =
  | 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'd7' | 'd8' | 'd9' | 'divide'
  | 'gsb' | 'gto' | 'hex' | 'dec' | 'oct' | 'bin' | 'd4' | 'd5' | 'd6' | 'multiply'
  | 'rs' | 'sst' | 'rollDown' | 'swap' | 'bsp' | 'enter' | 'd1' | 'd2' | 'd3' | 'subtract'
  | 'on' | 'shiftF' | 'shiftG' | 'sto' | 'rcl' | 'd0' | 'dot' | 'chs' | 'add'

export const ALL_KEYS: readonly Key[] = [
  'a', 'b', 'c', 'd', 'e', 'f', 'd7', 'd8', 'd9', 'divide',
  'gsb', 'gto', 'hex', 'dec', 'oct', 'bin', 'd4', 'd5', 'd6', 'multiply',
  'rs', 'sst', 'rollDown', 'swap', 'bsp', 'enter', 'd1', 'd2', 'd3', 'subtract',
  'on', 'shiftF', 'shiftG', 'sto', 'rcl', 'd0', 'dot', 'chs', 'add',
]

const KEY_SET = new Set<string>(ALL_KEYS)
export function isKey(name: string): name is Key {
  return KEY_SET.has(name)
}

const DIGIT_VALUE: Partial<Record<Key, number>> = {
  d0: 0, d1: 1, d2: 2, d3: 3, d4: 4, d5: 5, d6: 6, d7: 7, d8: 8, d9: 9,
  a: 10, b: 11, c: 12, d: 13, e: 14, f: 15,
}

/** Value of the key when used as a digit or register address (0–15). */
export function keyDigit(key: Key): number | null {
  return DIGIT_VALUE[key] ?? null
}

const KEYCODE: Partial<Record<Key, string>> = {
  divide: '10', gsb: '21', gto: '22', hex: '23', dec: '24', oct: '25', bin: '26', multiply: '20',
  rs: '31', sst: '32', rollDown: '33', swap: '34', bsp: '35', enter: '36', subtract: '30',
  on: '41', shiftF: '42', shiftG: '43', sto: '44', rcl: '45', dot: '48', chs: '49',
}

/** Keycode shown in Program mode: the digit for digit keys, otherwise row then column. */
export function keycode(key: Key): string {
  const d = keyDigit(key)
  if (d !== null) return '0123456789AbCdEF'[d]!
  return KEYCODE[key] ?? '40'
}

export interface Lcd {
  cells: Cell[]
  f: boolean
  g: boolean
  carry: boolean
  outOfRange: boolean
  prgm: boolean
}

/** Plain-text rendering with positions as the firmware fixtures write them (untrimmed). */
export function lcdDisplayText(lcd: Lcd): string {
  let s = ''
  for (const cell of lcd.cells) {
    if (cell.dot && cell.char === ' ') {
      s += ' .'
    } else {
      s += cell.char
      if (cell.dot) s += '.'
      if (cell.comma) s += ','
    }
  }
  return s
}

/** Display text with surrounding blanks trimmed, e.g. `-1 d`. */
export function lcdText(lcd: Lcd): string {
  return lcdDisplayText(lcd).trim()
}

export function lcdAnnunciators(lcd: Lcd): string {
  let a = ''
  if (lcd.f) a += 'f'
  if (lcd.g) a += 'g'
  if (lcd.outOfRange) a += 'G'
  if (lcd.carry) a += 'C'
  if (lcd.prgm) a += 'P'
  return a
}

export type Base = 16 | 10 | 8 | 2
export type Complement = 0 | 1 | 2 // unsigned, ones, twos
type Prefix = 'none' | 'f' | 'g'
type Pending =
  | 'none' | 'sto' | 'rcl' | 'stoDot' | 'rclDot' | 'window' | 'setFlag' | 'clearFlag' | 'testFlag' | 'float'
  | 'gsb' | 'gto' | 'gotoLine' | 'label' | 'ignoredDigit'
type Transient = { kind: 'show'; base: Base } | { kind: 'text'; text: string } | { kind: 'line'; line: number }
type HeldAction = 'step' | 'run' | null
type Shift = 'sl' | 'sr' | 'asr' | 'rl' | 'rr' | 'rlc' | 'rrc'
type Arithmetic = 'add' | 'subtract' | 'multiply' | 'divide' | 'remainder'

const INDICATOR: Record<number, string> = { 16: 'h', 10: 'd', 8: 'o', 2: 'b' }

export class CalcError extends Error {
  readonly code: number
  /** True for the errors that leave a scrolled display where it was. */
  keepsWindow: boolean
  constructor(code: number, keepsWindow = false) {
    super(`Error ${code}`)
    this.code = code
    this.keepsWindow = keepsWindow
  }
}

const M64 = (1n << 64n) - 1n
const INDEX_MASK = (1n << 68n) - 1n
const MEMORY_DIGITS = 406
const PROGRAM_CAPACITY = 203

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}
function pad3(n: number): string {
  return String(n).padStart(3, '0')
}

const FLOAT_ACTIVE_F = new Set<Key>(['gsb', 'gto', 'rollDown', 'swap', 'bsp', 'd1', 'd2', 'd3', 'rcl', 'd0', 'dot', 'chs'])
const FLOAT_ACTIVE_G = new Set<Key>([
  'd8', 'oct', 'bin', 'd4', 'd5', 'd6', 'rollDown', 'bsp', 'enter',
  'd1', 'd2', 'd3', 'subtract', 'd0', 'dot', 'chs', 'add',
  'gsb', 'gto', 'hex', 'dec', 'rs', 'sst', 'swap',
])
const TEST_KEYS = new Set<Key>(['d1', 'd2', 'd3', 'subtract', 'd0', 'dot', 'chs', 'add'])

type Parse =
  | { t: 'incomplete' }
  | { t: 'invalid' }
  | { t: 'error'; code: number }
  | { t: 'instruction' }
  | { t: 'action'; action: EditAction; line?: number }
type EditAction =
  | 'toggleMode' | 'stepForward' | 'stepBack' | 'deleteLine' | 'clearProgram' | 'clearPrefix'
  | 'showMemory' | 'showStatus' | 'gotoLine'

const INCOMPLETE: Parse = { t: 'incomplete' }
const INVALID: Parse = { t: 'invalid' }
const INSTRUCTION: Parse = { t: 'instruction' }
const action = (a: EditAction, line?: number): Parse => ({ t: 'action', action: a, line })

/** The persisted form of a calculator (bigints are written as strings). */
export type CalculatorState = Record<string, unknown>

export class Calculator {
  x = 0n
  y = 0n
  z = 0n
  t = 0n
  lastX = 0n
  /** Storage and program memory: 406 four-bit digits, lowest digit first within a register. */
  memory: number[] = new Array<number>(MEMORY_DIGITS).fill(0)
  /** The Index register: 68 bits whatever the word size. */
  indexBits = 0n

  wordSize = 16
  base: Base = 16
  complement: Complement = 2
  /** Flags 0–5. 3 = leading zeros, 4 = carry, 5 = out of range. */
  flags: boolean[] = new Array<boolean>(6).fill(false)

  floatMode = false
  floatDecimals = 4
  scientific = false
  floatEntry = new FloatEntry()

  program: Key[][] = []
  pc = 0
  returnStack: number[] = []
  programMode = false
  running = false
  pausing = false
  entryKeys: Key[] = []
  lineDigits: number[] = []

  entering = false
  entryDigitCount = 0
  liftEnabled = true
  windowOffset = 0
  prefix: Prefix = 'none'
  pending: Pending = 'none'
  error: number | null = null
  transient: Transient | null = null
  heldAction: HeldAction = null
  isOn = true
  /** Set by ON `.`: the point and the comma exchange places. */
  marksSwapped: boolean | null = null
  wakingWithOn: boolean | null = null

  // MARK: State persistence

  toJSON(): CalculatorState {
    const o: CalculatorState = {}
    for (const [k, v] of Object.entries(this)) o[k] = typeof v === 'bigint' ? { $big: v.toString() } : v
    return o
  }

  static fromJSON(state: CalculatorState): Calculator {
    const c = new Calculator()
    for (const [k, v] of Object.entries(state)) {
      if (!(k in c)) continue
      if (v && typeof v === 'object' && '$big' in v) (c as unknown as Record<string, unknown>)[k] = BigInt((v as { $big: string }).$big)
      else if (k === 'floatEntry') c.floatEntry = Object.assign(new FloatEntry(), v)
      else (c as unknown as Record<string, unknown>)[k] = v
    }
    return c
  }

  // MARK: Word helpers

  get mask(): bigint {
    return this.wordSize === 64 ? M64 : (1n << BigInt(this.wordSize)) - 1n
  }
  get signBit(): bigint {
    return 1n << BigInt(this.wordSize - 1)
  }

  isNegative(v: bigint): boolean {
    return this.complement !== 0 && (v & this.signBit) !== 0n
  }

  signMagnitude(v: bigint): { negative: boolean; magnitude: bigint } {
    if (!this.isNegative(v)) return { negative: false, magnitude: v }
    if (this.complement === 2) return { negative: true, magnitude: -v & this.mask }
    return { negative: true, magnitude: ~v & this.mask }
  }

  encode(negative: boolean, magnitude: bigint): bigint {
    if (!negative || (magnitude === 0n && this.complement !== 1)) return magnitude & this.mask
    return this.complement === 1 ? ~magnitude & this.mask : -magnitude & this.mask
  }

  maxMagnitude(negative: boolean): bigint {
    switch (this.complement) {
      case 0: return negative ? 0n : this.mask
      case 1: return this.mask >> 1n
      default: return negative ? this.signBit : this.mask >> 1n
    }
  }

  signedValue(v: bigint): bigint {
    const { negative, magnitude } = this.signMagnitude(v)
    return negative ? -magnitude : magnitude
  }

  inRange(v: bigint): boolean {
    return v < 0n ? -v <= this.maxMagnitude(true) : v <= this.maxMagnitude(false)
  }

  // MARK: Key handling

  press(key: Key): boolean {
    const handled = this.keyDown(key)
    this.keyUp()
    return handled
  }

  keyUp(): void {
    this.wakingWithOn = null
    this.transient = null
    switch (this.heldAction) {
      case 'step': this.step(); break
      case 'run': this.running = true; break
      default: break
    }
    this.heldAction = null
  }

  keyDown(key: Key): boolean {
    this.transient = null
    this.heldAction = null
    this.pausing = false
    if (key === 'on') {
      this.isOn = !this.isOn
      this.prefix = 'none'
      this.pending = 'none'
      this.error = null
      this.entering = false
      this.programMode = false
      this.entryKeys = []
      this.wakingWithOn = this.isOn
      return true
    }
    if (!this.isOn) return true
    if (this.wakingWithOn !== null) {
      if (this.wakingWithOn === true && key === 'dot') this.marksSwapped = this.marksSwapped === true ? null : true
      this.wakingWithOn = false
      return true
    }
    if (this.error !== null) {
      this.error = null
      this.prefix = 'none'
      this.pending = 'none'
      this.entryKeys = []
      return true
    }
    if (this.running) {
      this.running = false
      return true
    }
    return this.programMode ? this.programPress(key) : this.keyboard(key)
  }

  /** Run-mode handling of one key, also used to execute ordinary program instructions. */
  keyboard(key: Key): boolean {
    if (key === 'shiftF' || key === 'shiftG') {
      this.prefix = key === 'shiftF' ? 'f' : 'g'
      this.pending = 'none'
      return true
    }
    const shift = this.prefix
    this.prefix = 'none'
    const pend = this.pending
    this.pending = 'none'

    try {
      if (shift === 'none' && pend !== 'none' && this.resolve(pend, key)) {
        if (this.pending === 'none' && pend !== 'ignoredDigit') this.entering = false
        return true
      }
      switch (shift) {
        case 'none': return this.plain(key)
        case 'f': {
          const continuesEntry = key === 'bsp' || (key === 'chs' && this.floatMode)
          const handled = this.fShifted(key)
          if (handled && !continuesEntry && this.pending === 'none') this.entering = false
          return handled
        }
        case 'g': {
          const handled = this.gShifted(key)
          if (handled && this.pending === 'none') this.entering = false
          return handled
        }
      }
    } catch (e) {
      if (e instanceof CalcError) {
        this.error = e.code
        this.entering = false
        if (!e.keepsWindow) this.windowOffset = 0
        return true
      }
      throw e
    }
  }

  private resolve(pend: Pending, key: Key): boolean {
    const digit = keyDigit(key)
    switch (pend) {
      case 'none':
        return false
      case 'sto':
      case 'rcl': {
        const storing = pend === 'sto'
        if (key === 'dot') {
          this.pending = storing ? 'stoDot' : 'rclDot'
          return true
        }
        if (key === 'sst') {
          if (storing) {
            this.storeIndex(this.x)
            this.finishKeepingWindow()
          } else {
            this.recall(this.indexWord())
          }
          return true
        }
        let index: number
        try {
          if (key === 'rs') index = this.indirectIndex()
          else if (digit !== null) index = digit
          else return false
          this.checkRegister(index)
        } catch (e) {
          if (e instanceof CalcError) e.keepsWindow = storing
          throw e
        }
        if (storing) {
          this.setRegister(index, this.x)
          this.finishKeepingWindow()
        } else {
          this.recall(this.register(index))
        }
        return true
      }
      case 'stoDot':
      case 'rclDot': {
        if (digit === null) return false
        try {
          this.checkRegister(16 + digit)
        } catch (e) {
          if (e instanceof CalcError) e.keepsWindow = pend === 'stoDot'
          throw e
        }
        if (pend === 'stoDot') {
          this.setRegister(16 + digit, this.x)
          this.finishKeepingWindow()
        } else {
          this.recall(this.register(16 + digit))
        }
        return true
      }
      case 'float':
        if (key === 'dot') {
          this.setFloat(this.floatDecimals, true)
          return true
        }
        if (digit === null) return false
        if (digit > 9) throw new CalcError(1, true)
        this.setFloat(digit, false)
        return true
      case 'window':
        if (digit === null || digit >= 10) return false
        if (digit > 7) throw new CalcError(1, true)
        this.windowOffset = 8 * digit
        return true
      case 'setFlag':
      case 'clearFlag':
      case 'testFlag':
        if (digit === null || digit >= 10) return false
        if (digit > 5) throw new CalcError(1, true)
        if (pend === 'setFlag') this.flags[digit] = true
        if (pend === 'clearFlag') this.flags[digit] = false
        return true
      case 'gsb':
      case 'gto': {
        if (pend === 'gto' && key === 'dot') {
          this.lineDigits = []
          this.pending = 'gotoLine'
          return true
        }
        const label = this.labelNumber(key)
        if (label === null) return false
        const line = this.findLabel(label, this.pc)
        this.finishKeepingWindow()
        this.pc = line
        if (pend === 'gsb') {
          this.returnStack = []
          this.transient = { kind: 'line', line }
          this.heldAction = 'run'
        }
        return true
      }
      case 'gotoLine': {
        if (digit === null) return false
        if (digit >= 10) throw new CalcError(1, true)
        this.lineDigits.push(digit)
        if (this.lineDigits.length !== 3) {
          this.pending = 'gotoLine'
          return true
        }
        const line = this.lineDigits.reduce((acc, d) => acc * 10 + d, 0)
        if (line > this.program.length) throw new CalcError(4, true)
        this.pc = line
        return true
      }
      case 'label':
        return digit !== null
      case 'ignoredDigit':
        return (digit ?? 10) < 10
    }
  }

  private plain(key: Key): boolean {
    const d = keyDigit(key)
    if (d !== null) return this.floatMode ? this.enterFloatDigit(d) : this.enterDigit(d)
    if (this.floatMode && this.floatPlain(key)) return true
    switch (key) {
      case 'add': this.arithmetic('add'); break
      case 'subtract': this.arithmetic('subtract'); break
      case 'multiply': this.arithmetic('multiply'); break
      case 'divide': this.arithmetic('divide'); break
      case 'hex': this.setBase(16); break
      case 'dec': this.setBase(10); break
      case 'oct': this.setBase(8); break
      case 'bin': this.setBase(2); break
      case 'enter':
        this.lift()
        this.entering = false
        this.liftEnabled = false
        this.windowOffset = 0
        break
      case 'bsp':
        if (this.entering && this.entryDigitCount > 1) {
          this.x /= BigInt(this.base)
          this.entryDigitCount -= 1
        } else {
          this.x = 0n
          this.entering = false
          this.liftEnabled = false
        }
        this.windowOffset = 0
        break
      case 'rollDown':
        ;[this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]
        this.finish()
        break
      case 'swap':
        ;[this.x, this.y] = [this.y, this.x]
        this.finish()
        break
      case 'chs': {
        const old = this.x
        this.lastX = this.x
        if (this.complement === 0) {
          this.x = -this.x & this.mask
          this.flags[5] = old !== 0n
        } else if (this.complement === 2 && this.x === this.signBit) {
          this.flags[5] = true
        } else {
          const { negative, magnitude } = this.signMagnitude(this.x)
          this.x = this.encode(!negative, magnitude)
          this.flags[5] = false
        }
        this.finish()
        break
      }
      case 'sto': this.pending = 'sto'; break
      case 'rcl': this.pending = 'rcl'; break
      case 'gsb': this.pending = 'gsb'; break
      case 'gto': this.pending = 'gto'; break
      case 'rs':
        this.finishKeepingWindow()
        this.transient = { kind: 'line', line: this.nextLine }
        this.heldAction = 'run'
        break
      case 'sst':
        this.finishKeepingWindow()
        this.transient = { kind: 'line', line: this.nextLine }
        this.heldAction = 'step'
        break
      default:
        return false
    }
    return true
  }

  private fShifted(key: Key): boolean {
    if (this.floatMode && !FLOAT_ACTIVE_F.has(key)) {
      if (key === 'enter') this.pending = 'ignoredDigit'
      return false
    }
    switch (key) {
      case 'a': this.shift('sl'); break
      case 'b': this.shift('sr'); break
      case 'c': this.shift('rl'); break
      case 'd': this.shift('rr'); break
      case 'e': this.shiftN('rl'); break
      case 'f': this.shiftN('rr'); break
      case 'd7': this.maskOp(true); break
      case 'd8': this.maskOp(false); break
      case 'd9': this.arithmetic('remainder'); break
      case 'divide': this.binary(this.x ^ this.y); break
      case 'multiply': this.binary(this.x & this.y); break
      case 'add': this.binary(this.x | this.y); break
      case 'subtract': this.unary(~this.x & this.mask); break
      case 'gsb': {
        const i = this.indirectIndex()
        const recalled = this.register(i)
        this.checkFloatFormat(recalled)
        this.setRegister(i, this.x)
        this.x = recalled & this.mask
        this.finish()
        break
      }
      case 'gto': {
        const recalled = this.indexWord()
        this.storeIndex(this.x)
        this.x = recalled & this.mask
        this.finish()
        break
      }
      case 'hex': this.show(16); break
      case 'dec': this.show(10); break
      case 'oct': this.show(8); break
      case 'bin': this.show(2); break
      case 'd4': this.bitOp(true); break
      case 'd5': this.bitOp(false); break
      case 'd6':
        this.bitNumber()
        this.lastX = this.x
        this.drop(this.y)
        break
      case 'rollDown':
        this.pc = 0
        this.returnStack = []
        break
      case 'swap':
        this.memory = new Array<number>(MEMORY_DIGITS).fill(0)
        this.indexBits = 0n
        break
      case 'bsp':
        if (this.floatMode) {
          const value = DecimalFloat.fromWord(this.x)
          if (value) {
            this.transient = { kind: 'text', text: (value.isZero ? '0'.repeat(9) : '') + String(value.mantissa) }
          }
        }
        break
      case 'enter': this.pending = 'window'; break
      case 'd1':
      case 'd2':
      case 'd3':
        this.complement = key === 'd1' ? 1 : key === 'd2' ? 2 : 0
        this.windowOffset = 0
        break
      case 'sto': this.setWordSize(); break
      case 'd0': this.transient = { kind: 'text', text: this.memoryText }; break
      case 'dot': this.transient = { kind: 'text', text: this.statusText }; break
      case 'rcl': this.pending = 'float'; break
      case 'chs':
        if (!this.floatMode) return false
        return this.enterExponent()
      default:
        return false
    }
    return true
  }

  private gShifted(key: Key): boolean {
    if (this.floatMode && !FLOAT_ACTIVE_G.has(key)) return false
    switch (key) {
      case 'a': {
        const old = this.x
        let word = this.x
        let count = 0n
        if (word !== 0n) {
          while ((word & this.signBit) === 0n) {
            word = (word << 1n) & M64
            count += 1n
          }
        }
        this.lastX = old
        this.x = word
        this.liftEnabled = true
        this.entering = false
        this.push(count & this.mask)
        this.finish()
        break
      }
      case 'b': this.shift('asr'); break
      case 'c': this.shift('rlc'); break
      case 'd': this.shift('rrc'); break
      case 'e': this.shiftN('rlc'); break
      case 'f': this.shiftN('rrc'); break
      case 'd7': this.unary(BigInt(popcount(this.x))); break
      case 'd8':
        if (this.floatMode) {
          this.unary(this.floatValue(this.x).magnitude.word)
        } else {
          const { negative, magnitude } = this.signMagnitude(this.x)
          if (negative && magnitude > this.maxMagnitude(false)) {
            this.flags[5] = true
            this.lastX = this.x
            this.finish()
          } else {
            this.flags[5] = false
            this.unary(magnitude)
          }
        }
        break
      case 'oct':
        if (this.floatMode) {
          const root = this.floatValue(this.x).squareRoot
          if (!root) throw new CalcError(0)
          this.unary(root.word)
        } else {
          const { negative, magnitude } = this.signMagnitude(this.x)
          if (negative && magnitude !== 0n) throw new CalcError(0)
          if (negative) {
            this.flags[4] = false
            this.unary(this.x)
            break
          }
          const r = isqrt(magnitude)
          this.flags[4] = r * r !== magnitude
          this.unary(r)
        }
        break
      case 'bin': {
        if (!this.floatMode) return false
        const one = new DecimalFloat(false, 1_000_000_000, 0)
        const result = DecimalFloat.divide(one, this.floatValue(this.x))
        if (!result) throw new CalcError(0)
        this.unary(result.value.word)
        break
      }
      case 'd9': this.doubleDivide(true); break
      case 'divide': this.doubleDivide(false); break
      case 'multiply': this.doubleMultiply(); break
      case 'd4': this.pending = 'setFlag'; break
      case 'd5': this.pending = 'clearFlag'; break
      case 'd6': this.pending = 'testFlag'; break
      case 'rollDown':
        ;[this.x, this.y, this.z, this.t] = [this.t, this.x, this.y, this.z]
        this.finish()
        break
      case 'bsp':
        this.x = 0n
        this.entering = false
        this.liftEnabled = false
        this.windowOffset = 0
        break
      case 'enter':
        this.push(this.lastX)
        this.finish()
        break
      case 'sto': this.windowOffset = Math.max(0, this.windowOffset - 1); break
      case 'rcl': this.windowOffset = Math.min(this.windowOffset + 1, 255); break
      case 'd1': case 'd2': case 'd3': case 'subtract': case 'd0': case 'dot': case 'chs': case 'add':
        break
      case 'gsb':
        this.pc = 0
        this.returnStack = []
        break
      case 'gto': this.pending = 'label'; break
      case 'hex': this.countIndex(-1); break
      case 'dec': this.countIndex(1); break
      case 'rs':
        this.programMode = true
        this.entryKeys = []
        break
      case 'sst':
        this.pc = this.pc === 0 ? this.program.length : this.pc - 1
        this.transient = { kind: 'line', line: this.pc }
        break
      case 'swap': break
      default:
        return false
    }
    return true
  }

  /** SHOW: displays X in another base while the key is held. */
  private show(shown: Base): void {
    if (shown !== this.base) this.windowOffset = 0
    this.transient = { kind: 'show', base: shown }
  }

  // MARK: Stack

  finish(): void {
    this.entering = false
    this.liftEnabled = true
    this.windowOffset = 0
  }

  get nextLine(): number {
    return this.pc === 0 && this.program.length > 0 ? 1 : this.pc
  }

  finishKeepingWindow(): void {
    this.entering = false
    this.liftEnabled = true
  }

  lift(): void {
    this.t = this.z
    this.z = this.y
    this.y = this.x
  }

  push(value: bigint): void {
    if (this.liftEnabled) this.lift()
    this.x = value
  }

  drop(result: bigint): void {
    this.x = result & this.mask
    this.y = this.z
    this.z = this.t
    this.finish()
  }

  unary(result: bigint): void {
    this.lastX = this.x
    this.x = result & this.mask
    this.finish()
  }

  binary(result: bigint): void {
    this.lastX = this.x
    this.drop(result)
  }

  private enterDigit(d: number): boolean {
    const radix = BigInt(this.base)
    if (d >= this.base) return false
    if (this.entering) {
      const sum = this.x * radix + BigInt(d)
      if (sum > M64 || sum > this.mask) return false
      this.x = sum
      this.entryDigitCount += 1
    } else {
      const fits = BigInt(d) <= this.mask
      this.push(fits ? BigInt(d) : 0n)
      this.entering = true
      this.entryDigitCount = fits ? 1 : 0
    }
    this.liftEnabled = true
    this.windowOffset = 0
    return true
  }

  private setBase(newBase: Base): void {
    if (this.floatMode) this.leaveFloatMode()
    this.base = newBase
    this.finish()
  }

  private indirectIndex(): number {
    if (this.floatMode) {
      const index = this.floatValue(this.indexWord()).integerPart
      if (index === null) throw new CalcError(3)
      return this.checkRegister(index)
    }
    const magnitude = this.indexSignMagnitude().magnitude
    if (magnitude >= BigInt(MEMORY_DIGITS)) throw new CalcError(3)
    return this.checkRegister(Number(magnitude))
  }

  private checkRegister(index: number): number {
    if (index >= this.availableRegisters) throw new CalcError(3)
    return index
  }

  get registerDigits(): number {
    return Math.floor((this.wordSize + 3) / 4)
  }

  register(index: number): bigint {
    const start = index * this.registerDigits
    let value = 0n
    for (let offset = this.registerDigits - 1; offset >= 0; offset--) {
      value = (value << 4n) | BigInt(this.memory[start + offset]!)
    }
    return value
  }

  setRegister(index: number, value: bigint): void {
    const start = index * this.registerDigits
    for (let offset = 0; offset < this.registerDigits; offset++) {
      this.memory[start + offset] = Number((value >> BigInt(4 * offset)) & 0xfn)
    }
  }

  private recall(word: bigint): void {
    this.checkFloatFormat(word)
    this.push(word & this.mask)
    this.finish()
  }

  // MARK: Index register

  private indexSignMagnitude(): { negative: boolean; magnitude: bigint } {
    const bits = this.indexBits
    if (this.complement === 0 || bits >> 67n === 0n) return { negative: false, magnitude: bits }
    return this.complement === 2
      ? { negative: true, magnitude: -bits & INDEX_MASK }
      : { negative: true, magnitude: ~bits & INDEX_MASK }
  }

  private setIndex(negative: boolean, magnitude: bigint): void {
    if (!negative || (magnitude === 0n && this.complement !== 1)) {
      this.indexBits = magnitude & INDEX_MASK
    } else {
      this.indexBits = (this.complement === 1 ? ~magnitude : -magnitude) & INDEX_MASK
    }
  }

  private storeIndex(word: bigint): void {
    if (this.floatMode) {
      this.indexBits = word
    } else {
      const { negative, magnitude } = this.signMagnitude(word)
      this.setIndex(negative, magnitude)
    }
  }

  private indexWord(): bigint {
    const indexRegister = this.indexBits & M64
    if (this.floatMode) {
      if (((this.indexBits >> 64n) & 0xfn) !== 0n) throw new CalcError(6)
      this.floatValue(indexRegister)
      return indexRegister
    }
    return indexRegister & this.mask
  }

  // MARK: Floating Point mode

  private checkFloatFormat(word: bigint): void {
    if (this.floatMode) this.floatValue(word)
  }

  private floatValue(word: bigint): DecimalFloat {
    const value = DecimalFloat.fromWord(word)
    if (!value) throw new CalcError(6)
    return value
  }

  private setFloat(decimals: number, scientific: boolean): void {
    if (!this.floatMode) {
      const y = this.signMagnitude(this.y)
      const x = this.signMagnitude(this.x)
      const power = Number(x.magnitude < 1000n ? x.magnitude : 1000n)
      const { value, overflow } = DecimalFloat.fromInteger(y.negative, y.magnitude, x.negative ? -power : power)
      this.floatMode = true
      this.wordSize = 56
      this.x = value.word
      this.y = 0n
      this.z = 0n
      this.t = 0n
      this.lastX = 0n
      this.flags[5] = overflow
    }
    this.floatDecimals = decimals
    this.scientific = scientific
    this.finish()
  }

  private leaveFloatMode(): void {
    const value = DecimalFloat.fromWord(this.x) ?? DecimalFloat.zero
    const { mantissa, exponent } = value.binaryParts
    this.floatMode = false
    const signed = this.complement !== 0
    this.y = this.encode(signed && value.negative, mantissa)
    this.x = this.encode(signed && exponent < 0, BigInt(Math.abs(exponent)))
  }

  private floatPlain(key: Key): boolean {
    switch (key) {
      case 'add':
      case 'subtract':
      case 'multiply':
      case 'divide': {
        const a = this.floatValue(this.y)
        const b = this.floatValue(this.x)
        let result: { value: DecimalFloat; overflow: boolean }
        if (key === 'add') result = DecimalFloat.add(a, b)
        else if (key === 'subtract') result = DecimalFloat.subtract(a, b)
        else if (key === 'multiply') result = DecimalFloat.multiply(a, b)
        else {
          const q = DecimalFloat.divide(a, b)
          if (!q) throw new CalcError(0)
          result = q
        }
        this.flags[5] = result.overflow
        this.binary(result.value.word)
        break
      }
      case 'dot': {
        this.beginFloatEntry()
        const fe = this.floatEntry
        if (fe.exponent !== null || fe.mantissa.includes('.')) return true
        fe.mantissa += fe.mantissa === '' ? '0.' : '.'
        this.updateFloatEntry()
        break
      }
      case 'chs':
        if (this.entering) {
          const fe = this.floatEntry
          if (fe.exponent !== null) fe.exponentNegative = !fe.exponentNegative
          else if (!fe.value.isZero) fe.negative = !fe.negative
          this.updateFloatEntry()
        } else {
          this.x = this.floatValue(this.x).negated.word
          this.finish()
        }
        break
      case 'bsp':
        if (this.entering) {
          const fe = this.floatEntry
          if (fe.exponent !== null) {
            fe.exponent = fe.exponent === '00' ? null : '0' + fe.exponent.slice(0, 1)
            if (fe.exponent === null) fe.exponentNegative = false
          } else {
            fe.mantissa = fe.mantissa.slice(0, -1)
          }
        }
        if (this.entering && this.floatEntry.mantissa !== '') {
          this.updateFloatEntry()
        } else {
          this.x = 0n
          this.entering = false
          this.liftEnabled = false
        }
        break
      default:
        return false
    }
    return true
  }

  private beginFloatEntry(): void {
    if (this.entering) return
    this.push(0n)
    this.floatEntry = new FloatEntry()
    this.entering = true
    this.liftEnabled = true
  }

  private updateFloatEntry(): void {
    const { value, outOfRange } = this.floatEntry.evaluated
    this.x = value.word
    this.liftEnabled = true
    if (outOfRange) this.entering = false
  }

  private enterFloatDigit(d: number): boolean {
    if (d > 9) return false
    if (this.entering && this.floatEntry.exponent === null && this.floatEntry.digitCount >= 10) return false
    this.beginFloatEntry()
    const fe = this.floatEntry
    if (fe.exponent !== null) fe.exponent = (fe.exponent + String(d)).slice(-2)
    else fe.mantissa += String(d)
    this.updateFloatEntry()
    return true
  }

  private enterExponent(): boolean {
    const fe = () => this.floatEntry
    if (this.entering) {
      if (fe().exponent !== null) return true
      const value = fe().value
      if (value.isZero) fe().mantissa = '1'
      else if (fe().integerDigitCount > 7 || value.exponent < -6) return false
    } else {
      this.beginFloatEntry()
      fe().mantissa = '1'
    }
    fe().exponent = '00'
    this.updateFloatEntry()
    return true
  }

  // MARK: Arithmetic

  private arithmetic(op: Arithmetic): void {
    const a = this.y
    const b = this.x
    const A = this.signMagnitude(a)
    const B = this.signMagnitude(b)
    let result: bigint
    switch (op) {
      case 'add': {
        const sum = a + b
        const carry = sum >> BigInt(this.wordSize) !== 0n
        result = sum & this.mask
        if (carry && this.complement === 1) result = (result + 1n) & this.mask
        this.flags[4] = carry
        this.flags[5] = !this.inRange(this.signedValue(a) + this.signedValue(b))
        break
      }
      case 'subtract': {
        const borrow = a < b
        result = (a - b) & this.mask
        if (borrow && this.complement === 1) result = (result - 1n) & this.mask
        this.flags[4] = borrow
        this.flags[5] = !this.inRange(this.signedValue(a) - this.signedValue(b))
        break
      }
      case 'multiply': {
        const product = A.magnitude * B.magnitude
        const negative = A.negative !== B.negative && (product !== 0n || this.complement === 1)
        const overflow = product > this.maxMagnitude(negative)
        const low = product & M64
        if (this.complement === 0) {
          result = low & this.mask
        } else {
          const bits = negative ? (this.complement === 2 ? -low : ~low) & M64 : low
          result = overflow ? (bits & (this.mask >> 1n)) | (negative ? this.signBit : 0n) : bits & this.mask
        }
        this.flags[5] = overflow
        break
      }
      case 'divide': {
        if (B.magnitude === 0n) throw new CalcError(0)
        const quotient = A.magnitude / B.magnitude
        const negative = A.negative !== B.negative && (quotient !== 0n || this.complement === 1)
        const overflow = quotient > this.maxMagnitude(negative)
        result = this.encode(negative, overflow ? quotient & (this.mask >> 1n) : quotient)
        this.flags[4] = A.magnitude % B.magnitude !== 0n
        this.flags[5] = overflow
        break
      }
      case 'remainder': {
        if (B.magnitude === 0n) throw new CalcError(0)
        const rem = A.magnitude % B.magnitude
        result = this.encode(A.negative && (rem !== 0n || this.complement === 1), rem)
        break
      }
    }
    this.binary(result)
  }

  private doubleMultiply(): void {
    const A = this.signMagnitude(this.y)
    const B = this.signMagnitude(this.x)
    const product = A.magnitude * B.magnitude
    const bits = this.encodeDouble(A.negative !== B.negative && (product !== 0n || this.complement === 1), product)
    this.lastX = this.x
    this.y = bits & this.mask
    this.x = (bits >> BigInt(this.wordSize)) & this.mask
    this.flags[5] = false
    this.finish()
  }

  private doubleDivide(remainder: boolean): void {
    const D = this.signMagnitude(this.x)
    if (D.magnitude === 0n) throw new CalcError(0)
    const bits = (this.y << BigInt(this.wordSize)) | this.z
    const N = this.decodeDouble(bits)
    const quotient = N.magnitude / D.magnitude
    const rem = N.magnitude % D.magnitude
    let result: bigint
    if (remainder) {
      if (quotient > M64) throw new CalcError(0)
      result = this.encode(N.negative && (rem !== 0n || this.complement === 1), rem)
    } else {
      const negative = N.negative !== D.negative && (quotient !== 0n || this.complement === 1)
      if (quotient > this.maxMagnitude(negative)) throw new CalcError(0)
      result = this.encode(negative, quotient)
      this.flags[4] = rem !== 0n
      this.flags[5] = false
    }
    this.lastX = this.x
    this.x = result & this.mask
    this.y = this.t
    this.z = this.t
    this.finish()
  }

  private get doubleMask(): bigint {
    return (1n << BigInt(2 * this.wordSize)) - 1n
  }

  private encodeDouble(negative: boolean, magnitude: bigint): bigint {
    if (!negative) return magnitude & this.doubleMask
    return this.complement === 1 ? ~magnitude & this.doubleMask : -magnitude & this.doubleMask
  }

  private decodeDouble(bits: bigint): { negative: boolean; magnitude: bigint } {
    const sign = 1n << BigInt(2 * this.wordSize - 1)
    if (this.complement === 0 || (bits & sign) === 0n) return { negative: false, magnitude: bits }
    return this.complement === 2
      ? { negative: true, magnitude: -bits & this.doubleMask }
      : { negative: true, magnitude: ~bits & this.doubleMask }
  }

  // MARK: Bit operations

  private shifted(v: bigint, op: Shift, carry: boolean): [bigint, boolean] {
    const msb = (v & this.signBit) !== 0n
    const lsb = (v & 1n) !== 0n
    const top = BigInt(this.wordSize - 1)
    switch (op) {
      case 'sl': return [(v << 1n) & this.mask, msb]
      case 'sr': return [v >> 1n, lsb]
      case 'asr': return [(v >> 1n) | (this.complement === 0 ? 0n : v & this.signBit), lsb]
      case 'rl': return [((v << 1n) | (msb ? 1n : 0n)) & this.mask, msb]
      case 'rr': return [(v >> 1n) | (lsb ? 1n << top : 0n), lsb]
      case 'rlc': return [((v << 1n) | (carry ? 1n : 0n)) & this.mask, msb]
      case 'rrc': return [(v >> 1n) | (carry ? 1n << top : 0n), lsb]
    }
  }

  private shift(op: Shift): void {
    const [result, carry] = this.shifted(this.x, op, this.flags[4]!)
    this.flags[4] = carry
    this.unary(result)
  }

  private shiftN(op: Shift): void {
    const count = this.signMagnitude(this.x).magnitude
    const limit = op === 'rlc' || op === 'rrc' ? this.wordSize + 1 : this.wordSize
    if (count > BigInt(limit)) throw new CalcError(2)
    let word = this.y
    let carry = this.flags[4]!
    for (let i = 0n; i < count; i++) [word, carry] = this.shifted(word, op, carry)
    if (count > 0n) this.flags[4] = carry
    this.binary(word)
  }

  private maskOp(left: boolean): void {
    const count = this.signMagnitude(this.x).magnitude
    if (count > BigInt(this.wordSize)) throw new CalcError(2)
    const right = count === 0n ? 0n : count === 64n ? M64 : (1n << count) - 1n
    this.unary(left && count > 0n ? (right << (BigInt(this.wordSize) - count)) & M64 : right)
  }

  private bitNumber(): bigint {
    const bit = this.signMagnitude(this.x).magnitude
    if (bit >= BigInt(this.wordSize)) throw new CalcError(2)
    return bit
  }

  private bitOp(set: boolean): void {
    const bit = this.bitNumber()
    this.binary(set ? this.y | (1n << bit) : this.y & ~(1n << bit))
  }

  private setWordSize(): void {
    const requested = this.signMagnitude(this.x).magnitude
    if (requested > 64n) throw new CalcError(2)
    this.wordSize = requested === 0n ? 64 : Number(requested)
    const m = this.mask
    this.lastX = this.x & m
    this.x = this.y & m
    this.y = this.z & m
    this.z = this.t & m
    this.t &= m
    this.finish()
  }

  // MARK: Display

  get statusText(): string {
    const bits = [3, 2, 1, 0].map((i) => (this.flags[i] ? '1' : '0')).join('')
    return ` ${this.complement}-${pad2(this.wordSize)}-${bits}`
  }

  private digitString(value: bigint, base: Base): { negative: boolean; digits: string } {
    if (base === 10) {
      const { negative, magnitude } = this.signMagnitude(value)
      return { negative: negative && (magnitude !== 0n || this.complement === 1), digits: magnitude.toString() }
    }
    let s = value.toString(base).toUpperCase()
    if (this.flags[3]) {
      const bitsPerDigit = base === 16 ? 4 : base === 8 ? 3 : 1
      const width = Math.floor((this.wordSize + bitsPerDigit - 1) / bitsPerDigit)
      s = '0'.repeat(Math.max(0, width - s.length)) + s
    }
    return { negative: false, digits: s }
  }

  private numberCells(value: bigint, base: Base, offset: number, minimumDigits = 0): Cell[] {
    const cells = blankCells()
    const ds = this.digitString(value, base)
    let digitText = ds.digits
    const significantDigits = digitText.length
    if (digitText.length < minimumDigits) digitText = '0'.repeat(minimumDigits - digitText.length) + digitText
    const digits = [...digitText.replace(/B/g, 'b').replace(/D/g, 'd')]
    const end = Math.max(0, digits.length - offset)
    const start = Math.max(0, end - 8)
    const visible = digits.slice(start, end)

    let position = 8
    for (const ch of [...visible].reverse()) {
      cells[position]!.char = ch
      position -= 1
    }
    if (ds.negative) cells[position]!.char = '-'
    cells[9]!.dot = significantDigits - offset > 8
    cells[10] = { char: INDICATOR[base]!, dot: offset > 0 && digits.length > 0, comma: false }
    return cells
  }

  private marked(cells: Cell[]): Cell[] {
    if (this.marksSwapped !== true) return cells
    return cells.map((c) => ({ char: c.char, dot: c.comma, comma: c.dot }))
  }

  get lcd(): Lcd {
    const display: Lcd = { cells: blankCells(), f: false, g: false, carry: false, outOfRange: false, prgm: false }
    if (!this.isOn || this.wakingWithOn !== null) return display
    const shownLine = this.transient?.kind === 'line' ? this.transient.line : null
    display.prgm = this.programMode || shownLine !== null
    display.f = this.prefix === 'f'
    display.g = this.prefix === 'g'
    display.carry = this.flags[4]!
    display.outOfRange = this.flags[5]!

    let text: string | null = null
    if (this.error !== null) text = ` Error ${this.error}`
    else if (this.transient?.kind === 'text') text = this.transient.text
    if (text === null && this.running) text = ' Running'
    if (text !== null) {
      ;[...text].slice(0, CELL_COUNT - 1).forEach((ch, i) => {
        display.cells[i + 1] = { char: ch, dot: false, comma: false }
      })
    } else if (this.programMode || shownLine !== null) {
      display.cells = this.marked(this.lineCells(shownLine ?? this.pc))
    } else if (this.transient?.kind === 'show') {
      display.cells = this.numberCells(this.x, this.transient.base, this.windowOffset)
    } else if (this.floatMode) {
      display.cells = this.marked(
        this.entering
          ? this.floatEntry.cells
          : (DecimalFloat.fromWord(this.x) ?? DecimalFloat.zero).cells(this.floatDecimals, this.scientific),
      )
    } else {
      display.cells = this.numberCells(this.x, this.base, this.windowOffset, this.entering ? this.entryDigitCount : 0)
    }
    return display
  }

  // MARK: Programming — memory allocation

  private get allocatedProgramBytes(): number {
    return Math.floor((this.program.length + 6) / 7) * 7
  }

  get availableRegisters(): number {
    return Math.floor((MEMORY_DIGITS - this.allocatedProgramBytes * 2) / this.registerDigits)
  }

  get memoryText(): string {
    const linesLeft = this.allocatedProgramBytes - this.program.length
    return `P-${linesLeft}  r-${pad3(this.availableRegisters)}`
  }

  // MARK: Program mode: keying in and editing

  private static classify(keys: Key[]): Parse {
    const first = keys[0]!
    if (first === 'shiftF' || first === 'shiftG') {
      if (keys.length < 2) return INCOMPLETE
      const key = keys[1]!
      const argument = keys.length > 2 ? keys[2]! : null

      const digitArgument = (limit: number, allowDot = false): Parse => {
        if (argument === null) return INCOMPLETE
        if (allowDot && argument === 'dot') return INSTRUCTION
        const digit = keyDigit(argument)
        if (digit === null) return INVALID
        if (limit < 10 && digit > 9) return INVALID
        return digit <= limit ? INSTRUCTION : { t: 'error', code: 1 }
      }

      if (first === 'shiftF') {
        switch (key) {
          case 'enter': return digitArgument(7)
          case 'rcl': {
            const d = argument === null ? null : keyDigit(argument)
            if (d !== null && d > 9) return { t: 'error', code: 1 }
            return digitArgument(9, true)
          }
          case 'rollDown': return action('clearProgram')
          case 'bsp': return action('clearPrefix')
          case 'd0': return action('showMemory')
          case 'dot': return action('showStatus')
          case 'rs': case 'sst': case 'on': return INVALID
          default: return INSTRUCTION
        }
      }
      switch (key) {
        case 'gto': return digitArgument(15)
        case 'd4': case 'd5': case 'd6': return digitArgument(5)
        case 'rs': return action('toggleMode')
        case 'sst': return action('stepBack')
        case 'on': return INVALID
        default: return INSTRUCTION
      }
    }

    switch (first) {
      case 'sto':
      case 'rcl':
        if (keys.length < 2) return INCOMPLETE
        if (keys[1] === 'dot') {
          if (keys.length < 3) return INCOMPLETE
          return keyDigit(keys[2]!) !== null ? INSTRUCTION : INVALID
        }
        return keyDigit(keys[1]!) !== null || keys[1] === 'rs' || keys[1] === 'sst' ? INSTRUCTION : INVALID
      case 'gsb':
      case 'gto': {
        if (keys.length < 2) return INCOMPLETE
        if (first === 'gto' && keys[1] === 'dot') {
          let line = 0
          for (const key of keys.slice(2)) {
            const digit = keyDigit(key)
            if (digit === null) return INVALID
            if (digit > 9) return { t: 'error', code: 1 }
            line = line * 10 + digit
          }
          return keys.length === 5 ? action('gotoLine', line) : INCOMPLETE
        }
        return keyDigit(keys[1]!) !== null || keys[1] === 'sst' ? INSTRUCTION : INVALID
      }
      case 'sst': return action('stepForward')
      case 'bsp': return action('deleteLine')
      default: return INSTRUCTION
    }
  }

  private programPress(key: Key): boolean {
    if (key === 'shiftF' || key === 'shiftG') {
      this.entryKeys = [key]
      this.prefix = key === 'shiftF' ? 'f' : 'g'
      return true
    }
    this.entryKeys.push(key)
    this.prefix = 'none'
    const keys = [...this.entryKeys]

    const parse = Calculator.classify(keys)
    switch (parse.t) {
      case 'incomplete':
        return true
      case 'invalid':
        this.entryKeys = []
        return false
      case 'error':
        this.entryKeys = []
        this.error = parse.code
        break
      case 'instruction': {
        this.entryKeys = []
        if (this.program.length >= PROGRAM_CAPACITY) {
          this.error = 4
          return true
        }
        this.program.splice(this.pc, 0, keys)
        this.pc += 1
        for (let digit = MEMORY_DIGITS - this.allocatedProgramBytes * 2; digit < MEMORY_DIGITS; digit++) {
          this.memory[digit] = 0
        }
        break
      }
      case 'action':
        this.entryKeys = []
        switch (parse.action) {
          case 'toggleMode': this.programMode = false; break
          case 'stepForward': this.pc = this.pc >= this.program.length ? 0 : this.pc + 1; break
          case 'stepBack': this.pc = this.pc === 0 ? this.program.length : this.pc - 1; break
          case 'deleteLine':
            if (this.pc > 0) {
              this.program.splice(this.pc - 1, 1)
              this.pc -= 1
            }
            break
          case 'clearProgram':
            this.program = []
            this.pc = 0
            this.returnStack = []
            break
          case 'clearPrefix': break
          case 'showMemory': this.transient = { kind: 'text', text: this.memoryText }; break
          case 'showStatus': this.transient = { kind: 'text', text: this.statusText }; break
          case 'gotoLine':
            if (parse.line! <= this.program.length) this.pc = parse.line!
            else this.error = 4
            break
        }
        break
    }
    return true
  }

  // MARK: Execution

  /** Runs the program until it stops. */
  run(maxSteps = 1_000_000): void {
    let steps = 0
    while (this.running && steps < maxSteps) {
      this.step()
      steps += 1
    }
  }

  /** Executes the instruction on the current line and moves to the next. */
  step(): void {
    this.pausing = false
    if (this.pc === 0) this.pc = 1
    if (this.pc > this.program.length) {
      this.returnFromSubroutine()
      return
    }
    const line = this.pc
    this.pc += 1
    try {
      this.execute(this.program[line - 1]!)
    } catch (e) {
      if (e instanceof CalcError) this.error = e.code
      else throw e
    }
    if (this.error !== null) {
      this.pc = line
      this.running = false
      this.entering = false
    }
  }

  private returnFromSubroutine(): void {
    const line = this.returnStack.pop()
    if (line !== undefined) {
      this.pc = line
    } else {
      this.pc = 0
      this.running = false
    }
  }

  private execute(keys: Key[]): void {
    const first = keys[0]!
    const second = keys.length > 1 ? keys[1]! : null

    if (first === 'rs') {
      this.finish()
      this.running = false
    } else if (first === 'gto' && second !== null) {
      const label = this.labelNumber(second)
      if (label === null) return
      this.finish()
      this.pc = this.findLabel(label, this.pc)
    } else if (first === 'gsb' && second !== null) {
      const label = this.labelNumber(second)
      if (label === null) return
      if (this.returnStack.length >= 4) throw new CalcError(5, true)
      this.finish()
      const line = this.findLabel(label, this.pc)
      this.returnStack.push(this.pc)
      this.pc = line
    } else if (first === 'shiftG' && second === 'gsb') {
      this.finish()
      this.returnFromSubroutine()
    } else if (first === 'shiftG' && second === 'gto') {
      this.finish()
    } else if (first === 'shiftG' && second === 'swap') {
      this.finish()
      this.pausing = true
    } else if (first === 'shiftG' && second === 'hex') {
      if (this.countIndex(-1)) this.pc += 1
    } else if (first === 'shiftG' && second === 'dec') {
      if (this.countIndex(1)) this.pc += 1
    } else if (first === 'shiftG' && second === 'd6') {
      const flag = keyDigit(keys[keys.length - 1]!)
      if (flag !== null && !this.flags[flag]) this.pc += 1
    } else if (first === 'shiftF' && second === 'd6') {
      const bit = this.bitNumber()
      const isSet = (this.y & (1n << bit)) !== 0n
      this.lastX = this.x
      this.drop(this.y)
      if (!isSet) this.pc += 1
    } else if (first === 'shiftG' && second !== null && TEST_KEYS.has(second)) {
      this.finish()
      if (!this.comparison(second)) this.pc += 1
    } else {
      this.prefix = 'none'
      this.pending = 'none'
      for (const key of keys) this.keyboard(key)
    }
  }

  private comparison(key: Key): boolean {
    let againstY: number
    let againstZero: number
    if (this.floatMode) {
      const a = this.floatValue(this.x)
      const difference = DecimalFloat.subtract(a, this.floatValue(this.y)).value
      againstY = difference.isZero ? 0 : difference.negative ? -1 : 1
      againstZero = a.isZero ? 0 : a.negative ? -1 : 1
    } else {
      const a = this.signedValue(this.x)
      const b = this.signedValue(this.y)
      againstY = a === b ? 0 : a < b ? -1 : 1
      againstZero = a === 0n ? 0 : a < 0n ? -1 : 1
    }
    switch (key) {
      case 'd1': return againstY <= 0
      case 'd2': return againstZero < 0
      case 'd3': return againstY > 0
      case 'subtract': return againstZero > 0
      case 'd0': return againstY !== 0
      case 'dot': return againstZero !== 0
      case 'chs': return againstY === 0
      default: return againstZero === 0
    }
  }

  /** DSZ / ISZ: adjusts the Index register by one and reports whether it reached zero. */
  private countIndex(delta: number): boolean {
    if (this.floatMode) {
      const one = new DecimalFloat(delta < 0, 1_000_000_000, 0)
      const result = DecimalFloat.add(this.floatValue(this.indexWord()), one).value
      this.indexBits = result.word
      return result.isZero
    }
    let bits = this.indexBits
    if (delta > 0) {
      bits = (bits + 1n) & INDEX_MASK
      if (bits === 0n && this.complement === 1) bits = 1n
    } else {
      if (bits === 0n && this.complement === 1) bits = INDEX_MASK
      bits = (bits - 1n) & INDEX_MASK
    }
    this.indexBits = bits
    return bits === 0n || (this.complement === 1 && bits === INDEX_MASK)
  }

  /** The label a GTO or GSB names: a digit key, or the Index register for the I key. */
  private labelNumber(key: Key): number | null {
    const digit = keyDigit(key)
    if (digit !== null) return digit
    if (key !== 'sst') return null
    let index: number | null
    if (this.floatMode) {
      index = this.floatValue(this.indexWord()).integerPart
    } else {
      const magnitude = this.indexSignMagnitude().magnitude
      index = magnitude < 16n ? Number(magnitude) : null
    }
    if (index === null || index >= 16) throw new CalcError(4, true)
    return index
  }

  /** Searches downward from `start`, wrapping at the end of memory, for a LBL instruction. */
  private findLabel(label: number, start: number): number {
    const count = this.program.length
    for (let offset = 0; offset < count; offset++) {
      const line = ((Math.max(start, 1) - 1 + offset) % count) + 1
      const keys = this.program[line - 1]!
      if (keys.length === 3 && keys[0] === 'shiftG' && keys[1] === 'gto' && keyDigit(keys[2]!) === label) return line
    }
    throw new CalcError(4, true)
  }

  /** A program line as shown in Program mode: `001-43,22, A`. */
  private lineCells(line: number): Cell[] {
    const cells = blankCells()
    ;[...`${pad3(line)}-`].forEach((ch, i) => {
      cells[i + 1] = { char: ch, dot: false, comma: false }
    })
    if (line <= 0 || line > this.program.length) return cells

    const keys = this.program[line - 1]!
    const isRegister = keys[0] === 'sto' || keys[0] === 'rcl'
    const codes: { text: string; dotted: boolean }[] = []
    let pendingDot = false
    for (const key of keys) {
      if (key === 'dot' && isRegister) {
        pendingDot = true
      } else {
        codes.push({ text: keycode(key), dotted: pendingDot })
        pendingDot = false
      }
    }

    if (codes.length === 3) {
      const ends = [6, 8, 10]
      codes.forEach((code, i) => {
        const end = ends[i]!
        ;[...code.text].reverse().forEach((ch, offset) => {
          cells[end - offset] = { ...blankCell(), char: ch, comma: cells[end - offset]!.comma }
        })
        if (end !== 10) cells[end]!.comma = true
      })
    } else {
      let position = 10
      for (const code of [...codes].reverse()) {
        for (const ch of [...code.text].reverse()) {
          cells[position]!.char = ch
          position -= 1
        }
        if (code.dotted) cells[position]!.dot = true
        position -= 1
      }
    }
    return cells
  }
}

function popcount(v: bigint): number {
  let n = 0
  while (v) {
    n += Number(v & 1n)
    v >>= 1n
  }
  return n
}
