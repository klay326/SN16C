import { mountClassic, type ClassicKey } from '../classic/mount'
import { CalculatorE, type Angle, type KeyE } from '../engine3xe/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '32e.state.v1'
const ANGLES: Angle[] = ['deg', 'rad', 'grd']

const k = (key: KeyE, label: string, cls: string, f?: string, g?: string, name?: string): ClassicKey<KeyE> => ({ key, label, cls, f, g, name })
const digit = (d: number, f?: string, g?: string) => k(`d${d}` as KeyE, String(d), 'light num', f, g)

const KEYS: ClassicKey<KeyE>[] = [
  k('k11', '√x', 'dark', 'FIX', 'x²', 'square root'), k('k12', '1/x', 'dark', 'SCI', 'π'), k('k13', 'yˣ', 'dark', 'ENG', 'LST x'), k('f', 'f', 'gold', undefined, undefined, 'gold shift'), k('g', 'g', 'blue-shift', undefined, undefined, 'blue shift'),
  k('k21', 'x⇄y', 'dark', 'Q', 'Q⁻¹', 'exchange x and y'), k('k22', 'R↓', 'dark', 'ŷ', 'x̂', 'roll down'), k('sto', 'STO', 'dark', 'L.R.', 'r'), k('rcl', 'RCL', 'dark', 'x̄', 's'), k('k25', 'Σ+', 'dark', 'Σ−', 'n!', 'sigma plus'),
  k('enter', 'ENTER ↑', 'dark enter', 'PREFIX', 'MANT', 'ENTER'), k('chs', 'CHS', 'dark', 'ALL', 'RAD'), k('eex', 'EEX', 'dark', 'REG', 'GRD'), k('clx', 'CLx', 'dark', 'CL Σ', 'DEG'),
  k('sub', '−', 'light op', '→in', '→mm', 'minus'), digit(7, 'SIN', 'SIN⁻¹'), digit(8, 'COS', 'COS⁻¹'), digit(9, 'TAN', 'TAN⁻¹'),
  k('add', '+', 'light op', '→°F', '→°C', 'plus'), digit(4, '→R', '→P'), digit(5, '→RAD', '→DEG'), digit(6, '→H.MS', '→H'),
  k('mul', '×', 'light op', '→lbm', '→kg', 'times'), digit(1, 'SINH', 'SINH⁻¹'), digit(2, 'COSH', 'COSH⁻¹'), digit(3, 'TANH', 'TANH⁻¹'),
  k('div', '÷', 'light op', '→gal', '→ltr', 'divide'), digit(0, 'LN', 'eˣ'), k('dot', '·', 'light num', 'LOG', '10ˣ', 'point'), k('pct', '%', 'light num', '%Σ', 'Δ%', 'percent'),
]

const KEYBOARD: Record<string, KeyE> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '%': 'pct',
  f: 'f', g: 'g', c: 'chs', e: 'eex', s: 'sto', r: 'rcl', x: 'k21',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? CalculatorE.fromJSON('32E', saved) : new CalculatorE('32E')

mountClassic<KeyE>({
  model: '32E',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>f</kbd> <kbd>g</kbd> shifts, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd> <kbd>%</kbd>, <kbd>c</kbd> CHS, <kbd>e</kbd> EEX, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x⇄y.',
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
    names: ['T', 'Z', 'Y', 'X', 'LAST x', ...Array.from({ length: 15 }, (_, i) => (i < 9 ? `R${i}` : `R.${i - 9}`))],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.lastX, ...calc.memory].map(formatNumber),
  },
  info: () => `${calc.angle.toUpperCase()} · ${calc.format.style.toUpperCase()} ${calc.format.places}`,
  reset() {
    calc = new CalculatorE('32E')
  },
  snapshot: () => calc,
  armed: () => calc.armed,
})
