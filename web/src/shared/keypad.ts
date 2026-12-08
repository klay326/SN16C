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

/** Legend markup: `{x}` italic serif variable, `|I|` upright serif letter, `[n]` subscript. */
export function legend(text: string): DocumentFragment {
  const frag = document.createDocumentFragment()
  const re = /\{(.+?)\}|\|(.+?)\||\[(.+?)\]/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) frag.append(text.slice(last, m.index))
    if (m[1] !== undefined) {
      const i = document.createElement('i')
      i.className = 'var'
      i.textContent = m[1]
      frag.append(i)
    } else if (m[2] !== undefined) {
      const s = document.createElement('span')
      s.className = 'up'
      s.textContent = m[2]
      frag.append(s)
    } else if (m[3] !== undefined) {
      const s = document.createElement('sub')
      s.textContent = m[3]
      frag.append(s)
    }
    last = m.index + m[0].length
  }
  if (last < text.length) frag.append(text.slice(last))
  return frag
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

  // Three grid rows per key row: group title, f legends, caps.
  const titleRow = (r: number) => r * 3 + 1
  const labelRow = (r: number) => r * 3 + 2
  const capRow = (r: number) => r * 3 + 3

  for (const g of opts.groups) {
    const box = document.createElement('div')
    box.className = 'group'
    const row = g.hasLabelsBelow ? titleRow(g.row) : labelRow(g.row)
    box.style.gridRow = String(row)
    box.style.gridColumn = `${g.firstCol + 1} / ${g.lastCol + 2}`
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
      f.style.gridRow = String(labelRow(spec.row))
      f.style.gridColumn = String(spec.col + 1)
      f.appendChild(legend(spec.f))
      el.appendChild(f)
    }
    const button = document.createElement('button')
    button.type = 'button'
    button.className = `cap cap-${spec.variant ?? 'dark'}`
    button.dataset.key = spec.key
    button.style.gridRow = `${capRow(spec.row)} / span ${rows === 1 ? 1 : (rows - 1) * 3 + 1}`
    button.style.gridColumn = String(spec.col + 1)
    const main = document.createElement('span')
    main.className = 'main'
    main.appendChild(legend(spec.label))
    button.appendChild(main)
    if (spec.g) {
      const g = document.createElement('span')
      g.className = 'glabel'
      g.appendChild(legend(spec.g))
      button.appendChild(g)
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
