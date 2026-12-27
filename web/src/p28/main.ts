import { Calculator28, LEFT } from '../engine28/calculator'
import { Digitize, HIGH, WIDE } from '../engine28/plot'
import { registerServiceWorker } from '../shared/pwa'
import { loadJSON, saveJSON } from '../shared/storage'
import './rpl.css'

const STORAGE_KEY = '28s.state.v1'
const WIDTH = 23

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator28.restore(saved) : new Calculator28()

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  return e
}

function button(label: string, cls: string, id: string, act: () => void, red?: string, name?: string): HTMLButtonElement {
  const b = el('button', `k ${cls}`, label)
  b.type = 'button'
  b.dataset.key = id
  b.setAttribute('aria-label', [name ?? (label || id), red ? `shift: ${red}` : ''].filter(Boolean).join(', '))
  if (red) b.appendChild(el('i', cls.includes('soft') ? 'white' : '', red))
  b.addEventListener('click', () => {
    act()
    update()
  })
  return b
}

// Left half: the alphabetic keys, six to a row (SPACE takes two places).
const leftKeys = el('div', 'keys28')
for (const [id, spec] of Object.entries(LEFT)) {
  const red = spec.menu ?? (spec.shifted === 'NEWLINE' ? '' : spec.shifted)
  const cls = id === 'space' ? 'two' : ''
  leftKeys.appendChild(button(spec.label, cls, `L:${id}`, () => calc.press(`L:${id}`), red || undefined))
}

// Right half.
const lcd = el('div', 'lcd28')
lcd.setAttribute('role', 'status')
const notes = lcd.appendChild(el('div', 'notes'))
const rows = [0, 1, 2, 3].map(() => lcd.appendChild(el('div', 'row')))
const menu = lcd.appendChild(el('div', 'menu'))
const graphics = el('canvas', 'graphics')
graphics.width = WIDE
graphics.height = HIGH
lcd.insertBefore(graphics, menu)

const rightKeys = el('div', 'keys28')
const soft = ['INS', 'DEL', '▲', '▼', '◄', '►']
soft.forEach((legend, i) => rightKeys.appendChild(button('', 'soft', `menu${i}`, () => calc.menuKey(i), legend, `menu key ${i + 1}`)))

const key = (id: string, label: string, red: string | undefined, cls = '', name?: string) =>
  rightKeys.appendChild(button(label, cls, id, () => calc.press(id), red, name))
key('shift', '', undefined, 'red', 'shift')
key('cursor', '◄►', 'MODE', '', 'cursor menu')
key('trig', 'TRIG', 'LOGS')
key('solv', 'SOLV', 'PLOT')
key('user', 'USER', 'CUSTOM')
key('next', 'NEXT', 'PREV')
key('enter', 'ENTER', 'EDIT', 'two')
key('chs', 'CHS', 'VIEW↑', '', 'change sign')
key('eex', 'EEX', 'VIEW↓', '', 'exponent')
key('drop', 'DROP', 'ROLL')
key('back', '⬅', 'SWAP', '', 'backspace')
const five = (id: string, label: string, red: string, cls = '', name?: string) => key(id, label, red, `five ${cls}`, name)
five('quote', "'", 'VISIT', '', 'quote'); five('d7', '7', 'COMMAND', 'num'); five('d8', '8', 'UNDO', 'num'); five('d9', '9', 'LAST', 'num'); five('div', '÷', '1/x', 'op', 'divide')
five('sto', 'STO', 'RCL'); five('d4', '4', 'PURGE', 'num'); five('d5', '5', '∫', 'num'); five('d6', '6', 'd/dx', 'num'); five('mul', '×', '^', 'op', 'times')
five('eval', 'EVAL', '→NUM'); five('d1', '1', 'CONT', 'num'); five('d2', '2', '%', 'num'); five('d3', '3', '%CH', 'num'); five('sub', '−', '√x', 'op', 'minus')
five('on', 'ON', 'OFF', '', 'on, attention'); five('d0', '0', 'CLEAR', 'num'); five('point', '.', 'π', 'num', 'point'); five('comma', ',', 'CONVERT', 'num', 'comma'); five('add', '+', 'x²', 'op', 'plus')

