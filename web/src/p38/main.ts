import { mountClassic, type ClassicKey } from '../classic/mount'
import { CalculatorF, type KeyF } from '../engine3xf/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '38e.state.v1'

const k = (key: KeyF, label: string, cls: string, f?: string, g?: string, name?: string): ClassicKey<KeyF> => ({ key, label, cls, f, g, name })
const digit = (d: number, f?: string, g?: string) => k(`d${d}` as KeyF, String(d), 'light num', f, g)

const KEYS: ClassicKey<KeyF>[] = [
  k('n', 'n', 'black', 'AMORT', '12×'), k('i', 'i', 'black', 'INT', '12÷'), k('pv', 'PV', 'black', 'NPV', 'CF₀'), k('pmt', 'PMT', 'black', 'RND', 'CFⱼ'), k('fv', 'FV', 'black', 'IRR', 'Nⱼ'),
  k('sto', 'STO', 'dark', '√x', 'yˣ'), k('rcl', 'RCL', 'dark', '%T', 'eˣ'), k('pct', '%', 'dark', 'Δ%', 'LN', 'percent'), k('f', 'f', 'gold', undefined, undefined, 'gold shift'), k('g', 'g', 'blue-shift', undefined, undefined, 'blue shift'),
  k('enter', 'ENTER ↑', 'dark enter', 'PREFIX', 'LAST x', 'ENTER'), k('chs', 'CHS', 'dark', 'CL FIN', 'EEX'), k('swap', 'x⇄y', 'dark', 'CL Σ', 'R↓', 'exchange x and y'), k('clx', 'CLx', 'dark', 'CL ALL', 'CL P'),
  k('sub', '−', 'light op', 'ΔDYS', 'P/R', 'minus'), digit(7, undefined, 'GTO'), digit(8, undefined, 'BST'), digit(9, undefined, 'SST'),
  k('add', '+', 'light op', 'DATE', 'MEM', 'plus'), digit(4, undefined, 'PSE'), digit(5, undefined, 'x≤y'), digit(6, undefined, 'x=0'),
  k('mul', '×', 'light op', 'INTG', 'FRAC', 'times'), digit(1, undefined, 'ŷ,r'), digit(2, undefined, 'x̂,r'), digit(3, undefined, 'n!'),
  k('div', '÷', 'light op', '1/x', 'x̄w', 'divide'), digit(0, undefined, 'x̄'), k('dot', '·', 'light num', undefined, 's', 'point'), k('last', 'R/S', 'light num', 'Σ+', 'Σ−'),
]

const KEYBOARD: Record<string, KeyF> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '%': 'pct',
  f: 'f', g: 'g', c: 'chs', s: 'sto', r: 'rcl', x: 'swap', n: 'n', i: 'i', p: 'pv', m: 'pmt', v: 'fv', ' ': 'last',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? CalculatorF.fromJSON('38E', saved) : new CalculatorF('38E')

mountClassic<KeyF>({
  model: '38E',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>f</kbd> <kbd>g</kbd> shifts, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd> <kbd>%</kbd>, <kbd>c</kbd> CHS, <kbd>n</kbd> <kbd>i</kbd> <kbd>p</kbd> <kbd>m</kbd> <kbd>v</kbd> money keys, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x⇄y, <kbd>Space</kbd> R/S.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  modes: {
    names: ['BEGIN · D.MY', 'END · M.DY'],
    current: () => (calc.begin ? 0 : 1),
    set: (i) => calc.setSwitch(i === 0),
  },
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'LAST x', 'n', 'i', 'PV', 'PMT', 'FV', ...Array.from({ length: 10 }, (_, i) => `R${i}`)],
    values: () => {
      const c = calc.core
      return [c.t, c.z, c.y, c.x, c.lastX, c.n, c.i, c.pv, c.pmt, c.fv, ...c.registers.slice(0, 10)].map(formatNumber)
    },
  },
  info: () => `${calc.begin ? 'BEGIN' : 'END'} · FIX ${calc.core.fix}`,
  reset() {
    calc = new CalculatorF('38E')
  },
  snapshot: () => calc,
  armed: () => calc.armed,
  tick: () => calc.step(),
})
