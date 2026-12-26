import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator45, type Key45 } from '../engine45/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '45.state.v1'

const k = (key: Key45, label: string, cls: string, f?: string, name?: string): ClassicKey<Key45> => ({ key, label, cls, f, name })
const digit = (d: number, f?: string) => k(`d${d}` as Key45, String(d), 'light num', f)

const KEYS: ClassicKey<Key45>[] = [
  k('recip', '1/x', 'dark', 'yˣ'), k('ln', 'ln', 'dark', 'log'), k('exp', 'eˣ', 'dark', '10ˣ', 'e to the x'), k('fix', 'FIX', 'dark', 'SCI'), k('gold', '', 'gold', undefined, 'gold shift'),
  k('sq', 'x²', 'dark', '√x', 'x squared'), k('topolar', '→P', 'dark', '→R', 'to polar'), k('sin', 'SIN', 'dark', 'SIN⁻¹'), k('cos', 'COS', 'dark', 'COS⁻¹'), k('tan', 'TAN', 'dark', 'TAN⁻¹'),
  k('swap', 'x⇄y', 'blue', 'n!', 'exchange x and y'), k('roll', 'R↓', 'blue', 'x̄, s', 'roll down'), k('sto', 'STO', 'blue', '→D.MS'), k('rcl', 'RCL', 'blue', 'D.MS→'), k('pct', '%', 'dark', 'Δ%', 'percent'),
  k('enter', 'ENTER ↑', 'blue enter', 'DEG', 'ENTER'), k('chs', 'CHS', 'blue', 'RAD'), k('eex', 'EEX', 'blue', 'GRD'), k('clx', 'CLx', 'blue', 'CLEAR'),
  k('sub', '−', 'blue op', undefined, 'minus'), digit(7, 'cm/in'), digit(8, 'kg/lb'), digit(9, 'ltr/gal'),
  k('add', '+', 'blue op', undefined, 'plus'), digit(4), digit(5), digit(6),
  k('mul', '×', 'blue op', undefined, 'times'), digit(1), digit(2), digit(3),
  k('div', '÷', 'blue op', undefined, 'divide'), digit(0, 'LAST x'), k('dot', '·', 'light num', 'π', 'point'), k('sigma', 'Σ+', 'light num', 'Σ−', 'sigma plus'),
]

const KEYBOARD: Record<string, Key45> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '%': 'pct',
  f: 'gold', e: 'eex', c: 'chs', s: 'sto', r: 'rcl', x: 'swap',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator45.fromJSON(saved) : new Calculator45()

mountClassic<Key45>({
  model: '45',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>f</kbd> gold shift, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd> <kbd>%</kbd>, <kbd>e</kbd> EEX, <kbd>c</kbd> CHS, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x⇄y.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'LASTx', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9'],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.lastX, ...calc.r.slice(1)].map(formatNumber),
  },
  info: () => `${calc.angle.toUpperCase()} · ${calc.format.style.toUpperCase()} ${calc.format.places}`,
  reset() {
    calc = new Calculator45()
  },
  snapshot: () => calc,
  armed: () => calc.armed,
})
