import { cardShelf } from '../classic/cards'
import { mountClassic, type ClassicKey } from '../classic/mount'
import type { Mode, ProgramCard } from '../engine67/calculator'
import { Calculator97, type Key97 } from '../engine97/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '97.state.v1'
const CARDS_KEY = '97.cards.v1'
const MODES: Mode[] = ['prgm', 'run']
const TICK_MS = 40

type Card = { name: string } & ({ program: ProgramCard } | { data: number[] })

const k = (key: Key97, label: string, cls: string, f?: string, name?: string): ClassicKey<Key97> => ({ key, label, cls, f, name })
const digit = (d: number, f?: string) => k(`d${d}` as Key97, String(d), 'light num', f)

const KEYS: ClassicKey<Key97>[] = [
  // The left-hand block, six to a row.
  k('a', 'A', 'black', 'a'), k('b', 'B', 'black', 'b'), k('c', 'C', 'black', 'c'), k('d', 'D', 'black', 'd'), k('e', 'E', 'black', 'e'), k('f', 'f', 'gold', undefined, 'gold shift'),
  k('lbl', 'LBL', 'dark', 'STF'), k('gto', 'GTO', 'dark', 'CLF'), k('gsb', 'GSB', 'dark', 'F?'), k('rtn', 'RTN', 'dark', 'RND'), k('bst', 'BST', 'dark', 'DSZ'), k('sst', 'SST', 'dark', 'ISZ'),
  k('pow', 'yˣ', 'dark', 'ABS'), k('ln', 'LN', 'dark', 'LOG'), k('exp', 'eˣ', 'dark', '10ˣ'), k('polar', '→P', 'dark', 'INT'), k('sto', 'STO', 'dark', '→H.MS'), k('rcl', 'RCL', 'dark', 'H.MS→'),
  k('sin', 'SIN', 'dark', 'SIN⁻¹'), k('cos', 'COS', 'dark', 'COS⁻¹'), k('tan', 'TAN', 'dark', 'TAN⁻¹'), k('rect', '→R', 'dark', 'FRAC'), k('ind', '(i)', 'dark', 'D→R'), k('i', 'I', 'dark', 'R→D'),
  k('rs', 'R/S', 'dark', 'PAUSE', 'run or stop'), k('recip', '1/x', 'dark', 'N!'), k('sq', 'x²', 'dark', 'x̄'), k('sqrt', '√x', 'dark', 's'), k('pct', '%', 'dark', '%CH'), k('sigma', 'Σ+', 'dark', 'Σ−', 'sigma plus'),
  // The number block, five to a row.
  k('fix', 'FIX', 'olive n', 'SPACE'), k('sci', 'SCI', 'olive n', 'PRGM'), k('eng', 'ENG', 'olive n', 'REG'), k('print', 'PRINT x', 'olive two', 'STACK'),
  k('enter', 'ENTER ↑', 'olive two', 'DEG', 'ENTER'), k('chs', 'CHS', 'olive n', 'RAD'), k('eex', 'EEX', 'olive n', 'GRD'), k('div', '÷', 'olive n', 'π', 'divide'),
  k('rdn', 'R↓', 'olive n', 'R↑', 'roll down'), digit(7, 'x≠y'), digit(8, 'x=y'), digit(9, 'x>y'), k('mul', '×', 'olive n', 'x≤y', 'times'),
  k('swap', 'x⇄y', 'olive n', 'x⇄I', 'exchange x and y'), digit(4, 'x≠0'), digit(5, 'x=0'), digit(6, 'x>0'), k('sub', '−', 'olive n', 'x<0', 'minus'),
  k('clx', 'CLx', 'olive n', 'P⇄S'), digit(1, 'DEL'), digit(2, 'CL REG'), digit(3, 'CL PRGM'), k('add', '+', 'olive n', 'H.MS+', 'plus'),
  k('d0', '0', 'light num two'), k('dot', '·', 'light num', undefined, 'point'), k('dsp', 'DSP', 'light num', 'LAST x', 'display'),
]

/** Two blocks of different widths share a thirty-column grid. */
const style = document.createElement('style')
style.textContent = `
  .classic-keys { grid-template-columns: repeat(30, 1fr); }
  .classic-keys .ck { grid-column: span 5; width: calc(42 * var(--u)); margin-left: 0; justify-self: center; font-size: calc(12 * var(--u)); }
  .classic-keys .ck.n, .classic-keys .ck.num { grid-column: span 6; width: calc(50 * var(--u)); }
  .classic-keys .ck.two { grid-column: span 12; width: calc(108 * var(--u)); }
  .classic-keys .ck.olive { background: #7a6c42; }
  .classic-keys .ck-legend { font-size: calc(8 * var(--u)); }
  .tape { max-width: 22rem; margin: 1rem auto; padding: 0.75rem; background: #f4f1e6; color: #24324a; border-radius: 4px; font: 0.8rem/1.4 ui-monospace, monospace; }
  .tape pre { margin: 0.5rem 0 0; max-height: 16rem; overflow: auto; white-space: pre; }
`
document.head.appendChild(style)

/** The printer's paper. */
function printer(refresh: () => void): HTMLElement {
  const box = document.createElement('section')
  box.className = 'tape'
  const tear = document.createElement('button')
  const paper = document.createElement('pre')
  tear.textContent = 'Tear off'
  tear.addEventListener('click', () => {
    calc.paper = []
    refresh()
  })
  box.append(tear, paper)
  let shown = ''
  window.setInterval(() => {
    const text = calc.paper.join('\n')
    if (text === shown) return
    paper.textContent = shown = text
    paper.scrollTop = paper.scrollHeight
  }, 100)
  return box
}

const KEYBOARD: Record<string, Key97> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', ' ': 'rs',
  a: 'a', b: 'b', c: 'c', d: 'd', e: 'e', f: 'f', s: 'sto', r: 'rcl', n: 'chs', x: 'eex', t: 'sst',
  i: 'i', o: 'gto', g: 'gsb', l: 'lbl', p: 'dsp', m: 'sigma',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator97.fromJSON(saved) : new Calculator97()

const names = ['T', 'Z', 'Y', 'X', 'LASTx', ...Array.from({ length: 10 }, (_, i) => `R${i}`), ...Array.from({ length: 10 }, (_, i) => `S${i}`), 'A', 'B', 'C', 'D', 'E', 'I']

mountClassic<Key97>({
  model: '97',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>Space</kbd> R/S, <kbd>a</kbd>–<kbd>e</kbd> A–E, <kbd>f</kbd> shift, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>x</kbd> EEX, <kbd>n</kbd> CHS, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>o</kbd> GTO, <kbd>g</kbd> GSB, <kbd>l</kbd> LBL, <kbd>p</kbd> DSP, <kbd>i</kbd> I, <kbd>m</kbd> Σ+, <kbd>t</kbd> SST.<br>Cards are saved and loaded with the buttons below. Program mode shows the 67’s key codes.',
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
    calc = new Calculator97()
  },
  snapshot: () => calc,
  armed: () => calc.armed as Key97 | null,
  extra: (refresh) => {
    const box = document.createElement('div')
    box.append(printer(refresh), cardShelf<Card>({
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
    }))
    return box
  },
})
