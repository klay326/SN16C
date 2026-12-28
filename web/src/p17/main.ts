import { Calculator17, KEYS, type Key17 } from '../engine17/calculator'
import { registerServiceWorker } from '../shared/pwa'
import { loadJSON, saveJSON } from '../shared/storage'
import './s17.css'

// The same engine drives both: the 19BII has a taller screen and its own letter keys.
const clamshell = location.pathname.includes('19bii')
const MODEL = clamshell ? '19BII' : '17BII'
const ROWS = clamshell ? 4 : 1
const STORAGE_KEY = `${MODEL.toLowerCase()}.state.v1`

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator17.restore(saved) : new Calculator17()

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  return e
}
function button(label: string, cls: string, id: string, name: string, act: () => void): HTMLButtonElement {
  const b = el('button', `k ${cls}`, label)
  b.type = 'button'
  b.dataset.key = id
  b.setAttribute('aria-label', name)
  b.addEventListener('click', () => {
    act()
    update()
  })
  return b
}

const lcd = el('div', 'lcd17')
lcd.setAttribute('role', 'status')
const notes = lcd.appendChild(el('div', 'notes'))
const rows = Array.from({ length: ROWS }, () => lcd.appendChild(el('div', 'row')))
const menu = lcd.appendChild(el('div', 'row menu'))

const keys = el('div', 'keys17')
for (let i = 0; i < 6; i++) {
  const cell = el('div', 'cell six')
  cell.append(el('i', '', ' '), button('', 'soft', `menu${i}`, `menu key ${i + 1}`, () => calc.menuKey(i)))
  keys.appendChild(cell)
}
const FIVE = new Set<Key17>(['up', 'd7', 'd8', 'd9', 'div', 'down', 'd4', 'd5', 'd6', 'mul', 'shift', 'd1', 'd2', 'd3', 'sub', 'clr', 'd0', 'dot', 'enter', 'add'])
const FACE: Partial<Record<Key17, string>> = { input: 'INPUT', eex: 'E', enter: 'ENTER' }
for (const [id, [plain, shifted]] of Object.entries(KEYS) as [Key17, [string, string]][]) {
  const label = FACE[id] ?? plain
  const above = shifted === plain ? '' : shifted
  const cell = el('div', `cell ${id === 'input' ? 'wide' : FIVE.has(id) ? 'five' : 'six'}`)
  const cls = id === 'shift' ? 'orange' : /^d\d$|^dot$/.test(id) ? 'num' : ''
  cell.append(el('i', '', above || ' '), button(label, cls, id, id === 'shift' ? 'shift' : [label, above ? `shift: ${above}` : ''].filter(Boolean).join(', '), () => calc.press(id)))
  keys.appendChild(cell)
}

const badge = el('div', 'badge17')
badge.append(el('span', '', MODEL), el('small', '', 'BUSINESS'))
const body = el('div', 's17')
body.append(badge, lcd, keys)

// The 19BII's left half: the alphabet.
if (clamshell) {
  const letters = el('div', 'letters17')
  for (const ch of [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '=', '(', ')', '+', '-', '×', '÷', '^', ':', '_']) {
    letters.appendChild(button(ch, '', `L${ch}`, ch, () => {
      if (!calc.type(ch)) calc.message = 'LETTERS GO IN NAMES AND EQUATIONS'
    }))
  }
  letters.appendChild(button('SPACE', 'two', 'Lspace', 'space', () => void calc.type(' ')))
  body.appendChild(letters)
}

const toolbar = el('div', 'toolbar')
const back = el('a', '', '← Calculators')
back.href = '../'
const reset = el('button', 'toggle', 'Reset')
reset.type = 'button'
reset.addEventListener('click', () => {
  if (!confirm('Reset the calculator, clearing its lists, equations and stack?')) return
  calc = new Calculator17()
  update()
})
toolbar.append(back, reset)

const tape = el('div', 'tape17')
const strip = el('pre')
strip.setAttribute('aria-label', 'Printer paper')
const tear = el('button', 'toggle', 'Clear paper')
tear.type = 'button'
tear.addEventListener('click', () => {
  calc.paper = []
  update()
})
tape.append(strip, tear)

const note = el('p', 'note')
note.innerHTML =
  'RPN mode. The top row of keys works the menu shown on the screen: key in a number and press a label to store it, or press the label alone to work it out. ' +
  'From a computer keyboard: digits and <kbd>+ - * /</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> backspace, <kbd>Esc</kbd> EXIT, <kbd>Tab</kbd> INPUT. ' +
  'In the solver, type the equation and press <kbd>Return</kbd>.' +
  '<br>This is an independent reimplementation, written from scratch from the original’s published handbook. ' +
  'It contains no ROM, firmware or other code from the original maker, and is not a product of, or affiliated with, Hewlett-Packard.'

const stage = el('div', 'stage')
const column = el('div', 'main-col s17-col')
column.append(toolbar, body, tape, note)
stage.appendChild(column)
document.getElementById('app')!.appendChild(stage)

function update(): void {
  notes.replaceChildren(...calc.annunciators().map((a) => el('span', '', a)))
  calc.lines(ROWS).forEach((text, i) => (rows[i]!.textContent = text))
  menu.replaceChildren(...calc.labels().map((label) => el('span', label ? '' : 'none', label)))
  keys.querySelector('[data-key="shift"]')!.classList.toggle('armed', calc.shift)
  saveJSON(STORAGE_KEY, calc)
  tape.hidden = !calc.paper.length
  if (strip.textContent !== calc.paper.join('\n')) {
    strip.textContent = calc.paper.join('\n')
    strip.scrollTop = strip.scrollHeight
  }
}

const TYPED: Record<string, Key17> = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '.': 'dot', ',': 'dot', Enter: 'enter', Backspace: 'back', Escape: 'exit', Tab: 'input', ArrowUp: 'up', ArrowDown: 'down' }
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return
  // Leave Return and Tab to a focused link or toolbar button.
  if ((e.key === 'Enter' || e.key === 'Tab') && e.target instanceof HTMLElement && e.target.closest('.toolbar')) return
  if (calc.text && e.key === 'Enter') calc.press('input')
  else if (e.key.length === 1 && calc.type(e.key === '*' ? '×' : e.key === '/' ? '÷' : e.key)) {
    // Taken as a character of an equation or a name.
  } else if (/^\d$/.test(e.key)) calc.press(`d${e.key}` as Key17)
  else if (e.key === 'e') calc.press('eex')
  else if (TYPED[e.key]) calc.press(TYPED[e.key]!)
  else return
  e.preventDefault()
  update()
})

update()
registerServiceWorker('../')
