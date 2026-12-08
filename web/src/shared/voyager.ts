// Page shell shared by the Voyager-style models (12C, 10C, 11C, 15C): dark case, LCD bezel, keypad,
// toolbar, physical-keyboard map, program-run loop and localStorage persistence. The model supplies
// its engine through a `VoyagerHost`.
import { createKeypad, type KeyGroup, type KeySpec } from './keypad'
import { createLcd, type Annunciator, type LcdCell } from './lcd'
import { registerServiceWorker } from './pwa'
import { saveJSON } from './storage'
import './voyager.css'

export interface VoyagerDisplay {
  cells: LcdCell[]
  annunciators: Annunciator[]
}

/** What a model has to provide. Keys are the engine's own key ids. */
export interface VoyagerHost<K extends string> {
  /** Page title and case badge, e.g. "SN-12C". */
  name: string
  /** Small caption beside the badge, e.g. "FINANCIAL". */
  tagline: string
  /** What the model is, for the footer note ("an independent … emulator"). */
  blurb: string
  storageKey: string
  specs: KeySpec<K>[]
  groups: KeyGroup[]
  /** `KeyboardEvent.key` (lower-cased when one character long) → key. */
  keyboard: Record<string, K>
  /** HTML shown under the calculator listing the PC keyboard shortcuts. */
  keyboardHelp: string
  /** Presses and releases a key. */
  press(key: K): void
  display(): VoyagerDisplay
  /** Serialisable state to keep in localStorage. */
  snapshot(): unknown
  /** Back to a freshly powered-up machine. */
  reset(): void
  // Program running: any key stops a program (the engine does that in `press`).
  isRunning(): boolean
  /** Runs one small batch of program lines; 'pause' means PSE (show X for a moment, then `resume`). */
  run(): 'continue' | 'pause' | 'done'
  resume(): void
  /** Optional extra panel (stack, registers) updated after every change. */
  panel?: { el: HTMLElement; update(): void }
}

export interface VoyagerApp<K extends string> {
  press(key: K): void
}

const PAUSE_MS = 1000
const BATCH_DELAY_MS = 15

export function mountVoyager<K extends string>(host: VoyagerHost<K>, root = '../'): VoyagerApp<K> {
  const lcdView = createLcd()
  const keypad = createKeypad<K>({
    specs: host.specs,
    groups: host.groups,
    onDown: (key) => press(key),
    onUp: () => {},
  })

  const app = document.getElementById('app')!
  const body = document.createElement('div')
  body.className = 'case'
  const badge = document.createElement('div')
  badge.className = 'badge'
  const brand = document.createElement('span')
  brand.className = 'brand'
  brand.textContent = host.name
  const model = document.createElement('span')
  model.className = 'model'
  model.textContent = host.tagline
  badge.append(brand, model)
  const bezel = document.createElement('div')
  bezel.className = 'bezel'
  bezel.appendChild(lcdView.el)
  body.append(badge, bezel, keypad.el)

  const toolbar = document.createElement('div')
  toolbar.className = 'toolbar'
  const back = document.createElement('a')
  back.href = root
  back.textContent = '← Calculators'
  toolbar.appendChild(back)
  let panelButton: HTMLButtonElement | null = null
  if (host.panel) {
    panelButton = document.createElement('button')
    panelButton.type = 'button'
    panelButton.className = 'toggle'
    panelButton.textContent = 'Stack'
    toolbar.appendChild(panelButton)
  }
  const resetButton = document.createElement('button')
  resetButton.type = 'button'
  resetButton.className = 'toggle'
  resetButton.textContent = 'Reset'
  toolbar.appendChild(resetButton)

  const note = document.createElement('p')
  note.className = 'note'
  note.innerHTML =
    `${host.keyboardHelp}<br>${host.name} is ${host.blurb}, written from scratch from the original’s published handbook. ` +
    'It contains no ROM, firmware or other code from the original maker, and it is not a product of, or affiliated with, Hewlett-Packard.'

  const stage = document.createElement('div')
  stage.className = 'stage'
  const main = document.createElement('div')
  main.className = 'main-col'
  main.append(toolbar, body, note)
  stage.appendChild(main)
  if (host.panel) stage.appendChild(host.panel.el)
  app.appendChild(stage)

  const panelKey = `${host.storageKey}.panel`
  function setPanel(open: boolean): void {
    stage.classList.toggle('stack-open', open)
    panelButton?.setAttribute('aria-pressed', String(open))
    saveJSON(panelKey, open)
  }
  if (host.panel && panelButton) {
    let saved: boolean | null = null
    try {
      const raw = localStorage.getItem(panelKey)
      saved = raw === null ? null : (JSON.parse(raw) as boolean)
    } catch {
      saved = null
    }
    setPanel(saved ?? window.matchMedia('(min-width: 1000px)').matches)
    panelButton.addEventListener('click', () => setPanel(!stage.classList.contains('stack-open')))
  }

  let token = 0

  function render(): void {
    const d = host.display()
    lcdView.update(d.cells, d.annunciators)
    host.panel?.update()
  }

  function save(): void {
    saveJSON(host.storageKey, host.snapshot())
  }

  resetButton.addEventListener('click', () => {
    if (!confirm('Reset the calculator, clearing its registers and program?')) return
    token++
    host.reset()
    render()
    save()
  })

  function press(key: K): void {
    token++
    host.press(key)
    render()
    save()
    runProgram()
  }

  /** Steps a running program in small batches so the display stays live and any key can stop it. */
  function runProgram(): void {
    if (!host.isRunning()) return
    const mine = ++token
    const tick = (): void => {
      if (mine !== token) return
      const state = host.run()
      render()
      if (state === 'done') {
        save()
        return
      }
      if (state === 'pause') {
        setTimeout(() => {
          if (mine !== token) return
          host.resume()
          tick()
        }, PAUSE_MS)
      } else {
        setTimeout(tick, BATCH_DELAY_MS)
      }
    }
    tick()
  }

  // Physical keyboard.
  const physical = new Map<string, K>()
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
    const target = e.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
    const key = host.keyboard[e.key.length === 1 ? e.key.toLowerCase() : e.key]
    if (!key) return
    e.preventDefault()
    physical.set(e.code, key)
    keypad.setDown(key, true)
    press(key)
  })
  window.addEventListener('keyup', (e) => {
    const key = physical.get(e.code)
    if (!key) return
    physical.delete(e.code)
    keypad.setDown(key, false)
  })
  window.addEventListener('blur', () => {
    for (const key of physical.values()) keypad.setDown(key, false)
    physical.clear()
  })

  render()
  registerServiceWorker(root)
  return { press }
}
