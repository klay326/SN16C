import { mountClassic, type ClassicKey } from '../classic/mount'
import { CalculatorE, type Angle, type KeyE } from '../engine3xe/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '31e.state.v1'
const ANGLES: Angle[] = ['deg', 'rad', 'grd']

const k = (key: KeyE, label: string, cls: string, f?: string, g?: string, name?: string): ClassicKey<KeyE> => ({ key, label, cls, f, g, name })
const digit = (d: number, f?: string, g?: string) => k(`d${d}` as KeyE, String(d), 'light num', f, g)

const KEYS: ClassicKey<KeyE>[] = [
  k('k11', '√x', 'dark', 'FIX', undefined, 'square root'), k('k12', '1/x', 'dark', 'SCI'), k('k13', 'yˣ', 'dark', 'π'), k('k14', 'eˣ', 'dark', '10ˣ'), k('k15', 'LN', 'dark', 'LOG'),
  k('k21', 'x⇄y', 'dark', 'DEG', undefined, 'exchange x and y'), k('k22', 'R↓', 'dark', 'RAD', undefined, 'roll down'), k('sto', 'STO', 'dark', 'GRD'), k('rcl', 'RCL', 'dark', 'LST x'), k('f', 'f', 'gold', undefined, undefined, 'gold shift'),
  k('enter', 'ENTER ↑', 'dark enter', 'MANT', undefined, 'ENTER'), k('chs', 'CHS', 'dark', 'CL ALL'), k('eex', 'EEX', 'dark', 'REG'), k('clx', 'CLx', 'dark', 'STK'),
  k('sub', '−', 'light op', '→R', undefined, 'minus'), digit(7, 'SIN'), digit(8, 'COS'), digit(9, 'TAN'),
  k('add', '+', 'light op', '→P', undefined, 'plus'), digit(4, 'SIN⁻¹'), digit(5, 'COS⁻¹'), digit(6, 'TAN⁻¹'),
  k('mul', '×', 'light op', '→DEG', undefined, 'times'), digit(1, '→in'), digit(2, '→°F'), digit(3, '→lbm'),
  k('div', '÷', 'light op', '→RAD', undefined, 'divide'), digit(0, '→mm'), k('dot', '·', 'light num', '→°C', undefined, 'point'), k('pct', '%', 'light num', '→kg', undefined, 'percent'),
]

const KEYBOARD: Record<string, KeyE> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '%': 'pct',
  f: 'f', c: 'chs', e: 'eex', s: 'sto', r: 'rcl', x: 'k21',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? CalculatorE.fromJSON('31E', saved) : new CalculatorE('31E')

mountClassic<KeyE>({
  model: '31E',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>f</kbd> gold shift, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd> <kbd>%</kbd>, <kbd>c</kbd> CHS, <kbd>e</kbd> EEX, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x⇄y.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  modes: {
    names: ['DEG', 'RAD', 'GRD'],
    current: () => ANGLES.indexOf(calc.angle),
    set: (i) => {
      calc.angle = ANGLES[i]!
    },
  },
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'LAST x', ...['R0', 'R1', 'R2', 'R3']],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.lastX, ...calc.memory].map(formatNumber),
  },
  info: () => `${calc.angle.toUpperCase()} · ${calc.format.style.toUpperCase()} ${calc.format.places}`,
  reset() {
    calc = new CalculatorE('31E')
  },
  snapshot: () => calc,
  armed: () => calc.armed,
})
