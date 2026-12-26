import { cardShelf } from '../classic/cards'
import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator67, type Key67, type Mode, type ProgramCard } from '../engine67/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '67.state.v1'
const CARDS_KEY = '67.cards.v1'
const MODES: Mode[] = ['prgm', 'run']
const TICK_MS = 40

type Card = { name: string } & ({ program: ProgramCard } | { data: number[] })

const k = (key: Key67, label: string, cls: string, f?: string, g?: string, h?: string, name?: string): ClassicKey<Key67> => ({ key, label, cls, f, g, h, name })
const digit = (d: number, f: string, g: string, h: string) => k(`d${d}` as Key67, String(d), 'light num', f, g, h)

const KEYS: ClassicKey<Key67>[] = [
  k('a', 'A', 'black top', '1/x'), k('b', 'B', 'black top', '√x'), k('c', 'C', 'black top', 'yˣ'), k('d', 'D', 'black top', 'R↓'), k('e', 'E', 'black top', 'x⇄y'),
  k('sigma', 'Σ+', 'dark', 'x̄', 's', 'Σ−', 'sigma plus'), k('gto', 'GTO', 'dark', 'GSB', 'GSBf', 'RTN', 'go to'), k('dsp', 'DSP', 'dark', 'FIX', 'SCI', 'ENG', 'display'), k('ind', '(i)', 'dark', 'RND', undefined, 'x⇄I', 'indirect'), k('sst', 'SST', 'dark', 'LBL', 'LBLf', 'BST', 'single step'),
  k('f', 'f', 'gold', undefined, undefined, undefined, 'gold shift'), k('g', 'g', 'blue-shift', undefined, undefined, undefined, 'blue shift'), k('sto', 'STO', 'dark', 'DSZ', 'DSZi', 'STI'), k('rcl', 'RCL', 'dark', 'ISZ', 'ISZi', 'RCI'), k('h', 'h', 'black', undefined, undefined, undefined, 'black shift'),
  k('enter', 'ENTER ↑', 'dark enter', 'W/DATA', 'MERGE', 'DEG', 'ENTER'), k('chs', 'CHS', 'dark', 'P⇄S', undefined, 'RAD'), k('eex', 'EEX', 'dark', 'CL REG', undefined, 'GRD'), k('clx', 'CLx', 'dark', 'CL PRGM', undefined, 'DEL'),
  k('sub', '−', 'dark op', 'x=0', 'x=y', 'SF', 'minus'), digit(7, 'LN', 'eˣ', 'x⇄y'), digit(8, 'LOG', '10ˣ', 'R↓'), digit(9, '√x', 'x²', 'R↑'),
  k('add', '+', 'dark op', 'x≠0', 'x≠y', 'CF', 'plus'), digit(4, 'SIN', 'SIN⁻¹', '1/x'), digit(5, 'COS', 'COS⁻¹', 'yˣ'), digit(6, 'TAN', 'TAN⁻¹', 'ABS'),
  k('mul', '×', 'dark op', 'x<0', 'x≤y', 'F?', 'times'), digit(1, '→R', '→P', 'PAUSE'), digit(2, 'R→D', 'D→R', 'π'), digit(3, '→H', '→H.MS', 'REG'),
  k('div', '÷', 'dark op', 'x>0', 'x>y', 'N!', 'divide'), digit(0, '%', '%CH', 'LSTx'), k('dot', '·', 'light num', 'INT', 'FRAC', 'H.MS+', 'point'), k('rs', 'R/S', 'black num', '-x-', 'STK', 'SPACE', 'run or stop'),
]

const KEYBOARD: Record<string, Key67> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', ' ': 'rs',
  a: 'a', b: 'b', c: 'c', d: 'd', e: 'e', f: 'f', g: 'g', h: 'h', s: 'sto', r: 'rcl', n: 'chs', x: 'eex', t: 'sst',
  i: 'ind', o: 'gto', p: 'dsp', m: 'sigma',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator67.fromJSON(saved) : new Calculator67()

const names = ['T', 'Z', 'Y', 'X', 'LASTx', ...Array.from({ length: 10 }, (_, i) => `R${i}`), ...Array.from({ length: 10 }, (_, i) => `S${i}`), 'A', 'B', 'C', 'D', 'E', 'I']

mountClassic<Key67>({
  model: '67',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>Space</kbd> R/S, <kbd>a</kbd>–<kbd>e</kbd> A–E, <kbd>f</kbd> <kbd>g</kbd> <kbd>h</kbd>, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>x</kbd> EEX, <kbd>n</kbd> CHS, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>o</kbd> GTO, <kbd>p</kbd> DSP, <kbd>i</kbd> (i), <kbd>m</kbd> Σ+, <kbd>t</kbd> SST.<br>W/DATA and MERGE are done with the card buttons.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  modes: {
    names: ['W/PRGM', 'RUN'],
    current: () => MODES.indexOf(calc.mode),
    set: (i) => calc.setMode(MODES[i]!),
  },
  tick: () => calc.advance(TICK_MS),
  stack: {
    names,
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.lastX, ...calc.r].map(formatNumber),
  },
  info: () =>
    `${calc.angle.toUpperCase()} · ${calc.format.style.toUpperCase()} ${calc.format.places} · step ${calc.pointer} · flags ${calc.flags.map(Number).join('')}`,
  reset() {
    calc = new Calculator67()
  },
  snapshot: () => calc,
  armed: () => calc.armed,
  extra: (refresh) =>
    cardShelf<Card>({
      storageKey: CARDS_KEY,
      saves: [
        { label: 'Save program', make: (name) => ({ name, program: calc.programCard }) },
        { label: 'Save data', make: (name) => ({ name, data: [...calc.r] }) },
      ],
      actions: (card) =>
        'data' in card
          ? [{ label: 'Load data', run: () => calc.loadData(card.data) }]
          : [
              { label: 'Load', run: () => calc.loadProgram(card.program) },
              { label: 'Merge', run: () => calc.mergeProgram(card.program) },
            ],
      refresh,
    }),
})
