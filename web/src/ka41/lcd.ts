// The 41's display as SVG: twelve 14-segment character cells with a point, comma or colon after
// each, over a row of annunciators. Drawn from scratch (port of HP41/LCD41.swift); the segment
// shapes are approximations, not measurements of the real glass.

import type { Lcd41, LcdCell41 } from '../engine41/types'

const SVGNS = 'http://www.w3.org/2000/svg'
const CELLS = 12
const PITCH = 25
const W = 15
const H = 26
const LEFT = 14
const TOP = 12
const STROKE = 2.6
const SLANT = 0.1
export const LCD_WIDTH = LEFT * 2 + PITCH * CELLS - 6
export const LCD_HEIGHT = 62

// Segments: a top, b upper right, c lower right, d bottom, e lower left, f upper left,
// g left middle, G right middle, h/i/j the three upper spokes, k/l/m the three lower.
const TABLE: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abdegG', '3': 'abcdgG', '4': 'bcfgG', '5': 'acdfgG',
  '6': 'acdefgG', '7': 'abc', '8': 'abcdefgG', '9': 'abcdfgG',
  A: 'abcefgG', B: 'abcdilG', C: 'adef', D: 'abcdil', E: 'adefgG', F: 'aefgG',
  G: 'acdefG', H: 'bcefgG', I: 'adil', J: 'bcde', K: 'efgjm', L: 'def',
  M: 'bcefhj', N: 'bcefhm', O: 'abcdef', P: 'abefgG', Q: 'abcdefm', R: 'abefgGm',
  S: 'acdfgG', T: 'ail', U: 'bcdef', V: 'efjk', W: 'bcefkm', X: 'hjkm',
  Y: 'hjl', Z: 'adjk',
  '-': 'gG', '+': 'gGil', '*': 'ghijklmG', '/': 'jk', '=': 'dgG', '<': 'jm', '>': 'hk',
  '?': 'abGl', _: 'd', '(': 'adef', ')': 'abcd', '[': 'adef', ']': 'abcd', "'": 'i',
  '"': 'bi', '!': 'il', '%': 'fcgGjk', $: 'acdfgGil', '#': 'bcdgGil', '&': 'adeghm',
  '@': 'abdegGi', '^': 'hj', '↑': 'ihj', 'Σ': 'adhk', '÷': 'gGil', '×': 'hjkm', '°': 'abfg',
  'π': 'abfil', '√': 'bcjk', '≠': 'gGjk', '≤': 'gdjm', '≥': 'gdhk', '⊢': 'efgil',
}

export function segmentsFor(ch: string): string {
  return TABLE[ch.toUpperCase()] ?? ''
}

const ALL = [...'abcdefgGhijklm']

function points(name: string): [number, number, number, number] {
  const w = W, h = H, mx = w / 2, my = h / 2, t = STROKE / 2
  switch (name) {
    case 'a': return [t + 1, t, w - t - 1, t]
    case 'b': return [w - t, t + 1.5, w - t, my - 1.5]
    case 'c': return [w - t, my + 1.5, w - t, h - t - 1.5]
    case 'd': return [t + 1, h - t, w - t - 1, h - t]
    case 'e': return [t, my + 1.5, t, h - t - 1.5]
    case 'f': return [t, t + 1.5, t, my - 1.5]
    case 'g': return [t + 1, my, mx - 1.5, my]
    case 'G': return [mx + 1.5, my, w - t - 1, my]
    case 'h': return [t + 2.5, t + 3, mx - 2, my - 3]
    case 'i': return [mx, t + 2.5, mx, my - 2.5]
    case 'j': return [w - t - 2.5, t + 3, mx + 2, my - 3]
    case 'k': return [t + 2.5, h - t - 3, mx - 2, my + 3]
    case 'l': return [mx, my + 2.5, mx, h - t - 2.5]
    default: return [w - t - 2.5, h - t - 3, mx + 2, my + 3] // m
  }
}

function segmentPath(name: string): string {
  const [x1, y1, x2, y2] = points(name)
  const lean = (x: number, y: number) => `${(x + (H - y) * SLANT).toFixed(2)} ${y.toFixed(2)}`
  return `M${lean(x1, y1)}L${lean(x2, y2)}`
}

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVGNS, tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
  return e
}

interface CellView {
  segs: Map<string, { on: SVGPathElement; shadow: SVGPathElement }>
  dot: SVGElement
  comma: SVGElement
  colon: SVGElement
}

