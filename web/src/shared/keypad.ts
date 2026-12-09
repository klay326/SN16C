// Engine-agnostic keyboard panel: a grid of key caps with gold f legends above and blue g legends
// on the face, bracketed groups, hold-key behaviour via pointer events.

export interface KeySpec<K extends string = string> {
  key: K
  label: string
  f?: string
  g?: string
  row: number
  col: number
  /** Taller keys (ENTER) span this many key rows. */
  rowSpan?: number
  /** Cap colour: the f prefix key is gold, the g prefix key blue. */
  variant?: 'dark' | 'f' | 'g'
}

export interface KeyGroup {
  title: string
  row: number
  firstCol: number
  lastCol: number
  /** True when the keys below also carry their own gold legends under the bracket. */
  hasLabelsBelow: boolean
}

const SVGNS = 'http://www.w3.org/2000/svg'

function svg(cls: string, view: string, d: string, filled: boolean): SVGSVGElement {
  const el = document.createElementNS(SVGNS, 'svg')
  el.setAttribute('class', cls)
  el.setAttribute('viewBox', view)
  el.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(SVGNS, 'path')
  path.setAttribute('d', d)
  if (!filled) {
    path.setAttribute('fill', 'none')
    path.setAttribute('stroke', 'currentColor')
    path.setAttribute('stroke-width', '8.5')
  } else {
    path.setAttribute('fill', 'currentColor')
  }
  el.appendChild(path)
  return el
}

function variable(text: string): HTMLElement {
  const i = document.createElement('i')
  i.className = 'var'
  i.textContent = text
  return i
}

/**
 * Legend markup: `{x}` italic serif variable, `|I|` upright serif letter, `[n]` subscript.
 * `≷` (exchange), `↓` / `↑` (solid arrows) and `√{x}` (radical over its group) are drawn as shapes,
 * as in the Swift app, because no common font has the Voyager forms.
 */
export function legend(text: string): DocumentFragment {
  const frag = document.createDocumentFragment()
  const re = /\{(.+?)\}|\|(.+?)\||\[(.+?)\]|≷|↓|↑|√(?:\{(.+?)\})?/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) frag.append(text.slice(last, m.index))
    if (m[1] !== undefined) {
      frag.append(variable(m[1]))
    } else if (m[2] !== undefined) {
      const s = document.createElement('span')
      s.className = 'up'
      s.textContent = m[2]
      frag.append(s)
    } else if (m[3] !== undefined) {
      const s = document.createElement('sub')
      s.textContent = m[3]
      frag.append(s)
    } else if (m[0] === '≷') {
      frag.append(svg('glyph-exch', '0 0 46 80', 'M4 4L42 21L4 38M42 42L4 59L42 76', false))
    } else if (m[0] === '↓' || m[0] === '↑') {
      const a = svg('glyph-arrow', '0 0 50 72', 'M16.5 0H33.5V33.1H50L25 72L0 33.1H16.5Z', true)
      if (m[0] === '↑') a.classList.add('flip')
      frag.append(a)
    } else {
      const rad = document.createElement('span')
      rad.className = 'rad'
      rad.append(svg('glyph-rad', '0 0 40 76', 'M1 42L7 40L13 68L30 4H40', false))
      if (m[4] !== undefined) rad.append(variable(m[4]))
      frag.append(rad)
    }
    last = m.index + m[0].length
  }
  if (last < text.length) frag.append(text.slice(last))
  return frag
}

/** Keeps a legend's pieces together as one flex item. */
function wrap(frag: DocumentFragment): HTMLElement {
  const s = document.createElement('span')
  s.className = 'lg'
  s.appendChild(frag)
  return s
}

/** Legend size class: operators bold, f/g prefix letters, variable legends small, words medium, digits large. */
function mainSize(spec: KeySpec): string {
  if (spec.variant === 'f' || spec.variant === 'g') return 'm-shift'
  if (['+', '−', '×', '÷'].includes(spec.label)) return 'm-op'
  if (spec.label.includes('{')) return 'm-var'
  return spec.label.replace(/[{}|[\]]/g, '').length > 1 ? 'm-word' : 'm-digit'
}

export interface Keypad<K extends string> {
  el: HTMLElement
  buttons: Map<K, HTMLButtonElement>
  /** Visually press or release a key (for physical-keyboard input). */
  setDown(key: K, down: boolean): void
}

export function createKeypad<K extends string>(opts: {
  specs: KeySpec<K>[]
  groups: KeyGroup[]
  onDown: (key: K) => void
  onUp: (key: K) => void
}): Keypad<K> {
  const el = document.createElement('div')
  el.className = 'keypad'
  const buttons = new Map<K, HTMLButtonElement>()

  // Everything is placed in the Swift app's design units (CSS multiplies by --u): column pitch 74,
  // row pitch 88, f legend above its cap, bracket groups drawn over the legends.
  for (const g of opts.groups) {
    const box = document.createElement('div')
    box.className = 'group'
    box.style.setProperty('--c', String(g.firstCol))
    box.style.setProperty('--r', String(g.row))
    box.style.setProperty('--n', String(g.lastCol - g.firstCol))
    box.style.setProperty('--dy', g.hasLabelsBelow ? '-3' : '8')
    const span = document.createElement('span')
    span.textContent = g.title
    box.appendChild(span)
    el.appendChild(box)
  }

  for (const spec of opts.specs) {
    const rows = spec.rowSpan ?? 1
    if (spec.f) {
      const f = document.createElement('div')
      f.className = 'flabel'
      f.style.setProperty('--c', String(spec.col))
      f.style.setProperty('--r', String(spec.row))
      f.appendChild(wrap(legend(spec.f)))
      el.appendChild(f)
    }
    const button = document.createElement('button')
    button.type = 'button'
    button.className = `cap cap-${spec.variant ?? 'dark'}`
    button.dataset.key = spec.key
    button.style.setProperty('--c', String(spec.col))
    button.style.setProperty('--r', String(spec.row))
    button.style.setProperty('--span', String(rows))
    const face = document.createElement('span')
    face.className = 'face'
    const main = document.createElement('span')
    main.className = 'main'
    if (rows > 1) {
      // Tall ENTER key: the word runs down the cap, one letter per line.
      main.classList.add('m-tall')
      for (const ch of spec.label) {
        const l = document.createElement('span')
        l.textContent = ch
        main.appendChild(l)
      }
    } else {
      main.classList.add(mainSize(spec))
      main.appendChild(wrap(legend(spec.label)))
    }
    face.appendChild(main)
    button.appendChild(face)
    // ON is a single flat face; every other key has a front band, even without a g legend.
    if ((spec.key as string) !== 'on') {
      const g = document.createElement('span')
      g.className = 'glabel'
      if (spec.g) g.appendChild(wrap(legend(spec.g)))
      button.appendChild(g)
    } else {
      button.classList.add('cap-plain')
    }
    button.setAttribute('aria-label', spec.label.replace(/[{}|[\]]/g, ''))

    let down = false
    const release = () => {
      if (!down) return
      down = false
      button.classList.remove('down')
      opts.onUp(spec.key)
    }
    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || down) return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      down = true
      button.classList.add('down')
      opts.onDown(spec.key)
    })
    button.addEventListener('pointerup', release)
    button.addEventListener('pointercancel', release)
    button.addEventListener('lostpointercapture', release)
    button.addEventListener('contextmenu', (e) => e.preventDefault())
    el.appendChild(button)
    buttons.set(spec.key, button)
  }

  return {
    el,
    buttons,
    setDown(key, down) {
      buttons.get(key)?.classList.toggle('down', down)
    },
  }
}
