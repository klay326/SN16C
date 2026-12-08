// Page layout of the SN-12C: key specs from the engine's own layout table, plus the PC keyboard map.
import { KEYS_12C, type Key12 } from '../engine12c/layout'
import type { KeyGroup, KeySpec } from '../shared/keypad'

export const KEYS: KeySpec<Key12>[] = KEYS_12C.map((s) => ({
  key: s.key,
  label: s.label,
  f: s.f,
  g: s.g,
  row: s.row,
  col: s.col,
  rowSpan: s.key === 'enter' ? 2 : undefined,
  variant: s.key === 'shiftF' ? 'f' : s.key === 'shiftG' ? 'g' : undefined,
}))

export const GROUPS: KeyGroup[] = [{ title: 'CLEAR', row: 2, firstCol: 1, lastCol: 5, hasLabelsBelow: true }]

/** Port of the key shortcuts in View12C.swift, plus a few PC conveniences. */
export const KEYBOARD: Record<string, Key12> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', '+': 'add', '-': 'subtract', '*': 'multiply', '/': 'divide', '%': 'pct',
  f: 'shiftF', g: 'shiftG', n: 'n', i: 'i', v: 'pv', p: 'pmt', u: 'fv', c: 'chs', e: 'eex',
  s: 'sto', r: 'rcl', x: 'swap',
  Enter: 'enter', Backspace: 'clx', Delete: 'clx', ' ': 'rs',
}
