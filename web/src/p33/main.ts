import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator33, type Key33 } from '../engine33/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '33e.state.v1'
const STEPS_PER_TICK = 2

const k = (key: Key33, label: string, cls: string, f?: string, g?: string, name?: string): ClassicKey<Key33> => ({ key, label, cls, f, g, name })
const digit = (n: number, f?: string, g?: string) => k(`d${n}` as Key33, String(n), 'light num', f, g)

const KEYS: ClassicKey<Key33>[] = [
  k('sst', 'SST', 'black', 'FIX', 'BST'), k('gsb', 'GSB', 'black', 'SCI', 'RTN'), k('gto', 'GTO', 'black', 'ENG', 'NOP'), k('f', 'f', 'gold', undefined, undefined, 'gold shift'), k('g', 'g', 'blue-shift', undefined, undefined, 'blue shift'),
  k('swap', 'x⇄y', 'dark', 'x̂', 'DEG', 'exchange x and y'), k('rdn', 'R↓', 'dark', 'ŷ', 'RAD', 'roll down'), k('sto', 'STO', 'dark', 'r', 'GRD'), k('rcl', 'RCL', 'dark', 'L.R.', 'x̄'), k('splus', 'Σ+', 'dark', 'Σ−', 's', 'sigma plus'),
  k('enter', 'ENTER ↑', 'dark enter', 'PREFIX', 'MANT', 'ENTER'), k('chs', 'CHS', 'dark', 'PRGM', 'INT'), k('eex', 'EEX', 'dark', 'REG', 'FRAC'), k('clx', 'CLx', 'dark', 'STK', 'ABS'),
  k('sub', '−', 'light op', 'x≤y', 'x<0', 'minus'), digit(7, 'SIN', 'SIN⁻¹'), digit(8, 'COS', 'COS⁻¹'), digit(9, 'TAN', 'TAN⁻¹'),
  k('add', '+', 'light op', 'x>y', 'x>0', 'plus'), digit(4, '→R', '→P'), digit(5, '→RAD', '→DEG'), digit(6, '→H.MS', '→H'),
  k('mul', '×', 'light op', 'x≠y', 'x≠0', 'times'), digit(1, 'LN', 'eˣ'), digit(2, 'LOG', '10ˣ'), digit(3, 'yˣ', '1/x'),
  k('div', '÷', 'light op', 'x=y', 'x=0', 'divide'), digit(0, '√x', 'x²'), k('dot', '·', 'light num', 'LST x', 'π', 'point'), k('rs', 'R/S', 'light num', 'PAUSE', '%'),
]

const KEYBOARD: Record<string, Key33> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div',
  f: 'f', g: 'g', c: 'chs', e: 'eex', s: 'sto', r: 'rcl', x: 'swap', t: 'gto', b: 'gsb', ' ': 'rs', ']': 'sst',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator33.fromJSON(saved) : new Calculator33()

mountClassic<Key33>({
  model: '33E',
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
    names: ['T', 'Z', 'Y', 'X', 'LAST x', ...Array.from({ length: 8 }, (_, i) => `R${i}`)],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.lastX, ...calc.memory].map(formatNumber),
  },
  info: () => `${calc.angle.toUpperCase()} · ${calc.format.style.toUpperCase()} ${calc.format.places} · STEP ${calc.pc}`,
  reset() {
    calc = new Calculator33()
  },
  snapshot: () => calc,
  armed: () => calc.armed as Key33 | null,
})
