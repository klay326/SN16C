import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator22, type Key22 } from '../engine22/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '22.state.v1'

const k = (key: Key22, label: string, cls: string, f?: string, name?: string): ClassicKey<Key22> => ({ key, label, cls, f, name })
const digit = (d: number) => k(`d${d}` as Key22, String(d), 'light num')

const KEYS: ClassicKey<Key22>[] = [
  k('n', 'n', 'black', '12×'), k('i', 'i', 'black', '12÷'), k('pmt', 'PMT', 'black', 'ACC'), k('pv', 'PV', 'black', 'INT'), k('fv', 'FV', 'black', 'BAL'),
  k('swap', 'x⇄y', 'dark', 'L.R.', 'exchange x and y'), k('rdn', 'R↓', 'dark', 'ŷ', 'roll down'), k('sto', 'STO', 'dark', 'x̄'), k('rcl', 'RCL', 'dark', 's'), k('shift', '', 'gold', undefined, 'gold shift'),
  k('enter', 'ENTER ↑', 'dark enter', 'RESET', 'ENTER'), k('chs', 'CHS', 'dark', '%Σ'), k('pct', '%', 'dark', 'Δ%'), k('clx', 'CLx', 'dark', 'CLEAR'),
  k('sub', '−', 'light op', 'ln', 'minus'), digit(7), digit(8), digit(9),
  k('add', '+', 'light op', 'eˣ', 'plus'), digit(4), digit(5), digit(6),
  k('mul', '×', 'light op', 'yˣ', 'times'), digit(1), digit(2), digit(3),
  k('div', '÷', 'light op', '√x', 'divide'), digit(0), k('dot', '·', 'light num', undefined, 'point'), k('splus', 'Σ+', 'light num', 'Σ−', 'sigma plus'),
]

const KEYBOARD: Record<string, Key22> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '%': 'pct',
  g: 'shift', c: 'chs', s: 'sto', r: 'rcl', x: 'swap', m: 'splus', n: 'n', i: 'i', p: 'pmt', v: 'pv', f: 'fv',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator22.fromJSON(saved) : new Calculator22()
const money = () => (['n', 'i', 'pmt', 'pv', 'fv'] as const).map((key) => (calc.entered[key] ? formatNumber(calc.money[key]) : '—'))

mountClassic<Key22>({
  model: '22',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>g</kbd> gold, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd> <kbd>%</kbd>, <kbd>n</kbd> <kbd>i</kbd>, <kbd>p</kbd> PMT, <kbd>v</kbd> PV, <kbd>f</kbd> FV, <kbd>c</kbd> CHS, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>m</kbd> Σ+, <kbd>x</kbd> x⇄y.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  modes: {
    names: ['BEGIN', 'END'],
    current: () => (calc.begin ? 0 : 1),
    set: (i) => {
      calc.begin = i === 0
    },
  },
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'n', 'i', 'PMT', 'PV', 'FV'],
    values: () => [...[calc.t, calc.z, calc.y, calc.x].map(formatNumber), ...money()],
  },
  info: () => `${calc.begin ? 'BEGIN' : 'END'} · ${calc.format.style.toUpperCase()} ${calc.format.places}`,
  reset() {
    calc = new Calculator22()
  },
  snapshot: () => calc,
  armed: () => calc.armed,
})
