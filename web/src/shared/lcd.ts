// Seven-segment Voyager-style LCD, drawn as SVG from the geometry in SN16C/LCDView.swift.
// Geometry is in millimetres (Kinpo BF12A drawing) and scaled by the SVG viewBox.

export interface LcdCell {
  char: string
  dot: boolean
  comma: boolean
}

export interface Annunciator {
  label: string
  on: boolean
  /** Left edge in millimetres from the first digit. */
  x: number
}

const M = {
  viewWidth: 57.06,
  viewHeight: 12.5,
  firstDigitX: 3.82,
  digitTop: 3.31,
  pitch: 5.4,
  digitWidth: 3.28,
  digitHeight: 5.05,
  stroke: 0.8,
  gap: 0.13,
  slant: 0.0875,
  pointX: 3.5,
  pointSize: 0.95,
  pointLift: 0.38,
  tailDrop: 0.92,
  annunciatorBaseline: 11.63,
  annunciatorSize: 1.95,
  shadowOffset: 0.16,
}

type Pt = [number, number]

// Segments: a top, b upper-right, c lower-right, d bottom, e lower-left, f upper-left, g middle.
const SEGMENTS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg',
  '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg',
  A: 'abcefg', b: 'cdefg', C: 'adef', d: 'bcdeg', E: 'adefg',
  F: 'aefg', h: 'cefg', o: 'cdeg', r: 'eg', P: 'abefg', '-': 'g',
  // "running" is spelled with letters raised into the top half of each position.
  R: 'af', u: 'bfg', n: 'abf', i: 'b', g: 'abcdfg',
}

/** Shrinks a convex polygon by moving every edge inward by `distance`. */
function inset(points: Pt[], distance: number): Pt[] {
  const count = points.length
  let area = 0
  for (let i = 0; i < count; i++) {
    const p = points[i]!
    const q = points[(i + 1) % count]!
    area += p[0] * q[1] - q[0] * p[1]
  }
  const direction = area > 0 ? 1 : -1
  const edges = points.map((p, i) => {
    const q = points[(i + 1) % count]!
    const dx = q[0] - p[0]
    const dy = q[1] - p[1]
    const length = Math.hypot(dx, dy)
    const nx = (-dy / length) * direction
    const ny = (dx / length) * direction
    return { point: [p[0] + nx * distance, p[1] + ny * distance] as Pt, vector: [dx, dy] as Pt }
  })
  return points.map((_, i) => {
    const prev = edges[(i + count - 1) % count]!
    const next = edges[i]!
    const cross = prev.vector[0] * next.vector[1] - prev.vector[1] * next.vector[0]
    if (Math.abs(cross) < 1e-9) return next.point
    const dx = next.point[0] - prev.point[0]
    const dy = next.point[1] - prev.point[1]
    const along = (dx * next.vector[1] - dy * next.vector[0]) / cross
    return [prev.point[0] + prev.vector[0] * along, prev.point[1] + prev.vector[1] * along] as Pt
  })
}

const slanted = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [x + (M.digitHeight - y) * M.slant, y] as Pt)

const f2 = (n: number) => (Math.round(n * 1000) / 1000).toString()