const ANNUNCIATORS: Array<[string, (l: Lcd41) => boolean, number]> = [
  ['USER', (l) => l.user, 0], ['GRAD', (l) => l.grad, 40], ['RAD', (l) => l.rad, 78], ['SHIFT', (l) => l.shift, 108],
  ['0', (l) => l.flags[0]!, 160], ['1', (l) => l.flags[1]!, 176], ['2', (l) => l.flags[2]!, 192],
  ['3', (l) => l.flags[3]!, 208], ['4', (l) => l.flags[4]!, 224], ['PRGM', (l) => l.prgm, 244],
  ['ALPHA', (l) => l.alpha, 280],
]

export interface AlphaLcd {
  el: SVGSVGElement
  update(lcd: Lcd41): void
}

export function createAlphaLcd(): AlphaLcd {
  const svg = el('svg', { viewBox: `0 0 ${LCD_WIDTH} ${LCD_HEIGHT}`, class: 'lcd41', role: 'img', 'aria-label': 'Calculator display' })
  const glass = el('linearGradient', { id: 'lcd41-glass', x1: 0, y1: 0, x2: 0, y2: 1 })
  for (const [o, c] of [[0, '#808a7a'], [0.5, '#8a948a'], [1, '#8c968a']] as const) glass.append(el('stop', { offset: o, 'stop-color': c }))
  const defs = el('defs')
  defs.append(glass)
  svg.append(defs, el('rect', { width: LCD_WIDTH, height: LCD_HEIGHT, fill: 'url(#lcd41-glass)' }))

  const cells: CellView[] = []
  for (let i = 0; i < CELLS; i++) {
    const g = el('g', { transform: `translate(${LEFT + i * PITCH} ${TOP})` })
    const segs = new Map<string, { on: SVGPathElement; shadow: SVGPathElement }>()
    for (const name of ALL) {
      const d = segmentPath(name)
      g.append(el('path', { d, class: 'seg-ghost' }))
    }
    for (const name of ALL) {
      const d = segmentPath(name)
      const shadow = el('path', { d, class: 'seg-shadow', transform: 'translate(0.7 0.7)' })
      const on = el('path', { d, class: 'seg-on' })
      shadow.style.display = 'none'
      on.style.display = 'none'
      g.append(shadow, on)
      segs.set(name, { on, shadow })
    }
    const x = W + 2.4
    const base = H
    const dot = el('circle', { cx: x + 1.4, cy: base - 1.6, r: 1.4, class: 'seg-ink' })
    const colon = el('g', { class: 'seg-ink' })
    colon.append(el('circle', { cx: x + 1.4, cy: base - 15.6, r: 1.4 }), el('circle', { cx: x + 1.4, cy: base - 3.6, r: 1.4 }))
    const comma = el('g', { class: 'seg-ink' })
    comma.append(el('circle', { cx: x + 1.4, cy: base - 1.6, r: 1.4 }), el('path', { d: `M${x + 2} ${base - 0.5}L${x - 0.8} ${base + 4.5}L${x + 0.6} ${base + 4.5}L${x + 2.8} ${base - 0.5}Z` }))
    for (const e of [dot, comma, colon]) e.style.display = 'none'
    g.append(dot, comma, colon)
    svg.append(g)
    cells.push({ segs, dot, comma, colon })
  }

  const labels = ANNUNCIATORS.map(([text, , x]) => {
    const t = el('text', { x: LEFT + x, y: LCD_HEIGHT - 6, class: 'lcd41-ann' })
    t.textContent = text
    t.style.display = 'none'
    svg.append(t)
    return t
  })

  // A soft shadow under the bezel edge.
  const shade = el('linearGradient', { id: 'lcd41-shade', x1: 0, y1: 0, x2: 0, y2: 1 })
  shade.append(el('stop', { offset: 0, 'stop-color': '#000', 'stop-opacity': 0.32 }), el('stop', { offset: 1, 'stop-color': '#000', 'stop-opacity': 0 }))
  defs.append(shade)
  svg.append(el('rect', { width: LCD_WIDTH, height: 8, fill: 'url(#lcd41-shade)' }))

  return {
    el: svg,
    update(lcd) {
      for (let i = 0; i < CELLS; i++) {
        const cell: LcdCell41 | undefined = lcd.cells[i]
        const view = cells[i]!
        const lit = new Set(cell ? segmentsFor(cell.ch) : '')
        for (const [name, s] of view.segs) {
          const show = lit.has(name) ? '' : 'none'
          s.on.style.display = show
          s.shadow.style.display = show
        }
        const tail = cell?.tail ?? null
        view.dot.style.display = tail === '.' ? '' : 'none'
        view.comma.style.display = tail === ',' ? '' : 'none'
        view.colon.style.display = tail === ':' ? '' : 'none'
      }
      ANNUNCIATORS.forEach(([, on], i) => {
        labels[i]!.style.display = on(lcd) ? '' : 'none'
      })
    },
  }
}
