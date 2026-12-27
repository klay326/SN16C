// Page shell for the Classic-series models: case, LED window, keys, toolbar, stack panel,
// physical keyboard and saved state.
import { createRowsPanel } from '../shared/panel'
import { registerServiceWorker } from '../shared/pwa'
import { loadJSON, saveJSON } from '../shared/storage'
import { createLed } from './led'
import './classic.css'

export interface ClassicKey<K extends string> {
  key: K
  label: string
  /** Shifted function, printed in gold above the key. */
  f?: string
  /** Second shifted function, printed in blue. */
  g?: string
  /** Third shifted function, printed on the face of the key. */
  h?: string
  /** Accessible name when the label is a symbol. */
  name?: string
  /** 'dark', 'blue' or 'light' cap, plus 'num', 'op' or 'enter' for the wider keys. */
  cls: string
}

export interface ClassicHost<K extends string> {
  model: string
  storageKey: string
  keys: ClassicKey<K>[]
  keyboard: Record<string, K>
  keyboardHelp: string
  press(key: K): void
  /** A model with its own display draws it here instead of the LED window. */
  screen?: { el: HTMLElement; render(): void }
  display(): { mantissa: string; exponent: string; blinking: boolean }
  stack: { names: string[]; values(): string[] }
  reset(): void
  /** Line under the stack panel's title, e.g. the angle mode. */
  info?(): string
  snapshot(): unknown
  /** A prefix key to outline while it is waiting. */
  armed?(): K | null
  /** A mode switch under the display. */
  modes?: { names: string[]; current(): number; set(index: number): void }
  /** Called every few milliseconds; do any timed work and return whether the display changed. */
  tick?(): boolean
  /** Anything a model adds under the calculator; `refresh` redraws and saves after it changes state. */
  extra?(refresh: () => void): HTMLElement
}

export function mountClassic<K extends string>(host: ClassicHost<K>): void {
  const led = createLed()
  const panel = createRowsPanel('Stack', host.stack.names)

  const keys = document.createElement('div')
  keys.className = 'classic-keys'
  const buttons = new Map<K, HTMLButtonElement>()
  for (const spec of host.keys) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = `ck ${spec.cls}`
    b.dataset.key = spec.key
    b.textContent = spec.label
    if (spec.f || spec.g) {
      const legend = document.createElement('span')
      legend.className = 'ck-legend'
      legend.setAttribute('aria-hidden', 'true')
      for (const [text, cls] of [[spec.f, 'ck-f'], [spec.g, 'ck-g']] as const) {
        if (!text) continue
        const part = document.createElement('span')
        part.className = cls
        part.textContent = text
        legend.appendChild(part)
      }
      b.appendChild(legend)
    }
    if (spec.h) {
      const face = document.createElement('span')
      face.className = 'ck-h'
      face.setAttribute('aria-hidden', 'true')
      face.textContent = spec.h
      b.classList.add('has-h')
      b.appendChild(face)
    }
    b.setAttribute('aria-label', spec.name ?? spec.label)
    const release = () => b.classList.remove('down')
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      b.classList.add('down')
    })
    b.addEventListener('pointerup', release)
    b.addEventListener('pointerleave', release)
    b.addEventListener('pointercancel', release)
    b.addEventListener('click', () => press(spec.key))
    buttons.set(spec.key, b)
    keys.appendChild(b)
  }

  const window_ = document.createElement('div')
  window_.className = 'classic-window'
  window_.appendChild(host.screen?.el ?? led.el)
  if (host.screen) window_.classList.add('own-screen')
  const plate = document.createElement('div')
  plate.className = 'classic-plate'
  plate.textContent = host.model
  const body = document.createElement('div')
  body.className = host.keys.some((k) => k.f || k.g || k.h) ? 'classic has-f' : 'classic'
  body.append(window_, keys, plate)
  const modeButtons: HTMLButtonElement[] = []
  if (host.modes) {
    const modes = host.modes
    const bar = document.createElement('div')
    bar.className = 'classic-modes'
    bar.setAttribute('role', 'group')
    bar.setAttribute('aria-label', 'Mode')
    modes.names.forEach((name, i) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = name
      b.addEventListener('click', () => {
        modes.set(i)
        render()
        saveJSON(host.storageKey, host.snapshot())
      })
      modeButtons.push(b)
      bar.appendChild(b)
    })
    body.insertBefore(bar, keys)
  }
  const fit = document.createElement('div')
  fit.className = 'fit'
  fit.appendChild(body)

  const toolbar = document.createElement('div')
  toolbar.className = 'toolbar'
  const back = document.createElement('a')
  back.href = '../'
  back.textContent = '← Calculators'
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.className = 'toggle'
  toggle.textContent = 'Stack'
  const reset = document.createElement('button')
  reset.type = 'button'
  reset.className = 'toggle'
  reset.textContent = 'Reset'
  toolbar.append(back, toggle, reset)

  const note = document.createElement('p')
  note.className = 'note'
  note.innerHTML =
    `${host.keyboardHelp}<br>These are independent reimplementations, written from scratch from the originals’ published handbooks. ` +
    'They contain no ROM, firmware or other code from the original maker, and are not products of, or affiliated with, Hewlett-Packard.'

  const stage = document.createElement('div')
  stage.className = 'stage'
  const main = document.createElement('div')
  main.className = 'main-col classic-col'
  main.append(toolbar, fit)
  if (host.extra) {
    main.appendChild(host.extra(() => {
      render()
      saveJSON(host.storageKey, host.snapshot())
    }))
  }
  main.appendChild(note)
  stage.append(main, panel.el)
  document.getElementById('app')!.appendChild(stage)

  const panelKey = `${host.storageKey}.panel`
  function setPanel(open: boolean): void {
    stage.classList.toggle('stack-open', open)
    toggle.setAttribute('aria-pressed', String(open))
    saveJSON(panelKey, open)
  }
  setPanel(loadJSON<boolean>(panelKey) ?? window.matchMedia('(min-width: 1000px)').matches)
  toggle.addEventListener('click', () => setPanel(!stage.classList.contains('stack-open')))

  function render(): void {
    if (host.screen) host.screen.render()
    else {
      const d = host.display()
      led.update(d.mantissa, d.exponent, d.blinking, d.blinking ? 'Error' : `${d.mantissa} ${d.exponent}`.trim())
    }
    panel.update(host.info?.() ?? '', host.stack.values())
    const armed = host.armed?.() ?? null
    for (const [key, b] of buttons) b.classList.toggle('armed', key === armed)
    modeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === host.modes!.current())))
  }

  function press(key: K): void {
    host.press(key)
    render()
    saveJSON(host.storageKey, host.snapshot())
  }

  reset.addEventListener('click', () => {
    if (!confirm('Reset the calculator, clearing its registers?')) return
    host.reset()
    render()
    saveJSON(host.storageKey, host.snapshot())
  })

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.target instanceof HTMLInputElement) return
    const key = host.keyboard[e.key.length === 1 ? e.key.toLowerCase() : e.key]
    if (!key) return
    e.preventDefault()
    press(key)
  })

  const tick = host.tick
  if (tick) {
    window.setInterval(() => {
      if (tick()) render()
    }, 40)
    window.addEventListener('pagehide', () => saveJSON(host.storageKey, host.snapshot()))
  }

  render()
  registerServiceWorker('../')
}
