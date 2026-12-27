import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator19, type Key19 } from '../engine19/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON } from '../shared/storage'

const STORAGE_KEY = '19c.state.v1'
const STEPS_PER_TICK = 2

const k = (key: Key19, label: string, cls: string, f?: string, g?: string, name?: string): ClassicKey<Key19> => ({ key, label, cls, f, g, name })
const digit = (n: number, f?: string, g?: string) => k(`d${n}` as Key19, String(n), 'light num', f, g)

const KEYS: ClassicKey<Key19>[] = [
  k('swap', 'x⇄y', 'dark', 'x̄', '%', 'exchange x and y'), k('rdn', 'R↓', 'dark', 's', '(i)', 'roll down'), k('gsb', 'GSB', 'black', 'SCI', 'RTN'), k('gto', 'GTO', 'black', 'ENG', 'LBL'), k('sst', 'SST', 'black', 'FIX', 'BST'), k('f', 'f', 'gold', undefined, undefined, 'gold shift'),
  k('enter', 'ENTER ↑', 'dark enter', 'PREFIX', 'PRGM', 'ENTER'), k('chs', 'CHS', 'dark', 'PRGM', 'GRD'), k('eex', 'EEX', 'dark', 'REG', 'RAD'), k('clx', 'CLx', 'dark', 'CL Σ', 'DEG'), k('g', 'g', 'blue-shift', undefined, undefined, 'blue shift'),
  k('sub', '−', 'light op', 'x≤y', 'x<0', 'minus'), digit(7, 'ln', 'eˣ'), digit(8, 'log', '10ˣ'), digit(9, '→R', '→P'), k('splus', 'Σ+', 'dark', 'Σ−', 'DEL', 'sigma plus'),
  k('add', '+', 'light op', 'x>y', 'x>0', 'plus'), digit(4, 'sin', 'sin⁻¹'), digit(5, 'cos', 'cos⁻¹'), digit(6, 'tan', 'tan⁻¹'), k('sto', 'STO', 'dark', 'PRT Σ', 'DSZ'),
  k('mul', '×', 'light op', 'x≠y', 'x≠0', 'times'), digit(1, 'INT', 'FRAC'), digit(2, '√x', 'x²'), digit(3, 'yˣ', 'ABS'), k('rcl', 'RCL', 'dark', 'PRT REG', 'ISZ'),
  k('div', '÷', 'light op', 'x=y', 'x=0', 'divide'), digit(0, '→H.MS', '→H'), k('dot', '·', 'light num', 'LAST x', 'π', 'point'), k('rs', 'R/S', 'light num', 'PAUSE', '1/x'), k('prx', 'PRx', 'dark', 'PRT STK', 'SPC', 'print x'),
]

/** The 19C's rows hold six keys. */
const style = document.createElement('style')
style.textContent = `
  .classic-keys { grid-template-columns: repeat(30, 1fr); }
  .classic-keys .ck, .classic-keys .ck.num { grid-column: span 5; width: calc(42 * var(--u)); margin-left: 0; justify-self: center; }
  .classic-keys .ck.op { grid-column: span 10; width: calc(40 * var(--u)); }
  .classic-keys .ck.enter { grid-column: span 10; width: calc(92 * var(--u)); }
  .classic-keys .ck-legend { font-size: calc(8 * var(--u)); gap: calc(2 * var(--u)); }
  .tape { max-width: 22rem; margin: 1rem auto; padding: 0.75rem; background: #f4f1e6; color: #24324a; border-radius: 4px; font: 0.8rem/1.4 ui-monospace, monospace; }
  .tape pre { margin: 0.5rem 0 0; max-height: 16rem; overflow: auto; white-space: pre; }
  .tape button { margin-right: 0.5rem; font: inherit; }
`
document.head.appendChild(style)

/** The printer: its mode switch and the paper. */
function printer(refresh: () => void): HTMLElement {
  const box = document.createElement('section')
  box.className = 'tape'
  const mode = document.createElement('button')
  const tear = document.createElement('button')
  const paper = document.createElement('pre')
  tear.textContent = 'Tear off'
  mode.addEventListener('click', () => {
    calc.printMode = calc.printMode === 'man' ? 'norm' : 'man'
    refresh()
  })
  tear.addEventListener('click', () => {
    calc.paper = []
    refresh()
  })
  box.append(mode, tear, paper)
  let shown = ''
  window.setInterval(() => {
    mode.textContent = `Print: ${calc.printMode.toUpperCase()}`
    const text = calc.paper.join('\n')
    if (text === shown) return
    paper.textContent = shown = text
    paper.scrollTop = paper.scrollHeight
  }, 100)
  return box
}

const KEYBOARD: Record<string, Key19> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div',
  f: 'f', g: 'g', c: 'chs', e: 'eex', s: 'sto', r: 'rcl', x: 'swap', p: 'prx', t: 'gto', b: 'gsb', ' ': 'rs', ']': 'sst',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator19.fromJSON(saved) : new Calculator19()

mountClassic<Key19>({
  model: '19C',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>f</kbd> <kbd>g</kbd> shifts, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>c</kbd> CHS, <kbd>e</kbd> EEX, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x⇄y, <kbd>p</kbd> PRx, <kbd>t</kbd> GTO, <kbd>b</kbd> GSB, <kbd>Space</kbd> R/S, <kbd>]</kbd> SST. Programs are kept in this browser.',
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
    calc = new Calculator19()
  },
  snapshot: () => calc,
  extra: printer,
  armed: () => calc.armed as Key19 | null,
})
