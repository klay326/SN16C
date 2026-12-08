// Plain data types of the HP-41 engine (mirrors the Swift enums and structs).

export type Model41 = 'c41' | 'cv41' | 'cx41'
export const MODELS: Model41[] = ['c41', 'cv41', 'cx41']
export const MODEL_INFO: Record<Model41, { badge: string; totalRegisters: number; builtInModules: string[]; title: string }> = {
  c41: { badge: '41C', totalRegisters: 64, builtInModules: [], title: '41C — 64 registers' },
  cv41: { badge: '41CV', totalRegisters: 319, builtInModules: [], title: '41CV — 319 registers' },
  cx41: { badge: '41CX', totalRegisters: 319, builtInModules: ['Extended Functions', 'Time'], title: '41CX — extended functions' },
}

export type ErrKind = 'data' | 'alphaData' | 'nonexistent' | 'outOfRange' | 'noRoom'
const ERR_TEXT: Record<ErrKind, string> = {
  data: 'DATA ERROR',
  alphaData: 'ALPHA DATA',
  nonexistent: 'NONEXISTENT',
  outOfRange: 'OUT OF RANGE',
  noRoom: 'NO ROOM',
}

/** What the display says when a function can't run. */
export class Err41 extends Error {
  readonly kind: ErrKind
  constructor(kind: ErrKind) {
    super(ERR_TEXT[kind])
    this.kind = kind
  }
  get text(): string {
    return ERR_TEXT[this.kind]
  }
}

export type Operand =
  | { k: 'reg'; n: number }
  | { k: 'ind'; n: number }
  | { k: 'st'; s: string }
  | { k: 'indSt'; s: string }
  | { k: 'label'; l: string }

export const reg = (n: number): Operand => ({ k: 'reg', n })
export const ind = (n: number): Operand => ({ k: 'ind', n })
export const st = (s: string): Operand => ({ k: 'st', s })
export const indSt = (s: string): Operand => ({ k: 'indSt', s })
export const label = (l: string): Operand => ({ k: 'label', l })

const isNum = (ch: string) => /^\p{N}$/u.test(ch)
/** Numeric labels and single letters are "local". */
export function isLocalLabel(l: string): boolean {
  return [...l].length === 1 || [...l].every(isNum)
}

export function labelText(l: string): string {
  return isLocalLabel(l) ? l : '"' + l + '"'
}

export function operandText(op: Operand): string {
  switch (op.k) {
    case 'reg': return String(op.n).padStart(2, '0')
    case 'ind': return 'IND ' + String(op.n).padStart(2, '0')
    case 'st': return 'ST ' + op.s
    case 'indSt': return 'IND ST ' + op.s
    case 'label': return labelText(op.l)
  }
}

export interface Reg41 {
  n: number
  s: string | null
}
export const reg41 = (n = 0, s: string | null = null): Reg41 => ({ n, s })

export type ArgKind = 'none' | 'reg' | 'flag' | 'digit' | 'size' | 'label' | 'lines'

export function digitCount(kind: ArgKind): number {
  switch (kind) {
    case 'reg': case 'flag': case 'label': return 2
    case 'digit': return 1
    case 'size': case 'lines': return 3
    default: return 0
  }
}

export function argKindOf(name: string): ArgKind {
  switch (name) {
    case 'STO': case 'RCL': case 'ST+': case 'ST-': case 'ST*': case 'ST/': case 'X<>': case 'ISG': case 'DSE':
    case 'VIEW': case 'ASTO': case 'ARCL': case 'ΣREG':
      return 'reg'
    case 'SF': case 'CF': case 'FS?': case 'FS?C': case 'FC?': case 'FC?C': return 'flag'
    case 'FIX': case 'SCI': case 'ENG': case 'TONE': case 'CATALOG': return 'digit'
    case 'SIZE': return 'size'
    case 'DEL': return 'lines'
    case 'LBL': case 'GTO': case 'XEQ': case 'CLP': case 'ASN': return 'label'
    default: return 'none'
  }
}

export type DisplayFormat41 = 'fix' | 'sci' | 'eng'
export type Angle41 = 'deg' | 'rad' | 'grad'

/** One program line: a function, its operand if it takes one, and the text of a number or alpha line. */
export interface Instr41 {
  name: string
  arg: Operand | null
  text: string | null
}
export const instr = (name: string, arg: Operand | null = null, text: string | null = null): Instr41 => ({ name, arg, text })

export function listing(i: Instr41): string {
  switch (i.name) {
    case '#': return i.text ?? ''
    case '"': return '"' + (i.text ?? '')
  }
  const arg = i.arg
  if (!arg) return i.name
  if (arg.k === 'reg') {
    switch (argKindOf(i.name)) {
      case 'digit': return `${i.name} ${arg.n}`
      case 'size': case 'lines': return `${i.name} ${String(arg.n).padStart(3, '0')}`
    }
  }
  return i.name + ' ' + operandText(arg)
}

/** Program memory the line takes, in bytes. */
export function instrBytes(i: Instr41): number {
  if (i.name === '#' || i.name === '"') return [...(i.text ?? '')].length + 1
  const a = i.arg
  if (a && a.k === 'label') return isLocalLabel(a.l) ? 2 : [...a.l].length + 3
  return a === null ? 1 : 2
}

/** A function waiting for its operand: digits, IND, ST, or a label name. */
export interface Prompt41 {
  name: string
  kind: ArgKind
  digits: string
  /** 0 plain, 1 IND, 2 ST, 3 IND ST: each ‧ key press steps through them. */
  mode: number
  /** Typing a label name (after the ALPHA key). */
  naming: string | null
  /** GTO ‧ nnn: a line number. */
  lineMode: boolean
}
export const prompt41 = (name: string, kind: ArgKind): Prompt41 => ({ name, kind, digits: '', mode: 0, naming: null, lineMode: false })

export function promptText(p: Prompt41): string {
  if (p.naming !== null) return p.name + ' "' + p.naming + '_'
  const pad = '_'.repeat(Math.max(digitCount(p.kind) - p.digits.length, 0))
  if (p.lineMode) return p.name + ' .' + p.digits + '_'.repeat(3 - p.digits.length)
  switch (p.mode) {
    case 1: return p.name + ' IND ' + p.digits + pad
    case 2: return p.name + ' ST _'
    case 3: return p.name + ' IND ST _'
    default: return p.name + ' ' + p.digits + pad
  }
}

/** A CATALOG being browsed: 1 your labels, 2 module functions, 3 built-in functions. */
export interface Catalog41 {
  kind: number
  index: number
}

export interface LcdCell41 {
  ch: string
  tail: string | null
}

/** What the 41's LCD shows: twelve character cells and the annunciators. */
export interface Lcd41 {
  cells: LcdCell41[]
  user: boolean
  prgm: boolean
  alpha: boolean
  shift: boolean
  rad: boolean
  grad: boolean
  /** Flags 0 to 4, shown as numbered annunciators. */
  flags: boolean[]
}

/** Builds the cells from text: points, commas and colons ride on the cell before them. */
export function lcdCells(text: string): LcdCell41[] {
  const out: LcdCell41[] = []
  for (const ch of text) {
    const last = out[out.length - 1]
    if ('.,:'.includes(ch) && last && last.tail === null) last.tail = ch
    else out.push({ ch, tail: null })
  }
  return out.slice(0, 12)
}

export function lcdText(cells: LcdCell41[]): string {
  return cells.map((c) => c.ch + (c.tail ?? '')).join('')
}