const badge = el('div', 'badge28')
badge.append(el('span', '', '28S'), el('small', '', 'ADVANCED SCIENTIFIC'))

const half = (side: string, ...children: HTMLElement[]) => {
  const outer = el('div', `half ${side}`)
  const inner = outer.appendChild(el('div'))
  inner.append(...children)
  return outer
}
const body = el('div', 'rpl')
body.append(half('left', leftKeys), half('right', badge, lcd, rightKeys))

const toolbar = el('div', 'toolbar')
const back = el('a', '', '← Calculators')
back.href = '../'
const reset = el('button', 'toggle', 'Reset')
reset.type = 'button'
reset.addEventListener('click', () => {
  if (!confirm('Reset the calculator, clearing its stack and variables?')) return
  if (timer !== null) clearTimeout(timer)
  timer = null
  calc = new Calculator28()
  update()
})
toolbar.append(back, reset)

const tape = el('div', 'tape28')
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
  'You can type straight into the command line: letters, digits and delimiters, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> backspace, <kbd>Esc</kbd> ON, ' +
  '<kbd>&lt;&lt;</kbd> and <kbd>&gt;&gt;</kbd> for « », <kbd>-&gt;</kbd> for →. Command names work in either case, e.g. <kbd>2 SQRT</kbd>, <kbd>\'SIN(X)\' \'X\' DDX</kbd>.' +
  '<br>Shift Q opens the command catalog, shift R the units and shift L the printer menu. Printing goes to the paper below.' +
  '<br>This is an independent reimplementation, written from scratch from the original’s published handbook. ' +
  'It contains no ROM, firmware or other code from the original maker, and is not a product of, or affiliated with, Hewlett-Packard.'

const stage = el('div', 'stage')
const column = el('div', 'main-col rpl-col')
column.append(toolbar, body, tape, note)
stage.appendChild(column)
document.getElementById('app')!.appendChild(stage)

function row(label: string, value: string | Node[], leftAlign = false): { label: string; value: string | Node[]; left: boolean } {
  return { label, value, left: leftAlign }
}

/** The graphics screen, with the cross hair while digitizing. */
function drawGraphics(): void {
  const ctx = graphics.getContext('2d')
  if (!ctx || !calc.pixels) return
  ctx.clearRect(0, 0, WIDE, HIGH)
  ctx.fillStyle = '#1b2216'
  calc.pixels.forEach((on, i) => on && ctx.fillRect(i % WIDE, Math.floor(i / WIDE), 1, 1))
  const app = calc.app
  if (app instanceof Digitize) {
    ctx.globalCompositeOperation = 'xor'
    for (let d = -2; d <= 2; d++) {
      ctx.fillRect(app.col + d, app.row, 1, 1)
      if (d) ctx.fillRect(app.col, app.row + d, 1, 1)
    }
    ctx.globalCompositeOperation = 'source-over'
  }
}

/** Text with a stretch between \u0001 and \u0002 shown in inverse, as FORM does. */
function marked(text: string): Node[] {
  return text.split(/[\u0001\u0002]/).map((part, i) => (i === 1 ? el('b', 'cursor', part) : document.createTextNode(part)))
}

let audio: AudioContext | null = null
function beep([frequency, seconds]: [number, number]): void {
  try {
    audio ??= new AudioContext()
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.type = 'square'
    tone.frequency.value = frequency
    volume.gain.value = 0.04
    tone.connect(volume).connect(audio.destination)
    tone.start()
    tone.stop(audio.currentTime + seconds)
  } catch {
    /* no sound available */
  }
}

let timer: ReturnType<typeof setTimeout> | null = null
/** Keeps a long or waiting program going, leaving the page free in between. */
function carryOn(): void {
  if (!calc.task) {
    if (timer !== null) clearTimeout(timer)
    timer = null
    return
  }
  timer ??= setTimeout(() => {
    timer = null
    calc.resume()
    update()
  }, calc.waiting * 1000)
}

/** The command line with its cursor, scrolled so the cursor stays in view. */
function commandRow() {
  const line = calc.line!
  const from = Math.max(0, calc.cursor - WIDTH + 1)
  const at = line[calc.cursor] ?? ' '
  return row('', [
    document.createTextNode(line.slice(from, calc.cursor)),
    el('b', 'cursor', at),
    document.createTextNode(line.slice(calc.cursor + 1, from + WIDTH)),
  ], true)
}

