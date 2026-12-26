import { mountClassic, type ClassicKey } from '../classic/mount'
import { Calculator65, type Key65, type Mode, type Step } from '../engine65/calculator'
import { formatNumber } from '../shared/panel'
import { loadJSON, saveJSON } from '../shared/storage'

const STORAGE_KEY = '65.state.v1'
const CARDS_KEY = '65.cards.v1'
const MODES: Mode[] = ['prgm', 'run']
/** Program steps run per tick, slow enough to see the display flicker as the original did. */
const STEPS_PER_TICK = 4

const k = (key: Key65, label: string, cls: string, f?: string, g?: string, name?: string): ClassicKey<Key65> => ({ key, label, cls, f, g, name })
const digit = (d: number, f?: string, g?: string) => k(`d${d}` as Key65, String(d), 'light num', f, g)

const KEYS: ClassicKey<Key65>[] = [
  k('a', 'A', 'black top', '1/x'), k('b', 'B', 'black top', '√x'), k('c', 'C', 'black top', 'yˣ'), k('d', 'D', 'black top', 'R↓'), k('e', 'E', 'black top', 'x⇄y'),
  k('dsp', 'DSP', 'black', undefined, 'x≠y', 'display'), k('gto', 'GTO', 'black', undefined, 'x≤y', 'go to'), k('lbl', 'LBL', 'black', undefined, 'x=y', 'label'), k('rtn', 'RTN', 'black', undefined, 'x>y', 'return'), k('sst', 'SST', 'black', undefined, undefined, 'single step'),
  k('f', 'f', 'gold', undefined, undefined, 'function shift'), k('finv', 'f⁻¹', 'gold', undefined, undefined, 'inverse function shift'), k('sto', 'STO', 'dark'), k('rcl', 'RCL', 'dark'), k('g', 'g', 'blue-shift', undefined, undefined, 'blue shift'),
  k('enter', 'ENTER ↑', 'dark enter', 'PREFIX', 'DEG', 'ENTER'), k('chs', 'CHS', 'dark', 'STK', 'RAD'), k('eex', 'EEX', 'dark', 'REG', 'GRD'), k('clx', 'CLx', 'dark', 'PRGM', 'DEL'),
  k('sub', '−', 'dark op', 'SF1', undefined, 'minus'), digit(7, 'LN', 'x⇄y'), digit(8, 'LOG', 'R↓'), digit(9, '√x', 'R↑'),
  k('add', '+', 'dark op', 'TF1', undefined, 'plus'), digit(4, 'SIN', '1/x'), digit(5, 'COS', 'yˣ'), digit(6, 'TAN', 'ABS'),
  k('mul', '×', 'dark op', 'SF2', undefined, 'times'), digit(1, 'R→P', 'NOP'), digit(2, 'D.MS+', 'π'), digit(3, '→D.MS', 'n!'),
  k('div', '÷', 'dark op', 'TF2', undefined, 'divide'), digit(0, '→OCT', 'LSTx'), k('dot', '·', 'light num', 'INT', 'DSZ', 'point'), k('rs', 'R/S', 'black num', undefined, undefined, 'run or stop'),
]

const KEYBOARD: Record<string, Key65> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7', '8': 'd8', '9': 'd9',
  '.': 'dot', Enter: 'enter', Backspace: 'clx', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', ' ': 'rs',
  a: 'a', b: 'b', c: 'c', d: 'd', e: 'e', f: 'f', i: 'finv', g: 'g', s: 'sto', r: 'rcl', n: 'chs', x: 'eex', t: 'sst',
}

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator65.fromJSON(saved) : new Calculator65()

interface Card { name: string; program: Step[] }

/** Stands in for the magnetic cards: program memory saved by name in this browser. */
function cardShelf(refresh: () => void): HTMLElement {
  const shelf = document.createElement('section')
  shelf.className = 'cards-shelf'
  shelf.setAttribute('aria-label', 'Program cards')
  const form = document.createElement('form')
  const name = document.createElement('input')
  name.placeholder = 'Name this program card'
  name.setAttribute('aria-label', 'Program card name')
  name.maxLength = 40
  const save = document.createElement('button')
  save.textContent = 'Save card'
  form.append(name, save)
  const list = document.createElement('ul')
  shelf.append(form, list)

  const stored = loadJSON<Card[]>(CARDS_KEY)
  let cards: Card[] = Array.isArray(stored) ? stored.filter((c) => typeof c?.name === 'string') : []

  const button = (text: string, label: string, action: () => void) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = text
    b.setAttribute('aria-label', label)
    b.addEventListener('click', action)
    return b
  }

  function draw(): void {
    list.replaceChildren(...cards.map((card) => {
      const row = document.createElement('li')
      const title = document.createElement('span')
      title.textContent = card.name
      row.append(
        title,
        button('Load', `Load ${card.name}`, () => {
          calc.loadProgram(card.program)
          refresh()
        }),
        button('Delete', `Delete ${card.name}`, () => {
          if (!confirm(`Delete the card “${card.name}”?`)) return
          cards = cards.filter((c) => c !== card)
          saveJSON(CARDS_KEY, cards)
          draw()
        }),
      )
      return row
    }))
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const title = name.value.trim()
    if (!title) return name.focus()
    if (cards.some((c) => c.name === title) && !confirm(`Replace the card “${title}”?`)) return
    cards = [...cards.filter((c) => c.name !== title), { name: title, program: calc.program.map((s) => [...s]) }]
    saveJSON(CARDS_KEY, cards)
    name.value = ''
    draw()
  })

  draw()
  return shelf
}

mountClassic<Key65>({
  model: '65',
  storageKey: STORAGE_KEY,
  keys: KEYS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> CLx, <kbd>Space</kbd> R/S, <kbd>a</kbd>–<kbd>e</kbd> A–E, <kbd>f</kbd> f, <kbd>i</kbd> f⁻¹, <kbd>g</kbd> g, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>x</kbd> EEX, <kbd>n</kbd> CHS, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>t</kbd> SST.',
  press: (key) => calc.press(key),
  display: () => calc.display,
  modes: {
    names: ['W/PRGM', 'RUN'],
    current: () => MODES.indexOf(calc.mode),
    set: (i) => calc.setMode(MODES[i]!),
  },
  tick() {
    if (!calc.running) return false
    for (let i = 0; i < STEPS_PER_TICK && calc.running; i++) calc.step()
    return true
  },
  stack: {
    names: ['T', 'Z', 'Y', 'X', 'LASTx', ...Array.from({ length: 9 }, (_, i) => `R${i + 1}`)],
    values: () => [calc.t, calc.z, calc.y, calc.x, calc.lastX, ...calc.r.slice(1)].map(formatNumber),
  },
  info: () =>
    `${calc.angle.toUpperCase()} · ${calc.format.style.toUpperCase()} ${calc.format.places} · step ${calc.pointer} · flags ${calc.flags.map(Number).join('')}`,
  reset() {
    calc = new Calculator65()
  },
  snapshot: () => calc,
  armed: () => calc.armed,
  extra: cardShelf,
})
