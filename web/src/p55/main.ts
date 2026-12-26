import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator55, type Key55, type Mode } from '../engine55/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '55.state.v1'
const MODES: Mode[] = ['timer', 'prgm', 'run']
/** Program lines run per tick, slow enough to see the display flicker as the original did. */
const LINES_PER_TICK = 4

const k = (key: Key55, label: string, cls: string, f?: string, g?: string, name?: string): ClassicKey<Key55> => ({ key, label, cls, f, g, name })
const digit = (d: number, f?: string, g?: string) => k(`d${d}` as Key55, String(d), 'light num', f, g)

const KEYS: ClassicKey<Key55>[] = [
  k('sigma', 'Σ+', 'dark', 'Σ−', undefined, 'sigma plus'), k('pow', 'yˣ', 'dark', 'sin', 'sin⁻¹', 'y to the x'), k('recip', '1/x', 'dark', 'cos', 'cos⁻¹'), k('pct', '%', 'dark', 'tan', 'tan⁻¹', 'percent'), k('bst', 'BST', 'black', undefined, undefined, 'back step'),
  k('yhat', 'ŷ', 'dark', 'L.R.', undefined, 'linear estimate'), k('swap', 'x⇄y', 'dark', 'ln', 'eˣ', 'exchange x and y'), k('roll', 'R↓', 'dark', 'log', '10ˣ', 'roll down'), k('fix', 'FIX', 'dark', 'SCI'), k('sst', 'SST', 'black', undefined, undefined, 'single step'),
  k('f', 'f', 'gold', undefined, undefined, 'gold shift'), k('g', 'g', 'blue-shift', undefined, undefined, 'blue shift'), k('sto', 'STO', 'dark', 'x̄', 's'), k('rcl', 'RCL', 'dark', 'LAST x'), k('gto', 'GTO', 'black', 'x≤y', 'x=y'),
  k('enter', 'ENTER ↑', 'dark enter', 'H.MS+', 'H.MS−', 'ENTER'), k('chs', 'CHS', 'dark', '√x', 'x²'), k('eex', 'EEX', 'dark', 'n!'), k('clx', 'CLx', 'dark', 'CLR', 'CL.R'),
  k('sub', '−', 'dark op', 'DEG', undefined, 'minus'), digit(7, 'in', 'mm'), digit(8, 'ft', 'm'), digit(9, 'gal', 'l'),
  k('add', '+', 'dark op', 'RAD', undefined, 'plus'), digit(4, 'lbm', 'kg'), digit(5, 'lbf', 'N'), digit(6, '°F', '°C'),
  k('mul', '×', 'dark op', 'GRD', undefined, 'times'), digit(1, 'H', 'H.MS'), digit(2, 'D', 'R'), digit(3, 'Btu', 'J'),
  k('div', '÷', 'dark op', undefined, undefined, 'divide'), digit(0, '→R', '→P'), k('dot', '·', 'light num', 'π', undefined, 'point'), k('rs', 'R/S', 'black num', undefined, undefined, 'run or stop'),
]

const KEYBOARD: Record<string, Key55> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '%': 'pct',
  ' ': 'rs', f: 'f', g: 'g', e: 'eex', c: 'chs', s: 'sto', r: 'rcl', x: 'swap',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator55.fromJSON(saved) : new Calculator55()

mountClassic<Key55>({
  model: '55',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>Space</kbd> R/S, <kbd>f</kbd> <kbd>g</kbd>, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd> <kbd>%</kbd>, <kbd>e</kbd> EEX, <kbd>c</kbd> CHS, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x⇄y.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  modes: {
    names: ['TIMER', 'PRGM', 'RUN'],
    current: () => MODES.indexOf(calc.mode),
    set: (i) => calc.setMode(MODES[i]!),
  },
  tick() {
    if (calc.running) {
      for (let i = 0; i < LINES_PER_TICK && calc.running; i++) calc.step()
      return true
    }
    return calc.mode === 'timer' && calc.timerRunning
  },
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'LASTx', ...Array.from({ length: 10 }, (_, i) => `R${i}`), ...Array.from({ length: 10 }, (_, i) => `R.${i}`)],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.lastX, ...calc.r].map(formatNumber),
  },
  info: () => `${calc.angle.toUpperCase()} · ${calc.format.style.toUpperCase()} ${calc.format.places} · line ${String(calc.pointer).padStart(2, '0')}`,
  reset() {
    calc = new Calculator55()
  },
  snapshot: () => calc,
  armed: () => calc.armed,
})
