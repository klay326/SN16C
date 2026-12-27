// The 64 user flags (several are windows onto the mode settings), error numbers and constants.

import type { Calculator28 } from './calculator'
import type { Modes } from './objects'

/** Flags that are set after a memory reset. */
export const DEFAULT_FLAGS = [31, 35, 36, 45, 59]

const BASES: Modes['base'][] = ['DEC', 'BIN', 'OCT', 'HEX']
const FORMATS: Modes['format'][] = ['STD', 'SCI', 'FIX', 'ENG']

const bit = (value: number, n: number) => ((value >> n) & 1) === 1
const withBit = (value: number, n: number, on: boolean) => (on ? value | (1 << n) : value & ~(1 << n))

export function getFlag(c: Calculator28, n: number): boolean {
  const m = c.modes
  if (n >= 37 && n <= 42) return bit(m.wordSize - 1, n - 37)
  if (n === 43 || n === 44) return bit(BASES.indexOf(m.base), n === 44 ? 0 : 1)
  if (n === 48) return m.comma
  if (n === 49 || n === 50) return bit(FORMATS.indexOf(m.format), n === 50 ? 0 : 1)
  if (n >= 53 && n <= 56) return bit(m.digits, n - 53)
  if (n === 60) return c.radians
  return c.flags[n] ?? DEFAULT_FLAGS.includes(n)
}

export function putFlag(c: Calculator28, n: number, on: boolean): void {
  const m = c.modes
  if (n >= 37 && n <= 42) m.wordSize = withBit(m.wordSize - 1, n - 37, on) + 1
  else if (n === 43 || n === 44) m.base = BASES[withBit(BASES.indexOf(m.base), n === 44 ? 0 : 1, on)]!
  else if (n === 48) m.comma = on
  else if (n === 49 || n === 50) m.format = FORMATS[withBit(FORMATS.indexOf(m.format), n === 50 ? 0 : 1, on)]!
  else if (n >= 53 && n <= 56) m.digits = Math.min(11, withBit(m.digits, n - 53, on))
  else if (n === 60) c.radians = on
  else c.flags[n] = on
}

export const ERROR_NUMBERS: Record<string, number> = {
  'Insufficient Memory': 1, 'Undefined Local Name': 3, 'Improper User Function': 259, 'No Current Equation': 260,
  'Syntax Error': 262, 'Invalid PPAR': 286, 'Non-Real Result': 287, 'Unable to Isolate': 288, 'HALT Not Allowed': 289,
  'UNDO Disabled': 292, 'Command Stack Disabled': 293, 'Wrong Argument Count': 296, 'Circular Reference': 297,
  'Directory Not Allowed': 298, 'Non-Empty Directory': 299, 'Too Few Arguments': 513, 'Bad Argument Type': 514,
  'Bad Argument Value': 515, 'Undefined Name': 516, 'LAST Disabled': 517, Overflow: 771, 'Undefined Result': 772,
  'Infinite Result': 773, 'Invalid Dimension': 1281, 'Invalid ΣDAT': 1537, 'Nonexistent ΣDAT': 1538,
  'Insufficient Σ Data': 1539, 'Constant?': 2562, 'Invalid Unit String': 2817, 'Inconsistent Units': 2818,
}

export const MAXR = 9.99999999999e307

export const CONSTANT_VALUES: Record<string, number> = { π: 3.14159265359, e: 2.71828182846, MAXR, MINR: 1e-307 }
