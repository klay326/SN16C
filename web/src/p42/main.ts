import { Calculator42, KEYS, TOP_KEYS, type Key42 } from '../engine42/calculator'
import { registerServiceWorker } from '../shared/pwa'
import { loadJSON, saveJSON } from '../shared/storage'
import './s42.css'

const STORAGE_KEY = '42s.state.v1'

const saved = loadJSON<unknown>(STORAGE_KEY)
let calc = saved ? Calculator42.restore(saved) : new Calculator42()

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  return e
}

const lcd = el('div', 'lcd42')
lcd.setAttribute('role', 'status')
const notes = lcd.appendChild(el('div', 'notes'))
const lines = [0, 1].map(() => lcd.appendChild(el('div', 'row')))
const graphics = lcd.appendChild(el('canvas', 'graphics'))
graphics.width = 131
graphics.height = 16

const FACE: Partial<Record<Key42, string>> = {
  sigma: 'Σ+', inv: '1/x', sqrt: '√x', log: 'LOG', ln: 'LN', xeq: 'XEQ', sin: 'SIN', cos: 'COS', tan: 'TAN',
  swap: 'x≷y', chs: '+/−', eex: 'E', back: '←', mul: '×', div: '÷', sub: '−', shift: '', rdn: 'R↓',
}
const SHIFTED: Record<string, string> = { 'X↑2': 'x²', 'Y↑X': 'yˣ', '10↑X': '10ˣ', 'E↑X': 'eˣ', PI: 'π' }

const keys = el('div', 'keys42')
for (const [id, [plain, shifted]] of Object.entries(KEYS) as [Key42, [string, string]][]) {
  const label = FACE[id] ?? plain
  const above = SHIFTED[shifted] ?? shifted.replace(/^>/, '')
  const wide = id === 'enter' ? 'wide' : TOP_KEYS.includes(id) || ['sto', 'rcl', 'rdn', 'sin', 'cos', 'tan', 'swap', 'chs', 'eex', 'back'].includes(id) ? 'six' : 'five'
  const cell = el('div', `cell ${wide}`)
  cell.appendChild(el('i', '', above || ' '))
  const b = el('button', `k ${id === 'shift' ? 'orange' : /^d\d$|^dot$/.test(id) ? 'num' : ''}`, label)
  b.type = 'button'
  b.dataset.key = id
  b.setAttribute('aria-label', [id === 'shift' ? 'shift' : label, above ? `shift: ${above}` : ''].filter(Boolean).join(', '))
  b.addEventListener('click', () => {
    calc.press(id)
    update()
  })
  cell.appendChild(b)
  keys.appendChild(cell)
}

const badge = el('div', 'badge42')
badge.append(el('span', '', '42S'), el('small', '', 'RPN SCIENTIFIC'))
const body = el('div', 's42')
body.append(badge, lcd, keys)

const toolbar = el('div', 'toolbar')
const back = el('a', '', '← Calculators')
back.href = '../'
const reset = el('button', 'toggle', 'Reset')
reset.type = 'button'
reset.addEventListener('click', () => {
  if (!confirm('Reset the calculator, clearing its programs, variables and stack?')) return
  if (timer !== null) clearTimeout(timer)
  timer = null
  calc = new Calculator42()
  update()
})
toolbar.append(back, reset)

const tape = el('div', 'tape42')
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
  'The top row of keys works the menu shown on the screen; <kbd>▲</kbd> <kbd>▼</kbd> turn its pages. ' +
  'From a computer keyboard: digits and <kbd>+ - * /</kbd>, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> backspace, <kbd>Esc</kbd> EXIT, <kbd>e</kbd> exponent. ' +
  'When a name or the Alpha register is wanted, just type it.' +
  '<br>This is an independent reimplementation, written from scratch from the original’s published handbook. ' +
  'It contains no ROM, firmware or other code from the original maker, and is not a product of, or affiliated with, Hewlett-Packard.'

const stage = el('div', 'stage')
const column = el('div', 'main-col s42-col')
column.append(toolbar, body, tape, note)
stage.appendChild(column)
document.getElementById('app')!.appendChild(stage)

let audio: AudioContext | null = null
function beep([frequency, seconds]: [number, number], at: number): void {
  try {
    audio ??= new AudioContext()
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.type = 'square'
    tone.frequency.value = frequency
    volume.gain.value = 0.04
    tone.connect(volume).connect(audio.destination)
    tone.start(audio.currentTime + at)
    tone.stop(audio.currentTime + at + seconds)
  } catch {
    /* no sound available */
  }
}

let timer: ReturnType<typeof setTimeout> | null = null
/** Keeps a long or paused program going, leaving the page free in between. */
function carryOn(): void {
  if (!calc.running || calc.keyWait) return
  timer ??= setTimeout(() => {
    timer = null
    if (calc.running) calc.resume()
    update()
  }, calc.waiting * 1000)
}

function update(): void {
  notes.replaceChildren(...calc.annunciators().map((a) => el('span', '', a)))
  const shown = calc.display()
  lines.forEach((line, i) => {
    // The menu line is drawn as six boxes, one above each top key.
    const labels = i === 1 ? shown[1]!.split('│') : []
    line.classList.toggle('menu', labels.length === 6)
    if (labels.length === 6) line.replaceChildren(...labels.map((label) => el('span', '', label)))
    else line.textContent = shown[i]!
  })
  const drawing = calc.pixels !== null && calc.message === null
  lcd.classList.toggle('plotting', drawing)
  const ctx = graphics.getContext('2d')
  if (ctx && calc.pixels) {
    ctx.clearRect(0, 0, 131, 16)
    ctx.fillStyle = '#1b2216'
    calc.pixels.forEach((on, i) => on && ctx.fillRect(i % 131, Math.floor(i / 131), 1, 1))
  }
  keys.querySelector('[data-key="shift"]')!.classList.toggle('armed', calc.shift)
  saveJSON(STORAGE_KEY, calc)
  calc.beeps.splice(0).forEach((b, i) => beep(b, i * 0.12))
  tape.hidden = !calc.paper.length
  if (strip.textContent !== calc.paper.join('\n')) {
    strip.textContent = calc.paper.join('\n')
    strip.scrollTop = strip.scrollHeight
  }
  carryOn()
}

const TYPED: Record<string, Key42> = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '.': 'dot', ',': 'dot', e: 'eex', Enter: 'enter', Backspace: 'back', Escape: 'exit', ArrowUp: 'up', ArrowDown: 'down' }
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return
  // Leave Return to a focused link or toolbar button.
  if (e.key === 'Enter' && e.target instanceof HTMLElement && e.target.closest('.toolbar')) return
  if (e.key.length === 1 && calc.type(e.key)) {
    // Taken as a character of a name or of the Alpha register.
  } else if (/^\d$/.test(e.key)) calc.press(`d${e.key}` as Key42)
  else if (TYPED[e.key]) calc.press(TYPED[e.key]!)
  else return
  e.preventDefault()
  update()
})

update()
registerServiceWorker('../')
