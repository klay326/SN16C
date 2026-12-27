// The PLOT menu: a screen of 137 by 32 dots.

import { names } from './algebra'
import { badType, checked, COMMANDS, fail, type Command } from './commands'
import type { App, Calculator28 } from './calculator'
import { isDirectory, real, type Obj } from './objects'
import { isError } from './run'

export const WIDE = 137
export const HIGH = 32

const define = (name: string, command: Command) => (COMMANDS[name] = command)

type Point = [number, number]
export interface Window { min: Point; max: Point; indep: string; res: number; axes: Point }

const point = (o: Obj | undefined, or: Point): Point => (o?.t === 'cplx' ? [o.re, o.im] : or)
const complex = ([re, im]: Point): Obj => ({ t: 'cplx', re: checked(re), im: checked(im) })

export function parameters(c: Calculator28): Window {
  const found = c.lookup('PPAR')
  if (found && !isDirectory(found) && found.t !== 'list') return fail('Invalid PPAR')
  const list = found && !isDirectory(found) && found.t === 'list' ? found.v : []
  const [min, max, indep, res, axes] = list
  return {
    min: point(min, [-6.8, -1.5]),
    max: point(max, [6.8, 1.6]),
    indep: indep?.t === 'name' ? indep.v : '',
    res: res?.t === 'real' && res.v >= 1 ? Math.round(res.v) : 1,
    axes: point(axes, [0, 0]),
  }
}

function change(c: Calculator28, edit: (w: Window) => void): void {
  const w = parameters(c)
  edit(w)
  if (!(w.min[0] < w.max[0] && w.min[1] < w.max[1])) return fail('Invalid PPAR')
  c.store('PPAR', { t: 'list', v: [complex(w.min), complex(w.max), { t: 'name', v: w.indep, quoted: false }, real(w.res), complex(w.axes)] })
}

const screen = (c: Calculator28) => (c.pixels ??= new Uint8Array(WIDE * HIGH))

export const column = (w: Window, x: number) => Math.round(((x - w.min[0]) / (w.max[0] - w.min[0])) * (WIDE - 1))
export const row = (w: Window, y: number) => Math.round(((w.max[1] - y) / (w.max[1] - w.min[1])) * (HIGH - 1))
/** The coordinates of the centre of a dot. */
export const coordinates = (w: Window, col: number, r: number): Point => [
  w.min[0] + (col * (w.max[0] - w.min[0])) / (WIDE - 1),
  w.min[1] + ((HIGH - 1 - r) * (w.max[1] - w.min[1])) / (HIGH - 1),
]

function dot(c: Calculator28, col: number, r: number): void {
  if (col >= 0 && col < WIDE && r >= 0 && r < HIGH) screen(c)[r * WIDE + col] = 1
}

function axes(c: Calculator28): void {
  const w = parameters(c)
  const [col, r] = [column(w, w.axes[0]), row(w, w.axes[1])]
  screen(c)
  // Ticks every ten dots, counted from where the axes cross.
  for (let x = 0; x < WIDE; x++) {
    dot(c, x, r)
    if ((x - col) % 10 === 0) { dot(c, x, r - 1); dot(c, x, r + 1) }
  }
  for (let y = 0; y < HIGH; y++) {
    dot(c, col, y)
    if ((y - r) % 10 === 0) { dot(c, col - 1, y); dot(c, col + 1, y) }
  }
}

/** The first name an equation depends on, looking through stored expressions. */
function unknown(o: Obj): string {
  const list = o.t === 'alg' ? names(o.v) : o.t === 'prog' ? o.v.flatMap((x) => (x.t === 'name' ? [x.v] : x.t === 'alg' ? names(x.v) : [])) : o.t === 'name' ? [o.v] : []
  return list.find((n) => !['π', 'e', 'i'].includes(n)) ?? 'X'
}

function draw(c: Calculator28): void {
  const found = c.lookup('EQ')
  if (!found || isDirectory(found)) return fail('No Current Equation')
  if (!parameters(c).indep) change(c, (w) => void (w.indep = unknown(found)))
  const w = parameters(c)
  c.pixels = null
  axes(c)
  const sides: Obj[] = found.t === 'alg' && 'f' in found.v && found.v.f === '=' ? found.v.a.map((v): Obj => ({ t: 'alg', v })) : [found]
  for (let col = 0; col < WIDE; col += w.res) {
    const x = coordinates(w, col, 0)[0]
    for (const side of sides) {
      try {
        const y = c.sample(side, w.indep, x)
        if (Number.isFinite(y)) dot(c, col, row(w, y))
      } catch (error) {
        // A point where the function has no real value is left out.
        if (!isError(error)) throw error
      }
    }
  }
}

function data(c: Calculator28): Point[] {
  const found = c.lookup('ΣDAT')
  if (!found || isDirectory(found)) return fail('Nonexistent ΣDAT')
  if (found.t !== 'arr' || !Array.isArray(found.v[0])) return fail('Invalid ΣDAT')
  const picked = c.lookup('ΣPAR')
  const [i, j] = picked && !isDirectory(picked) && picked.t === 'list' ? picked.v.map((x) => (x.t === 'real' ? x.v : 1)) : [1, 2]
  return (found.v as number[][]).map((r) => {
    const [x, y] = [r[i! - 1], r[j! - 1]]
    return x === undefined || y === undefined ? fail('Invalid Dimension') : [x, y]
  })
}

