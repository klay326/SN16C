import { mountClassic, type ClassicKey } from '../classic/mount'
import { paperTape } from '../classic/tape'
import { Calculator92, type Key92 } from '../engine92/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '92.state.v1'

const k = (key: Key92, label: string, cls: string, f?: string, g?: string, name?: string): ClassicKey<Key92> => ({ key, label, cls, f, g, name })
const digit = (d: number) => k(`d${d}` as Key92, String(d), 'light num')

const KEYS: ClassicKey<Key92>[] = [
  // The financial block, four to a row.
  k('n', 'n', 'black quad', '12×'), k('i', 'i', 'black quad', '12÷'), k('pv', 'PV', 'black quad', 'NPV'), k('fv', 'FV', 'black quad', 'IRR'),
  k('pmt', 'PMT', 'black quad', '1/x', 'RND'), k('amort', 'AMORT', 'black quad', 'P1', 'P2'), k('price', 'PRICE', 'black quad', 'ST', 'MT'), k('yield', 'YIELD', 'black quad', 'CALL', 'CPN'),
  k('clfin', 'CL FIN', 'black quad', undefined, undefined, 'clear financial'), k('sl', 'SL', 'black quad', 'LIFE', 'N1'), k('soyd', 'SOYD', 'black quad', 'BOOK', 'N2'), k('db', 'DB', 'black quad', 'SAL', 'FACT'),
  k('f', 'f', 'gold quad', undefined, undefined, 'gold shift'), k('g', 'g', 'blue-shift quad', undefined, undefined, 'blue shift'), k('yhat', 'ŷ', 'black quad', 'L.R.', 'r'), k('pctsum', '%Σ', 'black quad', 'x̄', 's'),
  // The number block, five to a row.
  k('swap', 'x⇄y', 'olive n', 'STACK', undefined, 'exchange x and y'), k('rdn', 'R↓', 'olive n', 'REG', undefined, 'roll down'), k('rup', 'R↑', 'olive n', 'RΣ', undefined, 'roll up'), k('print', 'PRINT x', 'olive two', 'FINANCE'),
  k('enter', 'ENTER ↑', 'olive two', 'LAST x', undefined, 'ENTER'), k('chs', 'CHS', 'olive n', 'EEX'), k('pct', '%', 'olive n', 'Δ%'), k('div', '÷', 'olive n', 'yˣ', undefined, 'divide'),
  k('sto', 'STO', 'olive n', 'CL REG'), digit(7), digit(8), digit(9), k('mul', '×', 'olive n', '√x', undefined, 'times'),
  k('rcl', 'RCL', 'olive n', 'CL Σ'), digit(4), digit(5), digit(6), k('sub', '−', 'olive n', 'eˣ', undefined, 'minus'),
  k('clx', 'CLx', 'olive n', 'CLEAR'), digit(1), digit(2), digit(3), k('add', '+', 'olive n', 'LN', undefined, 'plus'),
  k('d0', '0', 'light num two', 'DATE+DAYS'), k('dot', '·', 'light num', 'ΔDAYS', undefined, 'point'), k('splus', 'Σ+', 'light num', 'Σ−', undefined, 'sigma plus'),
]

const KEYBOARD: Record<string, Key92> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div',
  f: 'f', g: 'g', s: 'sto', r: 'rcl', h: 'chs', x: 'swap', p: 'print', n: 'n', i: 'i', v: 'pv', m: 'pmt', u: 'fv', '%': 'pct',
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
let calc = saved ? Calculator92.fromJSON(saved) : new Calculator92()

mountClassic<Key92>({
  model: '92',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>f</kbd> <kbd>g</kbd> shifts, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd> <kbd>%</kbd>, <kbd>h</kbd> CHS, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>n</kbd> n, <kbd>i</kbd> i, <kbd>v</kbd> PV, <kbd>m</kbd> PMT, <kbd>u</kbd> FV, <kbd>p</kbd> PRINT x.<br>Key money without signs, as on the original. <kbd>g</kbd> and a digit sets the decimals. Interest-at-maturity notes are not included.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  modes: {
    names: ['BEGIN', 'END'],
    current: () => (calc.atStart ? 0 : 1),
    set: (i) => (calc.atStart = i === 0),
  },
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'n', 'i', 'PV', 'PMT', 'FV', ...Array.from({ length: 30 }, (_, i) => (i < 10 ? `R${i}` : i < 20 ? `R.${i - 10}` : `RΣ${i - 20}`))],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.money.n, calc.money.i, calc.money.pv, calc.money.pmt, calc.money.fv, ...calc.memory].map(formatNumber),
  },
  info: () => `${calc.atStart ? 'BEGIN' : 'END'} · ${calc.actual ? '365' : '360'} day · FIX ${calc.format.places}`,
  reset() {
    calc = new Calculator92()
  },
  snapshot: () => calc,
  armed: () => calc.armed as Key92 | null,
  extra: (refresh) =>
    paperTape(
      () => calc.paper,
      () => {
        calc.paper = []
        refresh()
      },
      [
        {
          label: () => `Print: ${calc.printMode.toUpperCase()}`,
          run: () => {
            calc.printMode = calc.printMode === 'man' ? 'norm' : calc.printMode === 'norm' ? 'all' : 'man'
            refresh()
          },
        },
        {
          label: () => `Days: ${calc.actual ? '365' : '360'}`,
          run: () => {
            calc.actual = !calc.actual
            refresh()
          },
        },
      ],
    ),
})
