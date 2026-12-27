import { mountClassic, type ClassicKey } from '../classic/mount'
import { KEYS } from '../engine32/calculator'
import { Calculator32SII, LETTERS, type Key32SII } from '../engine32sii/calculator'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '32sii.state.v1'

const key = (k: Key32SII, label: string, cls: string, f?: string, g?: string, name?: string): ClassicKey<Key32SII> => {
  const letter = LETTERS[k as keyof typeof LETTERS]
  return { key: k, label, cls: letter ? `${cls} has-h` : cls, f, g, h: letter, name }
}
const top = (k: Key32SII, label: string, f?: string, g?: string, name?: string) => key(k, label, 'dark six', f, g, name)
const digit = (d: number, f?: string, g?: string) => key(`d${d}` as Key32SII, String(d), 'light num five', f, g)

const FACE: ClassicKey<Key32SII>[] = [
  top('sqrt', '√x', 'x²', 'PARTS'), top('exp', 'eˣ', '10ˣ', 'PROB'), top('ln', 'LN', 'LOG', 'L.R.'), top('pow', 'yˣ', 'ˣ√y', 'x̄,ȳ'), top('recip', '1/x', 'x!', 's,σ'), top('sum', 'Σ+', 'Σ−', 'SUMS', 'sigma plus'),
  top('sto', 'STO', 'CMPLX', 'EQN'), top('rcl', 'RCL', 'RND'), top('rdn', 'R↓', 'HYP', 'R↑', 'roll down'), top('sin', 'SIN', 'ASIN', 'π'), top('cos', 'COS', 'ACOS', '%'), top('tan', 'TAN', 'ATAN', '%CHG'),
  key('enter', 'ENTER', 'dark two', 'LAST x', 'SHOW'), top('swap', 'x⇄y', 'MEM', 'x⇄', 'exchange x and y'), top('chs', '+/−', 'MODES', '(', 'change sign'), top('e', 'E', 'DISP', ')'), top('back', '←', 'CLEAR', '=', 'backspace'),
  key('xeq', 'XEQ', 'dark five', 'GTO', 'FN='), digit(7, '▼', 'SOLVE'), digit(8, '▲', '∫'), digit(9, 'ISG', 'DSE'), key('div', '÷', 'light five', 'x?y', 'x?0', 'divide'),
  key('lshift', '◄', 'gold five', undefined, undefined, 'left shift'), digit(4, '▸θ,r', '▸y,x'), digit(5, '▸HR', '▸HMS'), digit(6, '▸DEG', '▸RAD'), key('mul', '×', 'light five', 'BASE', 'FLAGS', 'times'),
  key('rshift', '►', 'blue-shift five', undefined, undefined, 'right shift'), digit(1, '▸kg', '▸lb'), digit(2, '▸°C', '▸°F'), digit(3, '▸cm', '▸in'), key('sub', '−', 'light five', '▸l', '▸gal', 'minus'),
  key('c', 'C', 'dark five', 'OFF'), digit(0, 'INPUT', 'VIEW'), key('dot', '·', 'light num five', 'FDISP', '/c', 'point'), key('rs', 'R/S', 'light five', 'PRGM', 'PSE', 'run or stop'), key('add', '+', 'light five', 'LBL', 'RTN', 'plus'),
]

const KEYBOARD: Record<string, Key32SII> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'back', Escape: 'c', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', ' ': 'rs',
  Shift: 'lshift', '\\': 'rshift',
  // Letters follow the letters printed on the keys.
  ...(Object.fromEntries(KEYS.flatMap((k) => (/^[A-Z]$/.test(LETTERS[k] ?? '') ? [[LETTERS[k]!.toLowerCase(), k]] : []))) as Record<string, Key32SII>),
}

const style = document.createElement('style')
style.textContent = `
  .classic-keys { grid-template-columns: repeat(30, 1fr); }
  .classic-keys .ck { justify-self: center; margin-left: 0; font-size: calc(13 * var(--u)); }
  .classic-keys .ck.six { grid-column: span 5; width: calc(42 * var(--u)); }
  .classic-keys .ck.five { grid-column: span 6; width: calc(50 * var(--u)); }
  .classic-keys .ck.two { grid-column: span 10; width: calc(92 * var(--u)); }
  .classic-keys .ck.num { font-size: calc(17 * var(--u)); }
  .classic-keys .ck-legend { font-size: calc(8 * var(--u)); gap: calc(2 * var(--u)); }
  .classic-window.own-screen { background: #a9b49a; line-height: 1.2; padding: calc(8 * var(--u)) calc(10 * var(--u)); }
  .lcd32 { color: #1b2216; font-family: ui-monospace, Menlo, monospace; }
  .lcd32 .notes { height: calc(12 * var(--u)); font-size: calc(9 * var(--u)); display: flex; gap: calc(10 * var(--u)); }
  .lcd32 .main { height: calc(30 * var(--u)); font-size: calc(21 * var(--u)); font-weight: 700; text-align: right; white-space: pre; overflow: hidden; }
  .lcd32 .menu { height: calc(14 * var(--u)); display: grid; grid-template-columns: repeat(6, 1fr); font-size: calc(10 * var(--u)); font-weight: 700; text-align: center; }
`
document.head.appendChild(style)

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator32SII.restore(saved) : new Calculator32SII()

const screen = document.createElement('div')
screen.className = 'lcd32'
screen.setAttribute('role', 'status')
const row = (cls: string) => screen.appendChild(Object.assign(document.createElement('div'), { className: cls }))
const notes = row('notes')
const main = row('main')
const menu = row('menu')

mountClassic<Key32SII>({
  model: '32SII',
  storageKey: STORAGE_KEY,
  keys: FACE,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> ←, <kbd>Esc</kbd> C, <kbd>Shift</kbd> and <kbd>\\</kbd> the two shift keys, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>Space</kbd> R/S; letter keys press the key with that letter. Menu choices are the top row of keys.',
  press: (k) => calc.pressKey(k),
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
    calc = new Calculator32SII()
  },
  snapshot: () => calc,
  armed: () => calc.armedKey,
})
