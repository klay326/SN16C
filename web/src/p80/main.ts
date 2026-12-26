import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator80, type Key80 } from '../engine80/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '80.state.v1'

const k = (key: Key80, label: string, cls: string, f?: string, name?: string): ClassicKey<Key80> => ({ key, label, cls, f, name })
const digit = (d: number) => k(`d${d}` as Key80, String(d), 'light num')

const KEYS: ClassicKey<Key80>[] = [
  k('n', 'n', 'black'), k('i', 'i', 'black', 'YTM'), k('pmt', 'PMT', 'black', 'INTR'), k('pv', 'PV', 'black', 'BOND'), k('fv', 'FV', 'black'),
  k('gold', '', 'gold', undefined, 'gold shift'), k('pct', '%', 'dark', 'Δ%', 'percent'), k('tl', 'TL', 'dark', 'COMP', 'trend line'), k('sod', 'SOD', 'dark', 'COMP', 'sum of the digits'), k('day', 'DAY', 'dark', 'DATE'),
  k('swap', 'x⇄y', 'dark', undefined, 'exchange x and y'), k('rdn', 'R↓', 'dark', undefined, 'roll down'), k('sto', 'STO', 'dark'), k('pow', 'yˣ', 'dark', '√x', 'y to the x'), k('mean', 'x̄', 'dark', '→Σ', 'mean'),
  k('save', 'SAVE ↑', 'dark enter', undefined, 'SAVE'), k('rcl', 'RCL', 'dark'), k('chs', 'CHS', 'dark'), k('clx', 'CLx', 'dark', 'CLEAR'),
  k('sub', '−', 'dark op', undefined, 'minus'), digit(7), digit(8), digit(9),
  k('add', '+', 'dark op', undefined, 'plus'), digit(4), digit(5), digit(6),
  k('mul', '×', 'dark op', undefined, 'times'), digit(1), digit(2), digit(3),
  k('div', '÷', 'dark op', undefined, 'divide'), digit(0), k('dot', '·', 'light num', undefined, 'point'), k('sigma', 'Σ+', 'light num', 'Σ−', 'sigma plus'),
]

const KEYBOARD: Record<string, Key80> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'save', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div',
  g: 'gold', n: 'n', i: 'i', p: 'pmt', v: 'pv', f: 'fv', '%': 'pct', c: 'chs', s: 'sto', r: 'rcl', x: 'swap',
  d: 'day', m: 'sigma', t: 'tl', o: 'sod', a: 'mean',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator80.fromJSON(saved) : new Calculator80()

const list = (v: number[] | number | undefined) => (v === undefined ? '—' : Array.isArray(v) ? v.map(formatNumber).join(', ') || '—' : formatNumber(v))

mountClassic<Key80>({
  model: '80',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> SAVE, <kbd>Delete</kbd> CLx, <kbd>g</kbd> gold, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>n</kbd> <kbd>i</kbd>, <kbd>p</kbd> PMT, <kbd>v</kbd> PV, <kbd>f</kbd> FV, <kbd>c</kbd> CHS, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>d</kbd> DAY, <kbd>m</kbd> Σ+, <kbd>a</kbd> x̄, <kbd>t</kbd> TL, <kbd>o</kbd> SOD, <kbd>x</kbd> x⇄y.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'STO', 'n', 'i', 'PMT', 'PV', 'FV'],
    values: () => {
      const l = calc.loaded
      return [...[calc.t, calc.z, calc.y, calc.x, calc.constant].map(formatNumber), list(l.n), list(l.i), list(l.pmt), list(l.pv), list(l.fv)]
    },
  },
  reset() {
    calc = new Calculator80()
  },
  snapshot: () => calc,
  armed: () => (calc.gold ? 'gold' : null),
})