/** Path data for a polygon, translated by (ox, oy). */
function poly(pts: Pt[], ox: number, oy: number): string {
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f2(x + ox)} ${f2(y + oy)}`).join('') + 'Z'
}

const SEGMENT_SHAPES: Record<string, Pt[]> = (() => {
  const t = M.stroke
  const h = M.digitHeight
  const w = M.digitWidth - h * M.slant
  const m = h / 2
  const tip = t * 0.15
  const outlines: Record<string, Pt[]> = {
    a: [[0, 0], [w, 0], [w - t, t], [t, t]],
    b: [[w, 0], [w, m], [w - t, m - t / 2], [w - t, t]],
    c: [[w, m], [w, h], [w - t, h - t], [w - t, m + t / 2]],
    d: [[t, h - t], [w - t, h - t], [w, h], [0, h]],
    e: [[0, m], [t, m + t / 2], [t, h - t], [0, h]],
    f: [[0, 0], [t, t], [t, m - t / 2], [0, m]],
    g: [[tip, m], [t, m - t / 2], [w - t, m - t / 2], [w - tip, m], [w - t, m + t / 2], [t, m + t / 2]],
  }
  const out: Record<string, Pt[]> = {}
  for (const [name, pts] of Object.entries(outlines)) out[name] = slanted(inset(pts, M.gap / 2))
  return out
})()

const POINT_SHAPE = (ox: number, oy: number): string => {
  const top = M.digitHeight - M.pointLift - M.pointSize
  const x = M.pointX + ox
  const y = top + oy
  const s = M.pointSize
  const r = 0.22
  return (
    `M${f2(x + r)} ${f2(y)}H${f2(x + s - r)}Q${f2(x + s)} ${f2(y)} ${f2(x + s)} ${f2(y + r)}V${f2(y + s - r)}` +
    `Q${f2(x + s)} ${f2(y + s)} ${f2(x + s - r)} ${f2(y + s)}H${f2(x + r)}Q${f2(x)} ${f2(y + s)} ${f2(x)} ${f2(y + s - r)}` +
    `V${f2(y + r)}Q${f2(x)} ${f2(y)} ${f2(x + r)} ${f2(y)}Z`
  )
}

const TAIL_SHAPE = (ox: number, oy: number): string => {
  const top = M.digitHeight - M.pointLift + M.gap
  const bottom = M.digitHeight + M.tailDrop
  const x = M.pointX
  return poly([[x + 0.34, top], [x + 0.95, top], [x + 0.38, bottom], [x - 0.08, bottom]], ox, oy)
}

const SIGN_BAR: string = (() => {
  const middle = M.digitTop + M.digitHeight / 2
  const lean = (M.digitHeight / 2) * M.slant
  const x = 0.75 + lean
  const y = middle - M.stroke / 2 + M.gap / 2
  const w = 2.35
  const h = M.stroke - M.gap
  return `M${f2(x)} ${f2(y)}h${w}v${f2(h)}h${-w}Z`
})()

const SEGMENT_PATHS: Record<string, (ox: number, oy: number) => string> = {}
for (const [name, pts] of Object.entries(SEGMENT_SHAPES)) SEGMENT_PATHS[name] = (ox, oy) => poly(pts, ox, oy)

/** Path data for every lit element of the cells. */
export function litPath(cells: LcdCell[]): string {
  let d = ''
  cells.forEach((cell, index) => {
    if (index === 0) {
      if (cell.char === '-') d += SIGN_BAR
      return
    }
    const ox = M.firstDigitX + (index - 1) * M.pitch
    const oy = M.digitTop
    for (const name of SEGMENTS[cell.char] ?? '') d += SEGMENT_PATHS[name]!(ox, oy)
    if (cell.dot || cell.comma) d += POINT_SHAPE(ox, oy)
    if (cell.comma) d += TAIL_SHAPE(ox, oy)
  })
  return d
}

const NS = 'http://www.w3.org/2000/svg'

export interface LcdView {
  el: SVGSVGElement
  update(cells: LcdCell[], annunciators: Annunciator[]): void
}

export function createLcd(): LcdView {
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', `0 0 ${M.viewWidth} ${M.viewHeight}`)
  svg.setAttribute('class', 'lcd')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', 'Calculator display')

  const defs = document.createElementNS(NS, 'defs')
  const grad = document.createElementNS(NS, 'linearGradient')
  grad.setAttribute('id', 'lcd-glass')
  grad.setAttribute('x1', '0')
  grad.setAttribute('y1', '0')
  grad.setAttribute('x2', '0')
  grad.setAttribute('y2', '1')
  for (const [offset, color] of [['0', '#7f8a7a'], ['0.5', '#8a948a'], ['1', '#8c968c']] as const) {
    const stop = document.createElementNS(NS, 'stop')
    stop.setAttribute('offset', offset)
    stop.setAttribute('stop-color', color)
    grad.appendChild(stop)
  }
  defs.appendChild(grad)
  svg.appendChild(defs)

  const glass = document.createElementNS(NS, 'rect')
  glass.setAttribute('width', String(M.viewWidth))
  glass.setAttribute('height', String(M.viewHeight))
  glass.setAttribute('fill', 'url(#lcd-glass)')
  svg.appendChild(glass)

  const shadow = document.createElementNS(NS, 'path')
  shadow.setAttribute('class', 'lcd-shadow')
  shadow.setAttribute('transform', `translate(${M.shadowOffset} ${M.shadowOffset})`)
  const ink = document.createElementNS(NS, 'path')
  ink.setAttribute('class', 'lcd-ink')
  svg.append(shadow, ink)

  const labels = new Map<string, SVGTextElement>()
  let lastPath = ''
  let lastLabels = ''

  return {
    el: svg,
    update(cells, annunciators) {
      const d = litPath(cells)
      if (d !== lastPath) {
        shadow.setAttribute('d', d)
        ink.setAttribute('d', d)
        lastPath = d
      }
      const key = annunciators.map((a) => (a.on ? a.label : '')).join('|')
      if (key === lastLabels) return
      lastLabels = key
      for (const a of annunciators) {
        let t = labels.get(a.label)
        if (!t) {
          t = document.createElementNS(NS, 'text')
          t.textContent = a.label
          t.setAttribute('class', 'lcd-label')
          t.setAttribute('x', String(M.firstDigitX + a.x))
          t.setAttribute('y', String(M.annunciatorBaseline))
          t.setAttribute('font-size', String(M.annunciatorSize))
          svg.appendChild(t)
          labels.set(a.label, t)
        }
        t.style.display = a.on ? '' : 'none'
      }
    },
  }
}
