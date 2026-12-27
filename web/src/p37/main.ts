import { mountClassic, type ClassicKey } from '../classic/mount'
import { CalculatorF, type KeyF } from '../engine3xf/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '37e.state.v1'

const k = (key: KeyF, label: string, cls: string, f?: string, g?: string, name?: string): ClassicKey<KeyF> => ({ key, label, cls, f, g, name })
const digit = (d: number, f?: string, g?: string) => k(`d${d}` as KeyF, String(d), 'light num', f, g)

const KEYS: ClassicKey<KeyF>[] = [
  k('n', 'n', 'black', '12×'), k('i', 'i', 'black', '12÷'), k('pv', 'PV', 'black', '1/x'), k('pmt', 'PMT', 'black', '√x'), k('fv', 'FV', 'black', 'yˣ'),
  k('sto', 'STO', 'dark', 'eˣ'), k('rcl', 'RCL', 'dark', 'LN'), k('pct', '%', 'dark', 'Δ%', undefined, 'percent'), k('pctT', '%T', 'dark', 'PRICE', undefined, 'percent of total'), k('f', 'f', 'gold', undefined, undefined, 'gold shift'),
  k('enter', 'ENTER ↑', 'dark enter', 'AMORT', undefined, 'ENTER'), k('chs', 'CHS', 'dark', 'CL FIN'), k('swap', 'x⇄y', 'dark', 'R↓', undefined, 'exchange x and y'), k('clx', 'CLx', 'dark', 'CL ALL'),
  k('sub', '−', 'light op', 'x̄', undefined, 'minus'), digit(7), digit(8), digit(9),
  k('add', '+', 'light op', 's', undefined, 'plus'), digit(4), digit(5), digit(6),
  k('mul', '×', 'light op', 'ŷ,r', undefined, 'times'), digit(1), digit(2), digit(3),
  k('div', '÷', 'light op', 'n!', undefined, 'divide'), digit(0), k('dot', '·', 'light num', undefined, undefined, 'point'), k('last', 'Σ+', 'light num', 'Σ−', undefined, 'sigma plus'),
]

const KEYBOARD: Record<string, KeyF> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '%': 'pct',
  f: 'f', c: 'chs', s: 'sto', r: 'rcl', x: 'swap', n: 'n', i: 'i', p: 'pv', m: 'pmt', v: 'fv', ' ': 'last',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? CalculatorF.fromJSON('37E', saved) : new CalculatorF('37E')

mountClassic<KeyF>({
  model: '37E',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>f</kbd> gold shift, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd> <kbd>%</kbd>, <kbd>c</kbd> CHS, <kbd>n</kbd> <kbd>i</kbd> <kbd>p</kbd> <kbd>m</kbd> <kbd>v</kbd> money keys, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x⇄y, <kbd>Space</kbd> Σ+.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  modes: {
    names: ['BEGIN', 'END'],
    current: () => (calc.begin ? 0 : 1),
    set: (i) => calc.setSwitch(i === 0),
  },
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'LAST x', 'n', 'i', 'PV', 'PMT', 'FV', ...Array.from({ length: 7 }, (_, i) => `R${i}`)],
    values: () => {
      const c = calc.core
      return [c.t, c.z, c.y, c.x, c.lastX, c.n, c.i, c.pv, c.pmt, c.fv, ...c.registers.slice(0, 7)].map(formatNumber)
    },
  },
  info: () => `${calc.begin ? 'BEGIN' : 'END'} · FIX ${calc.core.fix}`,
  reset() {
    calc = new CalculatorF('37E')
  },
  snapshot: () => calc,
  armed: () => calc.armed,
})