function stackRows(count: number) {
  const out: ReturnType<typeof row>[] = []
  for (let level = 1 + calc.view; out.length < count; level++) {
    const o = calc.stack[calc.stack.length - level]
    const text = o ? calc.format(o) : ''
    const room = WIDTH - 3
    if (text.length <= room) out.unshift(row(`${level}:`, text))
    else if (level === 1) {
      // Level 1 may spread over several rows.
      const pieces = Array.from({ length: Math.ceil(text.length / room) }, (_, i) => text.slice(i * room, (i + 1) * room))
      const shown = pieces.slice(0, count)
      if (pieces.length > count) shown[count - 1] = `${shown[count - 1]!.slice(0, room - 1)}…`
      out.unshift(...shown.map((p, i) => row(i === 0 ? '1:' : '  ', p, true)))
    } else out.unshift(row(`${level}:`, `${text.slice(0, room - 1)}…`, true))
  }
  return out.slice(-count)
}

function update(): void {
  notes.replaceChildren(...calc.annunciators.map((a) => el('span', '', a)))
  const special = calc.app?.rows?.(calc)
  const lines = special ? special.map((t) => row('', marked(t), true)) : calc.line === null ? stackRows(4) : [...stackRows(3), commandRow()]
  if (calc.message) calc.message.slice(0, 2).forEach((m, i) => (lines[i] = row('', m, true)))
  for (const [n, text] of Object.entries(calc.shown)) {
    if (Number(n) >= 1 && Number(n) <= 4) lines[Number(n) - 1] = row('', text, true)
  }
  lcd.classList.toggle('plotting', calc.pixels !== null && !calc.message)
  drawGraphics()
  rows.forEach((r, i) => {
    const line = lines[i]!
    r.classList.toggle('left-text', line.left)
    const value = el('span')
    if (typeof line.value === 'string') value.textContent = line.value
    else value.append(...line.value)
    r.replaceChildren(el('span', '', line.label), value)
  })
  const labels = calc.labels()
  menu.replaceChildren(...Array.from({ length: 6 }, (_, i) => el('span', labels[i]?.kind === 'directory' ? 'directory' : '', labels[i]?.label ?? '')))
  rightKeys.querySelector('[data-key="shift"]')!.classList.toggle('armed', calc.shift)
  saveJSON(STORAGE_KEY, calc)
  calc.beeps.splice(0).forEach(beep)
  tape.hidden = !calc.paper.length
  if (strip.textContent !== calc.paper.join('\n')) {
    strip.textContent = calc.paper.join('\n')
    strip.scrollTop = strip.scrollHeight
  }
  carryOn()
}

const OPERATORS: Record<string, string> = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' }
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (e.target instanceof HTMLInputElement) return
  const before = (calc.line ?? '').slice(0, calc.line === null ? 0 : calc.cursor)
  if (e.key === 'Enter') {
    // Leave Return to a focused link or toolbar button.
    if (e.target instanceof HTMLElement && e.target.closest('.toolbar')) return
    calc.press('enter')
  } else if (e.key === 'Backspace') calc.press('back')
  else if (e.key === 'Escape') calc.press('on')
  else if (e.key === 'ArrowLeft' && calc.line !== null) calc.cursor = Math.max(0, calc.cursor - 1)
  else if (e.key === 'ArrowRight' && calc.line !== null) calc.cursor = Math.min(calc.line.length, calc.cursor + 1)
  else if (e.key.length !== 1) return
  else if ((e.key === '<' || e.key === '>') && before.endsWith(e.key)) {
    calc.press('back')
    calc.type(e.key === '<' ? '«' : '»')
  } else if (e.key === '>' && before.endsWith('-')) {
    calc.press('back')
    calc.type('→')
  } else if (OPERATORS[e.key] && !(e.key === '-' && /[\s[({E]$/.test(before))) {
    // "->" begins here, so a minus after a space is typed, not run.
    calc.press(OPERATORS[e.key]!)
  } else calc.type(e.key)
  e.preventDefault()
  update()
})

update()
registerServiceWorker('../')
