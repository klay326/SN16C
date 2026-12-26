import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator70, type Key70 } from '../engine70/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '70.state.v1'

const k = (key: Key70, label: string, cls: string, name?: string): ClassicKey<Key70> => ({ key, label, cls, name })
const digit = (d: number) => k(`d${d}` as Key70, String(d), 'light num')

const KEYS: ClassicKey<Key70>[] = [
  k('n', 'n', 'black top'), k('i', 'i', 'black top'), k('pmt', 'PMT', 'black top'), k('pv', 'PV', 'black top'), k('fv', 'FV', 'black top'),
  k('int', 'INT', 'dark', 'simple interest'), k('pct', '%', 'dark', 'percent'), k('dpct', 'Δ%', 'dark', 'percent difference'), k('pow', 'yˣ', 'dark', 'y to the x'), k('clr', 'CLR', 'gold', 'clear'),
  k('swap', 'x⇄y', 'dark', 'exchange x and y'), k('rdn', 'R↓', 'dark', 'roll down'), k('sto', 'STO', 'dark'), k('k', 'K', 'dark'), k('dsp', 'DSP', 'dark', 'display'),
  k('enter', 'ENTER ↑', 'gold enter', 'ENTER'), k('chs', 'CHS', 'gold'), k('m', 'M', 'dark'), k('mplus', 'M+', 'dark', 'M plus'),
  k('sub', '−', 'gold op', 'minus'), digit(7), digit(8), digit(9),
  k('add', '+', 'gold op', 'plus'), digit(4), digit(5), digit(6),
  k('mul', '×', 'gold op', 'times'), digit(1), digit(2), digit(3),
  k('div', '÷', 'gold op', 'divide'), digit(0), k('dot', '·', 'light num', 'point'), k('clx', 'CLx', 'light num'),
]

const KEYBOARD: Record<string, Key70> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', Escape: 'clr', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div',
  n: 'n', i: 'i', p: 'pmt', v: 'pv', f: 'fv', t: 'int', '%': 'pct', c: 'chs', s: 'sto', k: 'k', m: 'm', d: 'dsp', x: 'swap',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator70.fromJSON(saved) : new Calculator70()

mountClassic<Key70>({
  model: '70',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>Esc</kbd> CLR, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>n</kbd> <kbd>i</kbd>, <kbd>p</kbd> PMT, <kbd>v</kbd> PV, <kbd>f</kbd> FV, <kbd>t</kbd> INT, <kbd>c</kbd> CHS, <kbd>s</kbd> STO, <kbd>k</kbd> K, <kbd>m</kbd> M, <kbd>d</kbd> DSP, <kbd>x</kbd> x⇄y.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'M', 'K', 'n', 'i', 'PMT', 'PV', 'FV'],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.m, calc.k, calc.money.n, calc.money.i, calc.money.pmt, calc.money.pv, calc.money.fv].map(formatNumber),
  },
  reset() {
    calc = new Calculator70()
  },
  snapshot: () => calc,
  armed: () => calc.armed,
})
