import { ALL_MODULES } from '../engine41/modules'
import { KEYS, idForPlain } from '../engine41/layout'
import { MODELS, MODEL_INFO, type Model41 } from '../engine41/types'
import { registerServiceWorker } from '../shared/pwa'
import { loadJSON, migrateKeys, saveJSON } from '../shared/storage'
import { createAlphaLcd } from './lcd'
import { Calc41Model } from './model'
import './p41.css'

migrateKeys('ka41.', '41.')
const MODEL_KEY = '41.model'
const SOUND_KEY = '41.sound'

const saved = loadJSON<string>(MODEL_KEY)
let kind: Model41 = MODELS.includes(saved as Model41) ? (saved as Model41) : 'cx41'
let model = new Calc41Model(kind)
let sound = loadJSON<boolean>(SOUND_KEY) ?? false
let audio: AudioContext | null = null

function beep(): void {
  if (!sound) return
  try {
    audio ??= new AudioContext()
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.frequency.value = 1900
    gain.gain.value = 0.05
    osc.connect(gain).connect(audio.destination)
    osc.start()
    osc.stop(audio.currentTime + 0.07)
  } catch {
    /* no audio available */
  }
}

// ---- DOM

const app = document.getElementById('app')!
const lcd = createAlphaLcd()

const switches = document.createElement('div')
switches.className = 'switches'
const switchButtons = new Map<string, HTMLButtonElement>()
for (const [label, id] of [['USER', 'user'], ['PRGM', 'prgm'], ['ALPHA', 'alpha']] as const) {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'switch'
  b.textContent = label
  b.addEventListener('click', () => model.press(id))
  switches.append(b)
  switchButtons.set(id, b)
}

const keypad = document.createElement('div')
keypad.className = 'keys41'
const caps = new Map<string, HTMLButtonElement>()
for (const spec of KEYS) {
  const cell = document.createElement('div')
  cell.className = 'k41'
  cell.style.setProperty('--c', String(spec.col))
  cell.style.setProperty('--r', String(spec.row))
  if (spec.role === 'enter') cell.classList.add('wide')
  const gold = document.createElement('div')
  gold.className = 'gold'
  gold.textContent = spec.shiftLabel ?? ' '
  const cap = document.createElement('button')
  cap.type = 'button'
  cap.className = `cap41 role-${spec.role}`
  cap.dataset.key = spec.id
  cap.setAttribute('aria-label', spec.label === '' ? 'Shift' : spec.label)
  const main = document.createElement('span')
  main.className = 'main'
  main.textContent = spec.label
  const front = document.createElement('span')
  front.className = 'front'
  front.textContent = spec.alpha.trim()
  const top = document.createElement('span')
  top.className = 'top'
  top.append(main)
  cap.append(top, front)
  cap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    cap.classList.add('down')
    model.press(spec.id)
  })
  const release = () => cap.classList.remove('down')
  cap.addEventListener('pointerup', release)
  cap.addEventListener('pointerleave', release)
  cap.addEventListener('pointercancel', release)
  cap.addEventListener('contextmenu', (e) => e.preventDefault())
  cap.addEventListener('keydown', (e) => {
    // Space / Enter on a focused cap should not also fire the global PC-keyboard map.
    if (e.key === ' ' || e.key === 'Enter') e.stopPropagation()
  })
  cell.append(gold, cap)
  keypad.append(cell)
  caps.set(spec.id, cap)
}

const panel = document.createElement('div')
panel.className = 'panel41'
panel.append(keypad)
const lip = document.createElement('div')
lip.className = 'lcd-lip41'
lip.append(lcd.el)
const bezel = document.createElement('div')
bezel.className = 'bezel41'
const badge = document.createElement('div')
badge.className = 'badge'
badge.innerHTML = '<span class="badge-model"><span></span></span>'
const modelBadge = badge.querySelector<HTMLElement>('.badge-model span')!
bezel.append(lip, badge)
const caseEl = document.createElement('div')
caseEl.className = 'case case41'
caseEl.append(bezel, switches, panel)
const fit = document.createElement('div')
fit.className = 'fit'
fit.append(caseEl)

// Toolbar: back link, model switch, modules, sound, reset.
const toolbar = document.createElement('div')
toolbar.className = 'toolbar'
const back = document.createElement('a')
back.href = '../'
back.textContent = '← Calculators'
const seg = document.createElement('div')
seg.className = 'seg'
seg.setAttribute('role', 'group')
seg.setAttribute('aria-label', 'Model')
const segButtons = new Map<Model41, HTMLButtonElement>()
for (const m of MODELS) {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = MODEL_INFO[m].badge
  b.title = MODEL_INFO[m].title
  b.addEventListener('click', () => switchModel(m))
  seg.append(b)
  segButtons.set(m, b)
}
const soundButton = document.createElement('button')
soundButton.type = 'button'
soundButton.className = 'toggle'
soundButton.textContent = 'Sound'
soundButton.addEventListener('click', () => {
  sound = !sound
  saveJSON(SOUND_KEY, sound)
  soundButton.setAttribute('aria-pressed', String(sound))
  if (sound) beep()
})
soundButton.setAttribute('aria-pressed', String(sound))
const resetButton = document.createElement('button')
resetButton.type = 'button'
resetButton.className = 'toggle'
resetButton.textContent = 'Reset'
resetButton.addEventListener('click', () => {
  if (confirm(`Reset the ${MODEL_INFO[kind].badge}, clearing its registers, program and assignments?`)) model.reset()
})
toolbar.append(back, seg, soundButton, resetButton)

