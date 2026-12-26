import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator29, type Key29 } from '../engine29/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '29c.state.v1'
const STEPS_PER_TICK = 2

const k = (key: Key29, label: string, cls: string, f?: string, g?: string, name?: string): ClassicKey<Key29> => ({ key, label, cls, f, g, name })
const digit = (n: number, f?: string, g?: string) => k(`d${n}` as Key29, String(n), 'light num', f, g)

const KEYS: ClassicKey<Key29>[] = [
  k('sst', 'SST', 'black', 'FIX', 'BST'), k('gsb', 'GSB', 'black', 'SCI', 'RTN'), k('gto', 'GTO', 'black', 'ENG', 'LBL'), k('f', 'f', 'gold', undefined, undefined, 'gold shift'), k('g', 'g', 'blue-shift', undefined, undefined, 'blue shift'),
  k('swap', 'x⇄y', 'dark', 'x̄', '%', 'exchange x and y'), k('rdn', 'R↓', 'dark', 's', '(i)', 'roll down'), k('sto', 'STO', 'dark', undefined, 'DSZ'), k('rcl', 'RCL', 'dark', undefined, 'ISZ'), k('splus', 'Σ+', 'dark', 'Σ−', 'DEL', 'sigma plus'),
  k('enter', 'ENTER ↑', 'dark enter', 'PREFIX', undefined, 'ENTER'), k('chs', 'CHS', 'dark', 'PRGM', 'GRD'), k('eex', 'EEX', 'dark', 'REG', 'RAD'), k('clx', 'CLx', 'dark', 'CL Σ', 'DEG'),
  k('sub', '−', 'light op', 'x≤y', 'x<0', 'minus'), digit(7, 'ln', 'eˣ'), digit(8, 'log', '10ˣ'), digit(9, '→R', '→P'),
  k('add', '+', 'light op', 'x>y', 'x>0', 'plus'), digit(4, 'sin', 'sin⁻¹'), digit(5, 'cos', 'cos⁻¹'), digit(6, 'tan', 'tan⁻¹'),
  k('mul', '×', 'light op', 'x≠y', 'x≠0', 'times'), digit(1, 'INT', 'FRAC'), digit(2, '√x', 'x²'), digit(3, 'yˣ', 'ABS'),
  k('div', '÷', 'light op', 'x=y', 'x=0', 'divide'), digit(0, '→H.MS', '→H'), k('dot', '·', 'light num', 'LAST x', 'π', 'point'), k('rs', 'R/S', 'light num', 'PAUSE', '1/x'),
]

const KEYBOARD: Record<string, Key29> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div',
  f: 'f', g: 'g', c: 'chs', e: 'eex', s: 'sto', r: 'rcl', x: 'swap', t: 'gto', b: 'gsb', ' ': 'rs', ']': 'sst',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator29.fromJSON(saved) : new Calculator29()

mountClassic<Key29>({
  model: '29C',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>f</kbd> <kbd>g</kbd> shifts, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>c</kbd> CHS, <kbd>e</kbd> EEX, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x⇄y, <kbd>t</kbd> GTO, <kbd>b</kbd> GSB, <kbd>Space</kbd> R/S, <kbd>]</kbd> SST. Programs are kept in this browser.',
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
    names: ['T', 'Z', 'Y', 'X', 'LAST x', ...Array.from({ length: 30 }, (_, i) => `R${i < 10 ? i : i < 16 ? `.${i - 10}` : i}`)],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.lastX, ...calc.memory].map(formatNumber),
  },
  info: () => `${calc.angle.toUpperCase()} · ${calc.format.style.toUpperCase()} ${calc.format.places} · STEP ${calc.pc}`,
  reset() {
    calc = new Calculator29()
  },
  snapshot: () => calc,
  armed: () => calc.armed as Key29 | null,
})
