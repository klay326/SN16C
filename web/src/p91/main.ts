import { mountClassic, type ClassicKey } from '../classic/mount'
import { paperTape } from '../classic/tape'
import { Calculator91, type Key91 } from '../engine91/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '91.state.v1'
const ANGLES = ['deg', 'grd', 'rad'] as const

const k = (key: Key91, label: string, cls: string, f?: string, name?: string): ClassicKey<Key91> => ({ key, label, cls, f, name })
const digit = (d: number) => k(`d${d}` as Key91, String(d), 'light num')

const KEYS: ClassicKey<Key91>[] = [
  // The left-hand block, four to a row.
  k('sqrt', '√x', 'dark quad', 'H.MS+'), k('sq', 'x²', 'dark quad', 'H.MS−'), k('pow', 'yˣ', 'dark quad', '→H.MS'), k('recip', '1/x', 'dark quad', 'H.MS→'),
  k('sin', 'SIN', 'dark quad', 'SIN⁻¹'), k('cos', 'COS', 'dark quad', 'COS⁻¹'), k('tan', 'TAN', 'dark quad', 'TAN⁻¹'), k('rect', 'P→R', 'dark quad', 's'),
  k('pct', '%', 'dark quad', 'Δ%'), k('pctsum', '%Σ', 'dark quad', 'N!'), k('yhat', 'ŷ', 'dark quad', 'L.R.'), k('polar', 'R→P', 'dark quad', 'x̄'),
  k('exp', 'eˣ', 'dark quad', '10ˣ'), k('ln', 'LN', 'dark quad', 'LOG'), k('splus', 'Σ+', 'dark quad', 'Σ−', 'sigma plus'), k('f', 'f', 'gold quad', undefined, 'gold shift'),
  // The number block, five to a row.
  k('swap', 'x⇄y', 'olive n', undefined, 'exchange x and y'), k('rdn', 'R↓', 'olive n', undefined, 'roll down'), k('rup', 'R↑', 'olive n', undefined, 'roll up'), k('print', 'PRINT x', 'olive two'),
  k('enter', 'ENTER ↑', 'olive two', 'STACK', 'ENTER'), k('chs', 'CHS', 'olive n', 'REG'), k('eex', 'EEX', 'olive n', 'Σ'), k('div', '÷', 'olive n', 'CL REG', 'divide'),
  k('sto', 'STO', 'olive n', 'π'), digit(7), digit(8), digit(9), k('mul', '×', 'olive n', 'CL Σ', 'times'),
  k('rcl', 'RCL', 'olive n', 'LAST x'), digit(4), digit(5), digit(6), k('sub', '−', 'olive n', undefined, 'minus'),
  k('clx', 'CLx', 'olive n', 'CLEAR'), digit(1), digit(2), digit(3), k('add', '+', 'olive n', undefined, 'plus'),
  k('d0', '0', 'light num two'), k('dot', '·', 'light num', 'ENG', 'point'), k('fix', 'FIX', 'light num', 'SCI'),
]

const KEYBOARD: Record<string, Key91> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div',
  f: 'f', s: 'sto', r: 'rcl', n: 'chs', e: 'eex', x: 'swap', p: 'print', q: 'sqrt', i: 'recip', y: 'pow',
}

/** Two blocks of different widths share a thirty-column grid. */
const style = document.createElement('style')
style.textContent = `
  .classic-keys { grid-template-columns: repeat(30, 1fr); }
  .classic-keys .ck { grid-column: span 5; width: calc(42 * var(--u)); margin-left: 0; justify-self: center; font-size: calc(12 * var(--u)); }
  .classic-keys .ck.n, .classic-keys .ck.num { grid-column: span 6; width: calc(50 * var(--u)); }
  .classic-keys .ck.two { grid-column: span 12; width: calc(108 * var(--u)); }
  .classic-keys .ck.quad { grid-column: span 7; width: calc(54 * var(--u)); }
  .classic-keys .ck.olive { background: #7a6c42; }
  .classic-keys .ck-legend { font-size: calc(8 * var(--u)); }
`
document.head.appendChild(style)

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator91.fromJSON(saved) : new Calculator91()

mountClassic<Key91>({
  model: '91',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>f</kbd> shift, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>n</kbd> CHS, <kbd>e</kbd> EEX, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x⇄y, <kbd>q</kbd> √x, <kbd>y</kbd> yˣ, <kbd>i</kbd> 1/x, <kbd>p</kbd> PRINT x.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  modes: {
    names: ['DEG', 'GRD', 'RAD'],
    current: () => ANGLES.indexOf(calc.angle),
    set: (i) => (calc.angle = ANGLES[i]!),
  },
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'LAST x', ...Array.from({ length: 16 }, (_, i) => (i < 10 ? `R${i}` : `R.${i - 10}`))],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.lastX, ...calc.memory.slice(0, 16)].map(formatNumber),
  },
  info: () => `${calc.angle.toUpperCase()} · ${calc.format.style.toUpperCase()} ${calc.format.places}`,
  reset() {
    calc = new Calculator91()
  },
  snapshot: () => calc,
  armed: () => calc.armed as Key91 | null,
  extra: (refresh) =>
    paperTape(
      () => calc.paper,
      () => {
        calc.paper = []
        refresh()
      },
      [{
        label: () => `Print: ${calc.printMode.toUpperCase()}`,
        run: () => {
          calc.printMode = calc.printMode === 'man' ? 'norm' : calc.printMode === 'norm' ? 'all' : 'man'
          refresh()
        },
      }],
    ),
})
