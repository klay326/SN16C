// HP-28S objects and how they are shown.

import { showNode, type Node } from './algebra'

export type Obj =
  | { t: 'real'; v: number }
  | { t: 'cplx'; re: number; im: number }
  | { t: 'bin'; v: string }
  | { t: 'str'; v: string }
  | { t: 'arr'; v: number[] | number[][]; im?: number[] | number[][] }
  | { t: 'list'; v: Obj[] }
  | { t: 'name'; v: string; quoted: boolean }
  | { t: 'prog'; v: Obj[] }
  | { t: 'alg'; v: Node }
  | { t: 'cmd'; v: string }

export interface Modes {
  format: 'STD' | 'FIX' | 'SCI' | 'ENG'
  digits: number
  comma: boolean
  base: 'DEC' | 'HEX' | 'OCT' | 'BIN'
  wordSize: number
}

export const defaultModes = (): Modes => ({ format: 'STD', digits: 0, comma: false, base: 'DEC', wordSize: 64 })

export const real = (v: number): Obj => ({ t: 'real', v })

export interface Directory { [name: string]: Obj | Directory }

export const isDirectory = (v: Obj | Directory | undefined): v is Directory => v !== undefined && typeof (v as { t?: unknown }).t !== 'string'

export function formatNumber(x: number, modes: Modes): string {
  const point = modes.comma ? ',' : '.'
  const sign = x < 0 ? '-' : ''
  const a = Math.abs(x)
  const trim = (s: string) => (s.startsWith('0.') ? s.slice(1) : s)
  const scientific = (digits: number | undefined, step: number) => {
    const [m = '0', e = '0'] = a.toExponential(digits === undefined ? undefined : Math.min(digits, 11)).split('e')
    let exponent = Number(e)
    const shift = ((exponent % step) + step) % step
    exponent -= shift
    const all = m.replace('.', '').padEnd(shift + 1, '0')
    const frac = all.slice(shift + 1)
    return `${sign}${all.slice(0, shift + 1)}${frac || digits !== undefined ? point + frac : point}E${exponent}`
  }
  if (modes.format === 'SCI') return scientific(modes.digits, 1)
  if (modes.format === 'ENG') return scientific(modes.digits, 3)
  if (modes.format === 'FIX') {
    const fixed = a.toFixed(modes.digits)
    if (a >= 1e12 || (a !== 0 && Number(fixed) === 0)) return scientific(modes.digits, 1)
    return sign + trim(fixed).replace('.', point)
  }
  if (a === 0) return '0'
  const text = String(Number(a.toPrecision(12)))
  if (text.includes('e') || a >= 1e12) {
    const [m = '0', e = '0'] = Number(a.toPrecision(12)).toExponential().split('e')
    return `${sign}${m.replace('.', point)}E${Number(e)}`
  }
  return sign + trim(text).replace('.', point)
}

const RADIX = { DEC: [10, 'd'], HEX: [16, 'h'], OCT: [8, 'o'], BIN: [2, 'b'] } as const

export function format(o: Obj, modes: Modes): string {
  const num = (x: number) => formatNumber(x, modes)
  const between = modes.comma ? ';' : ','
  switch (o.t) {
    case 'real': return num(o.v)
    case 'cplx': return `(${num(o.re)}${between}${num(o.im)})`
    case 'bin': {
      const [radix, suffix] = RADIX[modes.base]
      return `# ${BigInt(o.v).toString(radix).toUpperCase()}${suffix}`
    }
    case 'str': return `"${o.v}"`
    case 'arr': {
      const entry = (x: number, y: number | undefined) => (y === undefined ? num(x) : `(${num(x)}${between}${num(y)})`)
      const row = (r: number[], i: number[] | undefined) => `[ ${r.map((x, k) => entry(x, i?.[k])).join(' ')} ]`
      return Array.isArray(o.v[0]) ? `[${(o.v as number[][]).map((r, k) => row(r, (o.im as number[][] | undefined)?.[k])).join(' ')}]` : row(o.v as number[], o.im as number[] | undefined)
    }
    case 'list': return `{ ${o.v.map((x) => format(x, modes)).join(' ')} }`
    case 'name': return o.quoted ? `'${o.v}'` : o.v
    case 'prog': return `« ${o.v.map((x) => format(x, modes)).join(' ')} »`
    case 'alg': return `'${showNode(o.v, num)}'`
    case 'cmd': return o.v
  }
}
