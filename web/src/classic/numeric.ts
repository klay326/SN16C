// Number handling shared by the Classic-series engines: ten-digit rounding, keyed entry,
// FIX/SCI formatting, degrees-minutes-seconds and factorials.

export const LARGEST = 9.999999999e99
export interface Format { style: 'fix' | 'sci'; places: number }

export interface Entry { digits: string; negative: boolean; exponent: string | null; exponentNegative: boolean }

export function round10(v: number): number {
  if (!Number.isFinite(v)) return v > 0 ? LARGEST : -LARGEST
  const r = Number(v.toPrecision(10))
  if (Math.abs(r) >= 1e100) return r > 0 ? LARGEST : -LARGEST
  return Math.abs(r) < 1e-99 ? 0 : r
}

export function entryValue(e: Entry): number {
  const m = Number(e.digits === '' || e.digits === '.' ? '0' : e.digits)
  const exp = Number(e.exponent ?? '0') * (e.exponentNegative ? -1 : 1)
  return round10(Number(`${e.negative ? -m : m}e${exp}`))
}

export function factorial(n: number): number {
  let v = 1
  for (let i = 2; i <= n; i++) v *= i
  return v
}

/** Decimal degrees to dd.mmss. */
export function toDms(degrees: number): number {
  const seconds = Math.round(Math.abs(degrees) * 3600 * 1e5) / 1e5
  const d = Math.floor(seconds / 3600)
  const m = Math.floor((seconds - d * 3600) / 60)
  const s = seconds - d * 3600 - m * 60
  return Math.sign(degrees) * (d + m / 100 + s / 10000)
}

/** dd.mmss to decimal degrees. */
export function fromDms(v: number): number {
  const units = Math.round(Math.abs(v) * 1e8)
  const d = Math.floor(units / 1e8)
  const rest = units - d * 1e8
  const m = Math.floor(rest / 1e6)
  const s = (rest - m * 1e6) / 1e4
  return Math.sign(v) * (d + m / 60 + s / 3600)
}

function scientific(v: number, places: number): { mantissa: string; exponent: string } {
  const [m = '', e = '0'] = v.toExponential(places).split('e')
  const exp = Number(e)
  return { mantissa: m.includes('.') ? m : `${m}.`, exponent: (exp < 0 ? '-' : '') + String(Math.abs(exp)).padStart(2, '0') }
}

/** FIX n or SCI n. A number too long for FIX is shown in full scientific notation. */
export function formatValue(v: number, f: Format): { mantissa: string; exponent: string } {
  if (f.style === 'sci') return scientific(v, f.places)
  // Round half up on the decimal digits, not on the binary value.
  const a = Math.abs(v)
  // Past ten digits FIX cannot show it, and the rounding below would produce NaN from about 1e19.
  if (a >= 1e10) return scientific(v, 9)
  const [m = '0', e = '0'] = a.toExponential(9).split('e')
  const rounded = Number(`${Math.round(Number(`${m}e${Number(e) + f.places}`))}e-${f.places}`)
  if (rounded >= 1e10) return scientific(v, 9)
  const text = rounded.toFixed(f.places)
  if (text.replace('.', '').length > 10) return scientific(v, 9)
  const sign = v < 0 && rounded !== 0 ? '-' : ''
  return { mantissa: sign + (text.includes('.') ? text : `${text}.`), exponent: '' }
}