const modulesBar = document.createElement('div')
modulesBar.className = 'modules'
const moduleBoxes = new Map<string, HTMLInputElement>()
const modulesLabel = document.createElement('span')
modulesLabel.textContent = 'Modules:'
modulesBar.append(modulesLabel)
for (const m of ALL_MODULES) {
  const label = document.createElement('label')
  const box = document.createElement('input')
  box.type = 'checkbox'
  box.addEventListener('change', () => model.plug(m.name, box.checked))
  label.append(box, ' ' + m.name)
  modulesBar.append(label)
  moduleBoxes.set(m.name, box)
}

const note = document.createElement('p')
note.className = 'note'
note.innerHTML =
  'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd> digits, <kbd>Return</kbd> ENTER↑, <kbd>Backspace</kbd> ←, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, ' +
  '<kbd>E</kbd> EEX, <kbd>C</kbd> CHS, <kbd>S</kbd> STO, <kbd>R</kbd> RCL, <kbd>X</kbd> x⇄y, <kbd>F</kbd> shift (gold), <kbd>Space</kbd> R/S, ' +
  '<kbd>U</kbd> USER, <kbd>P</kbd> PRGM, <kbd>A</kbd> ALPHA (in ALPHA mode, or when naming a label, letters type directly; click the ALPHA switch to leave). ' +
  'Your calculator keeps its memory in this browser between visits.<br>' +
  'These are independent reimplementations, written from scratch. They contain no ROM, firmware or other code from Hewlett-Packard, and are not products of, or affiliated with, Hewlett-Packard. ' +
  'Key positions and legends are approximations that have not been checked against a handbook.'

const stage = document.createElement('div')
stage.className = 'stage'
const col = document.createElement('div')
col.className = 'main-col'
col.append(toolbar, modulesBar, fit, note)
stage.append(col)
app.append(stage)

// ---- Rendering

function render(): void {
  const c = model.calc
  const l = c.lcd
  lcd.update(l)
  modelBadge.textContent = MODEL_INFO[kind].badge
  switchButtons.get('user')!.classList.toggle('on', c.userMode)
  switchButtons.get('prgm')!.classList.toggle('on', c.prgm)
  switchButtons.get('alpha')!.classList.toggle('on', c.alphaMode)
  caps.get(idForPlain('SHIFT')!)!.classList.toggle('lit', c.shift)
  for (const [m, b] of segButtons) b.setAttribute('aria-pressed', String(m === kind))
  const builtIn = MODEL_INFO[kind].builtInModules
  for (const [name, box] of moduleBoxes) {
    box.checked = c.modules.includes(name)
    box.disabled = builtIn.includes(name)
  }
  document.title = MODEL_INFO[kind].badge
}

function bind(m: Calc41Model): void {
  m.onChange = render
  m.onBeep = beep
}

function switchModel(next: Model41): void {
  if (next === kind) return
  model.stop()
  model.save()
  kind = next
  saveJSON(MODEL_KEY, kind)
  model = new Calc41Model(kind)
  bind(model)
  render()
}

bind(model)

// ---- PC keyboard

const PLAIN: Record<string, string> = {
  '+': '+', '-': '-', '*': '×', '/': '÷', '.': '·', e: 'EEX', c: 'CHS', s: 'STO', r: 'RCL', x: 'X<>Y', f: 'SHIFT', ' ': 'R/S',
}
const SWITCH_KEYS: Record<string, string> = { p: 'prgm', u: 'user', a: 'alpha' }

function flash(id: string): void {
  const cap = caps.get(id)
  if (!cap) return
  cap.classList.add('down')
  setTimeout(() => cap.classList.remove('down'), 90)
}

function fire(id: string | null): boolean {
  if (id === null) return false
  flash(id)
  model.press(id)
  return true
}

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const target = e.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return
  const c = model.calc
  if (e.key === 'Enter') {
    e.preventDefault()
    fire(idForPlain('ENTER↑'))
    return
  }
  if (e.key === 'Backspace' || e.key === 'Delete') {
    e.preventDefault()
    fire(idForPlain('←'))
    return
  }
  if (e.key.length !== 1) return
  const typing = c.alphaMode || c.prompt?.naming != null || (c.prompt?.mode ?? 0) >= 2
  const code = e.key.charCodeAt(0)
  if (typing && code >= 32 && code < 127) {
    e.preventDefault()
    model.type(e.key.toUpperCase())
    return
  }
  const k = e.key.toLowerCase()
  if (/^[0-9]$/.test(k)) {
    e.preventDefault()
    fire(idForPlain(k))
  } else if (k in SWITCH_KEYS) {
    e.preventDefault()
    model.press(SWITCH_KEYS[k]!)
  } else if (k in PLAIN) {
    e.preventDefault()
    fire(idForPlain(PLAIN[k]!))
  }
})

render()
registerServiceWorker('../')

// Exposed for automated checks and debugging.
;(window as unknown as { calc41: unknown }).calc41 = {
  get calc() { return model.calc },
  press: (id: string) => model.press(id),
}
