import { Calculator, Key, Lcd } from '../engine16c/calculator'
import { createKeypad } from '../shared/keypad'
import { createLcd } from '../shared/lcd'
import { registerServiceWorker } from '../shared/pwa'
import { loadJSON, removeKey, saveJSON } from '../shared/storage'
import { GROUPS, KEYBOARD, KEYS } from './layout'
import { createStackPanel } from './stack'
import './sn16c.css'

const STORAGE_KEY = 'sn16c.state.v1'
const STACK_KEY = 'sn16c.stack.open'
const FLASH_MS = 300

let calc = restore()
let runToken = 0
let runningShown = true
let held: Key | null = null

function restore(): Calculator {
  const saved = loadJSON<Record<string, unknown>>(STORAGE_KEY)
  if (saved) {
    try {
      const c = Calculator.fromJSON(saved)
      // Like the real machine it always wakes up in Run mode with nothing running.
      c.running = false
      c.transient = null
      c.heldAction = null
      return c
    } catch {
      removeKey(STORAGE_KEY)
    }
  }
  return new Calculator()
}

// ---- DOM

const app = document.getElementById('app')!
const lcdView = createLcd()
const stack = createStackPanel()
const keypad = createKeypad<Key>({
  specs: KEYS,
  groups: GROUPS,
  onDown: (key) => down(key),
  onUp: () => up(),
})

const body = document.createElement('div')
body.className = 'case'
const badge = document.createElement('div')
badge.className = 'badge'
badge.innerHTML = '<span class="brand">SN-16C</span><span class="model">COMPUTER SCIENTIST</span>'
const bezel = document.createElement('div')
bezel.className = 'bezel'
bezel.appendChild(lcdView.el)
body.append(badge, bezel, keypad.el)

const toolbar = document.createElement('div')
toolbar.className = 'toolbar'
const back = document.createElement('a')
back.href = '../'
back.textContent = '← Calculators'
const stackButton = document.createElement('button')
stackButton.type = 'button'
stackButton.className = 'toggle'
stackButton.textContent = 'Stack'
const resetButton = document.createElement('button')
resetButton.type = 'button'
resetButton.className = 'toggle'
resetButton.textContent = 'Reset'
toolbar.append(back, stackButton, resetButton)

const note = document.createElement('p')
note.className = 'note'
note.innerHTML =
  'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>A</kbd>–<kbd>F</kbd> digits, <kbd>Return</kbd> ENTER, <kbd>Delete</kbd> BSP, ' +
  '<kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, <kbd>.</kbd> point. Hold a key to see SHOW, STATUS, MEM or an SST line.<br>' +
  'SN-16C is an independent reimplementation, written from scratch from the HP-16C Owner’s Handbook and checked against the behaviour of the original. ' +
  'It contains no HP ROM, firmware or other HP code, and it is not a product of, or affiliated with, Hewlett-Packard.'

const stage = document.createElement('div')
stage.className = 'stage'
const main = document.createElement('div')
main.className = 'main-col'
main.append(toolbar, body, note)
stage.append(main, stack.el)
app.appendChild(stage)

function setStack(open: boolean) {
  stage.classList.toggle('stack-open', open)
  stackButton.setAttribute('aria-pressed', String(open))
  saveJSON(STACK_KEY, open)
}
setStack(loadJSON<boolean>(STACK_KEY) ?? window.matchMedia('(min-width: 1000px)').matches)
stackButton.addEventListener('click', () => setStack(!stage.classList.contains('stack-open')))
resetButton.addEventListener('click', () => {
  if (!confirm('Reset the calculator, clearing its registers and program?')) return
  runToken++
  calc = new Calculator()
  render()
  save()
})

// ---- Rendering

function currentLcd(): Lcd {
  const lcd = calc.lcd
  if (calc.running && calc.error === null && !runningShown) {
    return { ...lcd, cells: lcd.cells.map(() => ({ char: ' ', dot: false, comma: false })) }
  }
  return lcd
}

function render() {
  const lcd = currentLcd()
  lcdView.update(lcd.cells, [
    { label: 'f', on: lcd.f, x: 11.5 },
    { label: 'g', on: lcd.g, x: 15.2 },
    { label: 'G', on: lcd.outOfRange, x: 29.1 },
    { label: 'C', on: lcd.carry, x: 43.8 },
    { label: 'PRGM', on: lcd.prgm, x: 46.2 },
  ])
  stack.update(calc)
}

function save() {
  saveJSON(STORAGE_KEY, calc)
}

// ---- Key handling

function down(key: Key) {
  if (held !== null) up()
  held = key
  runToken++
  calc.keyDown(key)
  render()
}

function up() {
  if (held === null) return
  held = null
  calc.keyUp()
  render()
  save()
  runProgram()
}

/** Steps a running program in small batches so the display stays live and any key can stop it. */
function runProgram() {
  if (!calc.running) return
  const token = ++runToken
  const started = performance.now()
  runningShown = true
  const tick = () => {
    if (token !== runToken || !calc.running) {
      runningShown = true
      render()
      save()
      return
    }
    const phase = Math.floor((performance.now() - started) / FLASH_MS)
    runningShown = phase % 2 === 0
    for (let i = 0; i < 25 && calc.running && !calc.pausing; i++) calc.step()
    render()
    if (calc.pausing) {
      // PSE: show X for about a second.
      calc.running = false
      render()
      setTimeout(() => {
        if (token !== runToken) return
        calc.pausing = false
        calc.running = true
        tick()
      }, 1000)
    } else {
      setTimeout(tick, 15)
    }
  }
  tick()
}

// ---- Physical keyboard

const physical = new Map<string, Key>()
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
  const target = e.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
  const key = KEYBOARD[e.key.length === 1 ? e.key.toLowerCase() : e.key]
  if (!key) return
  e.preventDefault()
  physical.set(e.code, key)
  keypad.setDown(key, true)
  down(key)
})
window.addEventListener('keyup', (e) => {
  const key = physical.get(e.code)
  if (!key) return
  physical.delete(e.code)
  keypad.setDown(key, false)
  if (held === key) up()
})
window.addEventListener('blur', () => {
  for (const key of physical.values()) keypad.setDown(key, false)
  physical.clear()
  up()
})

render()
registerServiceWorker('../')

// Exposed for automated checks and debugging.
;(window as unknown as { sn16c: unknown }).sn16c = { get calc() { return calc }, press: (k: Key) => { down(k); up() } }
