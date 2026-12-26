// The 12C-style keyboard: four rows of ten, with a tall ENTER (port of SN16C/HP12C/Layout12C.swift).
// Legend strings use the markup of shared/keypad.ts.

export type Key12 =
  | 'n' | 'i' | 'pv' | 'pmt' | 'fv' | 'chs' | 'd7' | 'd8' | 'd9' | 'divide'
  | 'yx' | 'recip' | 'pctT' | 'deltaPct' | 'pct' | 'eex' | 'd4' | 'd5' | 'd6' | 'multiply'
  | 'rs' | 'sst' | 'rollDown' | 'swap' | 'clx' | 'enter' | 'd1' | 'd2' | 'd3' | 'subtract'
  | 'on' | 'shiftF' | 'shiftG' | 'sto' | 'rcl' | 'd0' | 'dot' | 'sigma' | 'add'

export interface Key12Spec {
  key: Key12
  label: string
  f?: string
  g?: string
  row: number
  col: number
}

const k = (key: Key12, label: string, row: number, col: number, f?: string, g?: string): Key12Spec => ({ key, label, f, g, row, col })

export const KEYS_12C: Key12Spec[] = [
  k('n', 'n', 0, 0, 'AMORT', '12×'),
  k('i', 'i', 0, 1, 'INT', '12÷'),
  k('pv', 'PV', 0, 2, 'NPV', 'CF[0]'),
  k('pmt', 'PMT', 0, 3, 'RND', 'CF[j]'),
  k('fv', 'FV', 0, 4, 'IRR', 'N[j]'),
  k('chs', 'CHS', 0, 5, undefined, 'DATE'),
  k('d7', '7', 0, 6, undefined, 'BEG'),
  k('d8', '8', 0, 7, undefined, 'END'),
  k('d9', '9', 0, 8, undefined, 'MEM'),
  k('divide', '÷', 0, 9),

  k('yx', '{y}^{x}', 1, 0, 'PRICE', '√{x}'),
  k('recip', '1/{x}', 1, 1, 'YTM', 'e^{x}'),
  k('pctT', '%T', 1, 2, 'SL', 'LN'),
  k('deltaPct', 'Δ%', 1, 3, 'SOYD', 'FRAC'),
  k('pct', '%', 1, 4, 'DB', 'INTG'),
  k('eex', 'EEX', 1, 5, undefined, 'ΔDYS'),
  k('d4', '4', 1, 6, undefined, 'D.MY'),
  k('d5', '5', 1, 7, undefined, 'M.DY'),
  k('d6', '6', 1, 8, undefined, '{x̄}w'),
  k('multiply', '×', 1, 9),

  k('rs', 'R/S', 2, 0, 'P/R', 'PSE'),
  k('sst', 'SST', 2, 1, 'Σ', 'BST'),
  k('rollDown', 'R↓', 2, 2, 'PRGM', 'GTO'),
  k('swap', '{x}≷{y}', 2, 3, 'FIN', '{x}≤{y}'),
  k('clx', 'CL{x}', 2, 4, 'REG', '{x}=0'),
  k('enter', 'ENTER', 2, 5, 'PREFIX', 'LST{x}'),
  k('d1', '1', 2, 6, undefined, '{x̂},r'),
  k('d2', '2', 2, 7, undefined, '{ŷ},r'),
  k('d3', '3', 2, 8, undefined, 'n!'),
  k('subtract', '−', 2, 9),

  k('on', 'ON', 3, 0),
  k('shiftF', 'f', 3, 1),
  k('shiftG', 'g', 3, 2),
  k('sto', 'STO', 3, 3),
  k('rcl', 'RCL', 3, 4),
  k('d0', '0', 3, 6, undefined, '{x̄}'),
  k('dot', '•', 3, 7, undefined, '{s}'),
  k('sigma', 'Σ+', 3, 8, undefined, 'Σ−'),
  k('add', '+', 3, 9),
]

export const DIGIT_KEYS: Key12[] = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9']

/** The digit a key stands for, or null. */
export function digitOf(key: Key12): number | null {
  const i = DIGIT_KEYS.indexOf(key)
  return i < 0 ? null : i
}

export function digitKey(d: number): Key12 {
  return DIGIT_KEYS[d]!
}
