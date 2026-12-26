import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator27, type Key27 } from '../engine27/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '27.state.v1'

const k = (key: Key27, label: string, cls: string, f?: string, g?: string, name?: string): ClassicKey<Key27> => ({ key, label, cls, f, g, name })
const digit = (n: number, f?: string, g?: string) => k(`d${n}` as Key27, String(n), 'light num', f, g)

const KEYS: ClassicKey<Key27>[] = [
  k('yhat', 'ŷ', 'black', 'FIX', 'L.R.', 'linear estimate'), k('xbar', 'x̄', 'black', 'SCI', 's', 'mean'), k('pct', '%', 'black', 'ENG', 'Δ%'), k('f', 'f', 'gold', undefined, undefined, 'gold shift'), k('g', 'g', 'blue-shift', undefined, undefined, 'blue shift'),
  k('swap', 'x⇄y', 'dark', 'n', 'r', 'exchange x and y'), k('rdn', 'R↓', 'dark', 'i', 'VAR', 'roll down'), k('sto', 'STO', 'dark', 'PMT', 'N.D.'), k('rcl', 'RCL', 'dark', 'PV', 'NPV'), k('yx', 'yˣ', 'dark', 'FV', 'IRR', 'y to the x'),
  k('enter', 'ENTER ↑', 'dark enter', 'PREFIX', 'RESET', 'ENTER'), k('chs', 'CHS', 'dark', 'CL Σ', 'DEG'), k('eex', 'EEX', 'dark', 'REG', 'RAD'), k('clx', 'CLx', 'dark', 'STK', 'GRD'),
  k('sub', '−', 'light op', undefined, undefined, 'minus'), digit(7, 'ln', 'eˣ'), digit(8, 'log', '10ˣ'), digit(9, '→R', '→P'),
  k('add', '+', 'light op', undefined, undefined, 'plus'), digit(4, 'sin', 'sin⁻¹'), digit(5, 'cos', 'cos⁻¹'), digit(6, 'tan', 'tan⁻¹'),
  k('mul', '×', 'light op', undefined, undefined, 'times'), digit(1, 'H.MS+', 'H.MS−'), digit(2, '√x', 'x²'), digit(3, 'n!', '1/x'),
  k('div', '÷', 'light op', undefined, undefined, 'divide'), digit(0, '→H.MS', '→H'), k('dot', '·', 'light num', 'LAST x', 'π', 'point'), k('splus', 'Σ+', 'light num', 'Σ−', '%Σ', 'sigma plus'),
]

const KEYBOARD: Record<string, Key27> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '%': 'pct', '^': 'yx',
  f: 'f', g: 'g', c: 'chs', e: 'eex', s: 'sto', r: 'rcl', x: 'swap', m: 'splus',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator27.fromJSON(saved) : new Calculator27()
const money = () => (['n', 'i', 'pmt', 'pv', 'fv'] as const).map((key) => (calc.entered[key] ? formatNumber(calc.money[key]) : '—'))

mountClassic<Key27>({
  model: '27',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>f</kbd> <kbd>g</kbd> shifts, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd> <kbd>%</kbd> <kbd>^</kbd>, <kbd>c</kbd> CHS, <kbd>e</kbd> EEX, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x⇄y, <kbd>m</kbd> Σ+.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'n', 'i', 'PMT', 'PV', 'FV'],
    values: () => [...[calc.t, calc.z, calc.y, calc.x].map(formatNumber), ...money()],
  },
  info: () => `${calc.angle.toUpperCase()} · ${calc.format.style.toUpperCase()} ${calc.format.places}`,
  reset() {
    calc = new Calculator27()
  },
  snapshot: () => calc,
  armed: () => calc.armed as Key27 | null,
})
