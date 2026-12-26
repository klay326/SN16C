import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator21, type Angle, type Key21 } from '../engine21/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '21.state.v1'
const ANGLES: Angle[] = ['deg', 'rad']

/** The blue function is printed on the face of the key itself. */
const k = (key: Key21, label: string, cls: string, h?: string, name?: string): ClassicKey<Key21> => ({ key, label, cls: h ? `${cls} face-blue` : cls, h, name })
const digit = (d: number) => k(`d${d}` as Key21, String(d), 'light num')

const KEYS: ClassicKey<Key21>[] = [
  k('recip', '1/x', 'dark', 'yˣ'), k('sin', 'SIN', 'dark', 'SIN⁻¹'), k('cos', 'COS', 'dark', 'COS⁻¹'), k('tan', 'TAN', 'dark', 'TAN⁻¹'), k('shift', '', 'blue-shift', undefined, 'blue shift'),
  k('swap', 'x⇄y', 'dark', '→R', 'exchange x and y'), k('rdn', 'R↓', 'dark', '→P', 'roll down'), k('exp', 'eˣ', 'dark', 'LN', 'e to the x'), k('sto', 'STO', 'dark', 'LOG'), k('rcl', 'RCL', 'dark', '10ˣ'),
  k('enter', 'ENTER ↑', 'dark enter', undefined, 'ENTER'), k('chs', 'CHS', 'dark', '√x'), k('eex', 'EEX', 'dark', 'π'), k('clx', 'CLx', 'dark', 'CLR'),
  k('sub', '−', 'light op', 'M−', 'minus'), digit(7), digit(8), digit(9),
  k('add', '+', 'light op', 'M+', 'plus'), digit(4), digit(5), digit(6),
  k('mul', '×', 'light op', 'M×', 'times'), digit(1), digit(2), digit(3),
  k('div', '÷', 'light op', 'M÷', 'divide'), digit(0), k('dot', '·', 'light num', undefined, 'point'), k('dsp', 'DSP', 'light num', undefined, 'display'),
]

const KEYBOARD: Record<string, Key21> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div',
  f: 'shift', c: 'chs', e: 'eex', s: 'sto', r: 'rcl', x: 'swap', d: 'dsp', i: 'recip',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator21.fromJSON(saved) : new Calculator21()

mountClassic<Key21>({
  model: '21',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>f</kbd> blue shift, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>c</kbd> CHS, <kbd>e</kbd> EEX, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x⇄y, <kbd>i</kbd> 1/x, <kbd>d</kbd> DSP.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  modes: {
    names: ['DEG', 'RAD'],
    current: () => ANGLES.indexOf(calc.angle),
    set: (i) => {
      calc.angle = ANGLES[i]!
    },
  },
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'M'],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.memory].map(formatNumber),
  },
  info: () => `${calc.angle.toUpperCase()} · ${calc.format.style.toUpperCase()} ${calc.format.places}`,
  reset() {
    calc = new Calculator21()
  },
  snapshot: () => calc,
  armed: () => calc.armed,
})
