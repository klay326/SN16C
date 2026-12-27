import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator34, type Key34 } from '../engine34/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '34c.state.v1'
const STEPS_PER_TICK = 2

const key = (name: Key34, label: string, cls: string, f?: string, g?: string, h?: string, title?: string): ClassicKey<Key34> => ({ key: name, label, cls: h ? `${cls} face-blue` : cls, f, g, h, name: title })
const num = (d: number, f?: string, g?: string, h?: string) => key(`d${d}` as Key34, String(d), 'light num', f, g, h)

const KEYS: ClassicKey<Key34>[] = [
  key('a', 'A', 'black', 'FIX', 'DEG', 'DSP I'), key('b', 'B', 'black', 'SCI', 'RAD', 'RTN'), key('gsb', 'GSB', 'black', 'ENG', 'GRD', 'LBL'), key('f', 'f', 'gold', undefined, undefined, undefined, 'gold shift'), key('g', 'g', 'blue-shift', undefined, undefined, undefined, 'blue shift'),
  key('swap', 'x⇄y', 'dark', 'x⇄I', undefined, 'x⇄(i)', 'exchange x and y'), key('gto', 'GTO', 'dark', 'R↑', 'R↓', 'DEL'), key('sto', 'STO', 'dark', 'I', 'DSE', 'BST'), key('rcl', 'RCL', 'dark', '(i)', 'ISG', 'SST'), key('h', 'h', 'black', undefined, undefined, undefined, 'black shift'),
  key('enter', 'ENTER ↑', 'dark enter', 'PREFIX', 'MEM', 'MANT', 'ENTER'), key('chs', 'CHS', 'dark', 'PRGM', undefined, 'INT'), key('eex', 'EEX', 'dark', 'REG', undefined, 'FRAC'), key('clx', 'CLx', 'dark', 'CL Σ', undefined, 'ABS'),
  key('sub', '−', 'light op', 'x≤y', 'x<0', '%', 'minus'), num(7, 'SIN', 'SIN⁻¹', 'Δ%'), num(8, 'COS', 'COS⁻¹', 'x̄'), num(9, 'TAN', 'TAN⁻¹', 's'),
  key('add', '+', 'light op', 'x>y', 'x>0', 'SF', 'plus'), num(4, '→R', '→P', 'ŷ'), num(5, '→D', '→R', 'r'), num(6, '→H.MS', '→H', 'L.R.'),
  key('mul', '×', 'light op', 'x≠y', 'x≠0', 'CF', 'times'), num(1, 'LN', 'eˣ', 'x!'), num(2, 'LOG', '10ˣ', '1/x'), num(3, '√x', 'x²', 'yˣ'),
  key('div', '÷', 'light op', 'x=y', 'x=0', 'F?', 'divide'), num(0, '∫', undefined, 'LSTx'), key('dot', '·', 'light num', 'SOLVE', undefined, 'π', 'point'), key('rs', 'R/S', 'light num', 'Σ+', 'Σ−', 'PSE'),
]

const KEYBOARD: Record<string, Key34> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div',
  f: 'f', g: 'g', h: 'h', c: 'chs', e: 'eex', s: 'sto', r: 'rcl', x: 'swap', t: 'gto', b: 'gsb', a: 'a', q: 'b', ' ': 'rs',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator34.fromJSON(saved) : new Calculator34()

mountClassic<Key34>({
  model: '34C',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>f</kbd> <kbd>g</kbd> <kbd>h</kbd> shifts, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>c</kbd> CHS, <kbd>e</kbd> EEX, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x⇄y, <kbd>t</kbd> GTO, <kbd>b</kbd> GSB, <kbd>a</kbd> A, <kbd>q</kbd> B, <kbd>Space</kbd> R/S. Programs are kept in this browser.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  modes: {
    names: ['PRGM', 'RUN'],
    current: () => (calc.programMode ? 0 : 1),
    set: (i) => {
      calc.programMode = i === 0
      calc.running = false
    },
  },
  tick() {
    if (!calc.running) return false
    for (let i = 0; i < STEPS_PER_TICK && calc.running; i++) {
      calc.step()
      if (calc.pause > 0) break
    }
    return true
  },
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'LAST x', 'I', ...Array.from({ length: 20 }, (_, i) => `R${i < 10 ? i : `.${i - 10}`}`)],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.lastX, calc.index, ...calc.memory].map(formatNumber),
  },
  info: () => `${calc.angle.toUpperCase()} · ${calc.format.style.toUpperCase()} ${calc.format.places} · STEP ${calc.pc}${calc.flags.map((on, i) => (on && i < 3 ? ` · F${i}` : '')).join('')}`,
  reset() {
    calc = new Calculator34()
  },
  snapshot: () => calc,
  armed: () => calc.armed as Key34 | null,
})