const pair = (o: Obj): Point => (o.t === 'cplx' ? [o.re, o.im] : badType())

define('PMIN', (c) => { const p = pair(c.pop()); const w = parameters(c); change(c, (n) => { n.min = p; if (p[0] >= w.max[0] || p[1] >= w.max[1]) n.max = [Math.max(w.max[0], p[0] + 1), Math.max(w.max[1], p[1] + 1)] }) })
define('PMAX', (c) => { const p = pair(c.pop()); const w = parameters(c); change(c, (n) => { n.max = p; if (p[0] <= w.min[0] || p[1] <= w.min[1]) n.min = [Math.min(w.min[0], p[0] - 1), Math.min(w.min[1], p[1] - 1)] }) })
define('INDEP', (c) => { const name = c.name(); change(c, (w) => void (w.indep = name)) })
define('PPAR', (c) => {
  change(c, () => {})
  c.push(c.variable('PPAR'))
})
define('RES', (c) => { const n = c.integer(); if (n < 1) return fail('Bad Argument Value'); change(c, (w) => void (w.res = n)) })
define('AXES', (c) => { const p = pair(c.pop()); change(c, (w) => void (w.axes = p)) })
define('CENTR', (c) => {
  const [x, y] = pair(c.pop())
  change(c, (w) => {
    const [hx, hy] = [(w.max[0] - w.min[0]) / 2, (w.max[1] - w.min[1]) / 2]
    w.min = [x - hx, y - hy]
    w.max = [x + hx, y + hy]
  })
})
for (const [name, k] of [['*W', 0], ['*H', 1]] as const) define(name, (c) => {
  const by = c.number()
  if (by <= 0) return fail('Bad Argument Value')
  change(c, (w) => {
    w.min[k] *= by
    w.max[k] *= by
  })
})
define('SCLΣ', (c) => {
  const points = data(c)
  change(c, (w) => {
    for (const k of [0, 1] as const) {
      const values = points.map((p) => p[k])
      const [low, high] = [Math.min(...values), Math.max(...values)]
      ;[w.min[k], w.max[k]] = low === high ? [low - 1, high + 1] : [low, high]
    }
  })
})
define('DRAW', draw)
define('DRWΣ', (c) => {
  const points = data(c)
  const w = parameters(c)
  c.pixels = null
  axes(c)
  for (const [x, y] of points) dot(c, column(w, x), row(w, y))
})
define('DRAX', axes)
define('PIXEL', (c) => {
  const [x, y] = pair(c.pop())
  const w = parameters(c)
  screen(c)
  dot(c, column(w, x), row(w, y))
})

// A screen as a string: four bands of 137 columns, eight dots to a character.
function toString(pixels: Uint8Array | null): string {
  return Array.from({ length: WIDE * 4 }, (_, i) => {
    let byte = 0
    for (let k = 0; k < 8; k++) byte |= (pixels?.[(Math.floor(i / WIDE) * 8 + k) * WIDE + (i % WIDE)] ?? 0) << k
    return String.fromCharCode(byte)
  }).join('')
}
define('LCD→', (c) => c.push({ t: 'str', v: toString(c.pixels) }))
define('→LCD', (c) => {
  const o = c.pop()
  if (o.t !== 'str') return badType()
  c.pixels = null
  const pixels = screen(c)
  for (let i = 0; i < Math.min(o.v.length, WIDE * 4); i++) {
    for (let k = 0; k < 8; k++) pixels[(Math.floor(i / WIDE) * 8 + k) * WIDE + (i % WIDE)] = (o.v.charCodeAt(i) >> k) & 1
  }
})

/** Interactive plots and DGTIZ: a cross hair that returns coordinates. */
export class Digitize implements App {
  col = (WIDE - 1) / 2
  row = 16

  labels(): string[] {
    return ['INS', 'DEL', '▲', '▼', '◄', '►']
  }

  menuKey(c: Calculator28, index: number, shift: boolean): void {
    if (index === 0) return c.push(complex(coordinates(parameters(c), this.col, this.row)))
    if (index === 1) return c.push({ t: 'str', v: toString(c.pixels) })
    if (index === 2) this.row = shift ? 0 : Math.max(0, this.row - 1)
    if (index === 3) this.row = shift ? HIGH - 1 : Math.min(HIGH - 1, this.row + 1)
    if (index === 4) this.col = shift ? 0 : Math.max(0, this.col - 1)
    if (index === 5) this.col = shift ? WIDE - 1 : Math.min(WIDE - 1, this.col + 1)
  }

  /** + shows where the cross hair is. */
  key(c: Calculator28, key: string): void {
    if (key === 'add') c.message = [c.format(complex(coordinates(parameters(c), this.col, this.row)))]
  }

  close(c: Calculator28): void {
    c.pixels = null
  }
}

define('DGTIZ', (c) => {
  screen(c)
  c.openApp(new Digitize())
})
