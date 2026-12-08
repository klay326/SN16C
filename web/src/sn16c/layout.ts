// Key legends and grid positions of the SN-16C: 4 rows × 10 columns (port of SN16C/KeyLayout.swift).
import type { Key } from '../engine16c/calculator'
import type { KeyGroup, KeySpec } from '../shared/keypad'

const k = (key: Key, label: string, row: number, col: number, f?: string, g?: string, extra: Partial<KeySpec<Key>> = {}): KeySpec<Key> => ({
  key, label, f, g, row, col, ...extra,
})

export const KEYS: KeySpec<Key>[] = [
  k('a', 'A', 0, 0, 'SL', 'LJ'),
  k('b', 'B', 0, 1, 'SR', 'ASR'),
  k('c', 'C', 0, 2, 'RL', 'RLC'),
  k('d', 'D', 0, 3, 'RR', 'RRC'),
  k('e', 'E', 0, 4, 'RLn', 'RLC[n]'),
  k('f', 'F', 0, 5, 'RRn', 'RRC[n]'),
  k('d7', '7', 0, 6, 'MASKL', '#B'),
  k('d8', '8', 0, 7, 'MASKR', 'ABS'),
  k('d9', '9', 0, 8, 'RMD', 'DBLR'),
  k('divide', '÷', 0, 9, 'XOR', 'DBL÷'),

  k('gsb', 'GSB', 1, 0, '{x}≷({i})', 'RTN'),
  k('gto', 'GTO', 1, 1, '{x}≷|I|', 'LBL'),
  k('hex', 'HEX', 1, 2, undefined, 'DSZ'),
  k('dec', 'DEC', 1, 3, undefined, 'ISZ'),
  k('oct', 'OCT', 1, 4, undefined, '√{x}'),
  k('bin', 'BIN', 1, 5, undefined, '1/{x}'),
  k('d4', '4', 1, 6, 'SB', 'SF'),
  k('d5', '5', 1, 7, 'CB', 'CF'),
  k('d6', '6', 1, 8, 'B?', 'F?'),
  k('multiply', '×', 1, 9, 'AND', 'DBL×'),

  k('rs', 'R/S', 2, 0, '({i})', 'P/R'),
  k('sst', 'SST', 2, 1, '|I|', 'BST'),
  k('rollDown', 'R↓', 2, 2, 'PRGM', 'R↑'),
  k('swap', '{x}≷{y}', 2, 3, 'REG', 'PSE'),
  k('bsp', 'BSP', 2, 4, 'PREFIX', 'CL{x}'),
  k('enter', 'ENTER', 2, 5, 'WINDOW', 'LST{x}', { rowSpan: 2 }),
  k('d1', '1', 2, 6, "1'S", '{x}≤{y}'),
  k('d2', '2', 2, 7, "2'S", '{x}<0'),
  k('d3', '3', 2, 8, 'UNSGN', '{x}>{y}'),
  k('subtract', '−', 2, 9, 'NOT', '{x}>0'),

  k('on', 'ON', 3, 0),
  k('shiftF', 'f', 3, 1, undefined, undefined, { variant: 'f' }),
  k('shiftG', 'g', 3, 2, undefined, undefined, { variant: 'g' }),
  k('sto', 'STO', 3, 3, 'WSIZE', '<'),
  k('rcl', 'RCL', 3, 4, 'FLOAT', '>'),
  k('d0', '0', 3, 6, 'MEM', '{x}≠{y}'),
  k('dot', '•', 3, 7, 'STATUS', '{x}≠0'),
  k('chs', 'CHS', 3, 8, 'EEX', '{x}={y}'),
  k('add', '+', 3, 9, 'OR', '{x}=0'),
]

export const GROUPS: KeyGroup[] = [
  { title: 'SHOW', row: 1, firstCol: 2, lastCol: 5, hasLabelsBelow: false },
  { title: 'CLEAR', row: 2, firstCol: 2, lastCol: 4, hasLabelsBelow: true },
  { title: 'SET COMPL', row: 2, firstCol: 6, lastCol: 8, hasLabelsBelow: true },
]

/** Physical-keyboard map, as in the README: digits and A–F, Return, Delete, + - * /, and the point. */
export const KEYBOARD: Record<string, Key> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  a: 'a', b: 'b', c: 'c', d: 'd', e: 'e', f: 'f',
  Enter: 'enter', Backspace: 'bsp', Delete: 'bsp',
  '+': 'add', '-': 'subtract', '*': 'multiply', '/': 'divide', '.': 'dot',
}
