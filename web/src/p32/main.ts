import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator32, KEYS, LETTERS, type Key32 } from '../engine32/calculator'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '32s.state.v1'

const key = (k: Key32, label: string, cls: string, f?: string, name?: string): ClassicKey<Key32> => {
  const letter = LETTERS[k]
  return { key: k, label, cls: letter ? `${cls} has-h` : cls, f, h: letter, name }
}
const top = (k: Key32, label: string, f?: string, name?: string) => key(k, label, 'dark six', f, name)
const digit = (d: number, f?: string) => key(`d${d}` as Key32, String(d), 'light num five', f)

const FACE: ClassicKey<Key32>[] = [
  top('sqrt', '√x', 'x²'), top('exp', 'eˣ', '10ˣ'), top('ln', 'LN', 'LOG'), top('pow', 'yˣ', '%'), top('recip', '1/x', '%CHG'), top('sum', 'Σ+', 'Σ−', 'sigma plus'),
  top('sto', 'STO', 'CMPLX'), top('rcl', 'RCL', 'π'), top('rdn', 'R↓', 'HYP', 'roll down'), top('sin', 'SIN', 'ASIN'), top('cos', 'COS', 'ACOS'), top('tan', 'TAN', 'ATAN'),
  key('enter', 'ENTER', 'dark two', 'LAST x'), key('swap', 'x⇄y', 'dark six', 'PARTS', 'exchange x and y'), key('chs', '+/−', 'dark six', 'MODES', 'change sign'), key('e', 'E', 'dark six', 'DISP'), key('back', '←', 'dark six', 'CLEAR', 'backspace'),
  key('xeq', 'XEQ', 'dark five', 'GTO'), digit(7, 'P↔R'), digit(8, 'H↔HMS'), digit(9, 'D↔RAD'), key('div', '÷', 'light five', 'BASE', 'divide'),
  key('down', '▼', 'dark five', '▲', 'down'), digit(4, 'LBL/RTN'), digit(5, 'LOOP'), digit(6, 'FLAGS'), key('mul', '×', 'light five', 'TESTS', 'times'),
  key('shift', ' ', 'gold five', undefined, 'shift'), digit(1, 'SOLVE/∫'), digit(2, 'STAT'), digit(3, 'PROB'), key('sub', '−', 'light five', 'MEM', 'minus'),
  key('c', 'C', 'dark five', 'OFF'), digit(0, 'INPUT'), key('dot', '·', 'light num five', 'SHOW', 'point'), key('rs', 'R/S', 'light five', 'PRGM', 'run or stop'), key('add', '+', 'light five', 'VIEW', 'plus'),
]

const KEYBOARD: Record<string, Key32> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'back', Escape: 'c', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', ' ': 'rs',
  ArrowDown: 'down', Shift: 'shift',
  // Letters follow the letters printed on the keys.
  ...(Object.fromEntries(KEYS.flatMap((k) => (/^[A-Z]$/.test(LETTERS[k] ?? '') ? [[LETTERS[k]!.toLowerCase(), k]] : []))) as Record<string, Key32>),
}

const style = document.createElement('style')
style.textContent = `
  .classic-keys { grid-template-columns: repeat(30, 1fr); }
  .classic-keys .ck { justify-self: center; margin-left: 0; font-size: calc(13 * var(--u)); }
  .classic-keys .ck.six { grid-column: span 5; width: calc(42 * var(--u)); }
  .classic-keys .ck.five { grid-column: span 6; width: calc(50 * var(--u)); }
  .classic-keys .ck.two { grid-column: span 10; width: calc(92 * var(--u)); }
  .classic-keys .ck.num { font-size: calc(17 * var(--u)); }
  .classic-keys .ck-legend { font-size: calc(9 * var(--u)); }
  .classic-window.own-screen { background: #a9b49a; line-height: 1.2; padding: calc(8 * var(--u)) calc(10 * var(--u)); }
  .lcd32 { color: #1b2216; font-family: ui-monospace, Menlo, monospace; }
  .lcd32 .notes { height: calc(12 * var(--u)); font-size: calc(9 * var(--u)); display: flex; gap: calc(10 * var(--u)); }
  .lcd32 .main { height: calc(30 * var(--u)); font-size: calc(21 * var(--u)); font-weight: 700; text-align: right; white-space: pre; overflow: hidden; }
  .lcd32 .menu { height: calc(14 * var(--u)); display: grid; grid-template-columns: repeat(6, 1fr); font-size: calc(10 * var(--u)); font-weight: 700; text-align: center; }
`
document.head.appendChild(style)

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator32.fromJSON(saved) : new Calculator32()

const screen = document.createElement('div')
screen.className = 'lcd32'
screen.setAttribute('role', 'status')
const row = (cls: string) => screen.appendChild(Object.assign(document.createElement('div'), { className: cls }))
const notes = row('notes')
const main = row('main')
const menu = row('menu')

mountClassic<Key32>({
  model: '32S',
  storageKey: STORAGE_KEY,
  keys: FACE,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> ←, <kbd>Esc</kbd> C, <kbd>Shift</kbd> the shift key, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>Space</kbd> R/S, <kbd>↓</kbd> ▼; letter keys press the key with that letter. Menu choices are the top row of keys.',
  press: (k) => calc.press(k),
  screen: {
    el: screen,
    render() {
      notes.replaceChildren(...calc.annunciators.map((a) => Object.assign(document.createElement('span'), { textContent: a })))
      const text = calc.text
      main.textContent = text.length > 18 ? `…${text.slice(-17)}` : text
      menu.replaceChildren(...(calc.menu?.items ?? []).map((i) => Object.assign(document.createElement('span'), { textContent: i.label })))
    },
  },
  display: () => ({ mantissa: calc.text, exponent: '', blinking: false }),
  tick: () => calc.step(),
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'LAST x', ...Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)), 'i'],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.lastX, ...Array.from({ length: 26 }, (_, i) => calc.vars[String.fromCharCode(65 + i)] ?? 0), calc.vars.i ?? 0].map((v) => calc.show(v)),
  },
  info: () => `${calc.angle} · ${calc.format.style}${calc.format.style === 'ALL' ? '' : ` ${calc.format.digits}`} · line ${calc.pc}`,
  reset() {
    calc = new Calculator32()
  },
  snapshot: () => calc,
  armed: () => calc.armed,
})
