// The Voyager-style case shared by every model: a brushed-metal top plate holding the LCD in a
// bevelled lip and a plain model plate, and an inset keyboard panel with a silver frame.
// All sizes are CSS multiples of the Swift app's points (see voyager.css, `--u`).

export interface FaceOptions {
  /** Model number under the roundel, e.g. "16C". */
  model: string
  /** Full name for assistive tech and the tooltip, e.g. "16C computer scientist". */
  title: string
  lcd: Element
  keypad: HTMLElement
}

export function createFace(opts: FaceOptions): HTMLElement {
  const fit = document.createElement('div')
  fit.className = 'fit'
  const body = document.createElement('div')
  body.className = 'case'

  const plate = document.createElement('div')
  plate.className = 'plate'
  const lip = document.createElement('div')
  lip.className = 'lcd-lip'
  const glass = document.createElement('div')
  glass.className = 'lcd-glass'
  glass.appendChild(opts.lcd)
  lip.appendChild(glass)

  const badge = document.createElement('div')
  badge.className = 'badge'
  badge.title = opts.title
  const model = document.createElement('span')
  model.className = 'badge-model'
  const num = document.createElement('span')
  num.textContent = opts.model
  model.appendChild(num)
  badge.append(model)
  plate.append(lip, badge)

  const panel = document.createElement('div')
  panel.className = 'panel'
  panel.append(opts.keypad)

  body.append(plate, panel)
  fit.appendChild(body)
  return fit
}
