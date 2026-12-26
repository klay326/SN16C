import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator35, type Key35 } from '../engine35/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '35.state.v1'

const k = (key: Key35, label: string, cls: string, name?: string): ClassicKey<Key35> => ({ key, label, cls, name })
const digit = (d: number) => k(`d${d}` as Key35, String(d), 'light num')

const KEYS: ClassicKey<Key35>[] = [
  k('pow', 'xʸ', 'dark', 'x to the y'), k('log', 'log', 'dark'), k('ln', 'ln', 'dark'), k('exp', 'eˣ', 'dark', 'e to the x'), k('clr', 'CLR', 'blue'),
  k('sqrt', '√x', 'dark', 'square root'), k('arc', 'arc', 'dark'), k('sin', 'sin', 'dark'), k('cos', 'cos', 'dark'), k('tan', 'tan', 'dark'),
  k('recip', '1/x', 'dark'), k('swap', 'x⇄y', 'dark', 'exchange x and y'), k('roll', 'R↓', 'dark', 'roll down'), k('sto', 'STO', 'dark'), k('rcl', 'RCL', 'dark'),
  k('enter', 'ENTER ↑', 'blue enter', 'ENTER'), k('chs', 'CHS', 'blue'), k('eex', 'EEX', 'blue'), k('clx', 'CLx', 'blue'),
  k('sub', '−', 'blue op', 'minus'), digit(7), digit(8), digit(9),
  k('add', '+', 'blue op', 'plus'), digit(4), digit(5), digit(6),
  k('mul', '×', 'blue op', 'times'), digit(1), digit(2), digit(3),
  k('div', '÷', 'blue op', 'divide'), digit(0), k('dot', '·', 'light num', 'point'), k('pi', 'π', 'light num', 'pi'),
]

const KEYBOARD: Record<string, Key35> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', Escape: 'clr', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div',
  e: 'eex', c: 'chs', s: 'sto', r: 'rcl', p: 'pi', x: 'swap',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator35.fromJSON(saved) : new Calculator35()
let arc = false

mountClassic<Key35>({
  model: '35',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>Esc</kbd> CLR, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>e</kbd> EEX, <kbd>c</kbd> CHS, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>p</kbd> π, <kbd>x</kbd> x⇄y.',
  press(key) {
    calc.press(key)
    arc = key === 'arc' && !arc
  },
  display: () => calc.display,
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'M'],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.memory].map(formatNumber),
  },
  reset() {
    calc = new Calculator35()
    arc = false
  },
  snapshot: () => calc,
  armed: () => (arc ? 'arc' : null),
})
