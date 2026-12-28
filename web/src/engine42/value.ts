// Values of the 42S and how the display shows them.

import type { Obj } from '../engine28/objects'
export type { Obj }

export interface Modes {
  format: 'FIX' | 'SCI' | 'ENG' | 'ALL'
  digits: number
  comma: boolean
  angle: 'DEG' | 'RAD' | 'GRAD'
  base: 10 | 16 | 8 | 2
  polar: boolean
}
export const defaultModes = (): Modes => ({ format: 'FIX', digits: 4, comma: false, angle: 'DEG', base: 10, polar: false })

export class Err extends Error {}
export const err = (message: string): never => {
  throw new Err(message)
}

export const num = (v: number): Obj => ({ t: 'real', v })
export function tidy(v: number): number {
  if (Number.isNaN(v)) return err('Invalid Data')
  if (!Number.isFinite(v)) return err('Out of Range')
  return v === 0 ? 0 : Number(v.toPrecision(12))
}

const exponentForm = (x: number, digits: number, step: number): string => {
  if (x === 0) return `${(0).toFixed(digits)}E0`
  let e = Math.floor(Math.log10(Math.abs(x)))
  e -= ((e % step) + step) % step
  let m = x / 10 ** e
  const places = () => (step === 1 ? digits : Math.max(0, digits - Math.floor(Math.log10(Math.abs(m)))))
  if (Math.abs(Number(m.toFixed(places()))) >= 10 ** step) {
    e += step
    m = x / 10 ** e
  }
  return `${m.toFixed(places())}E${e}`
}

export function formatReal(x: number, modes: Modes): string {
  if (modes.base !== 10) {
    const size = 1n << 36n
    const whole = BigInt(Math.trunc(x))
    if (whole >= size / 2n || whole < -(size / 2n)) return '<Too Big>'
    return ((whole + size) % size).toString(modes.base).toUpperCase()
  }
  const { format, digits } = modes
  let text: string
  if (format === 'ALL') {
    const short = String(Number(x.toPrecision(12)))
    text = short.includes('e') || short.replace(/[-.]/g, '').length > 12 ? exponentForm(x, 11, 1).replace(/\.?0+E/, 'E') : short
  } else if (format === 'FIX') {
    const fixed = x.toFixed(digits)
    // Too big for twelve digits, or a value that would show as zero.
    text = Math.abs(x) >= 1e12 || (x !== 0 && Number(fixed) === 0) ? exponentForm(x, digits, 1) : fixed
  } else {
    text = exponentForm(x, digits, format === 'ENG' ? 3 : 1)
  }
  const match = /^(-?)(\d*)(\.\d*)?(E.*)?$/.exec(text)
  if (!match) return text
  const [, sign, whole, rest = '', power = ''] = match
  const grouped = power ? whole! : whole!.replace(/\B(?=(\d{3})+$)/g, ',')
  const out = `${sign}${grouped}${rest}${power.replace('E', ' E')}`.replace(' E', 'ᴇ')
  return modes.comma ? out.replace(/[.,]/g, (c) => (c === '.' ? ',' : '.')) : out
}

export function formatValue(v: Obj, modes: Modes, angleFactor = Math.PI / 180): string {
  switch (v.t) {
    case 'real': return formatReal(v.v, modes)
    case 'str': return `"${v.v}"`
    case 'cplx': {
      if (modes.polar) return `${formatReal(Math.hypot(v.re, v.im), modes)} ∡${formatReal(Number((Math.atan2(v.im, v.re) / angleFactor).toPrecision(12)), modes)}`
      const im = formatReal(Math.abs(v.im), modes)
      return `${formatReal(v.re, modes)} ${v.im < 0 ? '-' : ''}i${im}`
    }
    case 'arr': {
      const rows = v.v.length
      const columns = Array.isArray(v.v[0]) ? v.v[0].length : 1
      return `[ ${rows}x${columns} ${v.im ? 'Cpx ' : ''}Matrix ]`
    }
    default: return ''
  }
}
