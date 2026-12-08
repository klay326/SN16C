// Numbers on the 12C-style calculators: ten significant digits and a two-digit exponent.
// Port of SN16C/HP12C/Number12C.swift. Values are IEEE doubles rounded to ten significant digits
// after every operation, exactly as the Swift engine does.

/** Largest magnitude the machine holds (9.999999999 × 10⁹⁹). */
export const LARGEST = 9.999999999e99

/**
 * printf("%.{digits}e") for a non-negative finite number: the exact binary value rounded to
 * `digits` decimals with ties to even (JavaScript's own toExponential breaks exact ties upward).
 */
export function toExp(x: number, digits: number): string {
  const a = Math.abs(x)
  const sign = x < 0 || Object.is(x, -0) ? '-' : ''
  const rounded = a.toExponential(digits)
  const exact = a.toExponential(100)
  const [mant = '', exp = '0'] = exact.split('e')
  const all = mant.replace('.', '')
  const tail = all.slice(digits + 1)
  if (/^50*$/.test(tail)) {
    const lower = all.slice(0, digits + 1)
    if (Number(lower[lower.length - 1]) % 2 === 0) {
      const e = Number(exp)
      const body = digits > 0 ? `${lower[0]}.${lower.slice(1)}` : lower
      return `${sign}${body}e${e < 0 ? '-' : '+'}${Math.abs(e)}`
    }
  }
  return sign + rounded
}

export function round10(x: number): number {
  if (!Number.isFinite(x)) return x
  if (x === 0 || Math.abs(x) < 1e-99) return 0
  return Number(toExp(x, 9))
}

/** True if the value can't be held (overflow or not a number). */
export function overflows(x: number): boolean {
  return !Number.isFinite(x) || Math.abs(x) > LARGEST
}

/** The ten-digit value of |x| as an exact decimal: integer mantissa × 10^scale. */
function decimalParts(x: number): { m: bigint; scale: number } {
  const [mant = '0', exp = '0'] = toExp(Math.abs(x), 9).split('e')
  return { m: BigInt(mant.replace('.', '')), scale: Number(exp) - 9 }
}

/** |x| rounded half away from zero to `places` decimals, as an integer count of 10^-places. */
function scaledRounded(x: number, places: number): bigint {
  const { m, scale } = decimalParts(x)
  const shift = scale + places
  if (shift >= 0) return m * 10n ** BigInt(shift)
  const divisor = 10n ** BigInt(-shift)
  return (m + divisor / 2n) / divisor
}

/** Rounds half away from zero to `places` decimal places, the way the display rounds. */
export function roundToDecimals(x: number, places: number): number {
  if (!Number.isFinite(x) || x === 0) return x
  const r = scaledRounded(x, places)
  const v = Number(`${r}e-${places}`)
  return x < 0 ? -v : v
}

/** Plain digits of |x| rounded half away from zero to `places` decimals. */
export function fixedDigits(x: number, places: number): { integer: string; fraction: string } {
  const r = scaledRounded(x, places).toString().padStart(places + 1, '0')
  const integer = places === 0 ? r : r.slice(0, r.length - places)
  const fraction = places === 0 ? '' : r.slice(r.length - places)
  return { integer: integer === '' ? '0' : integer, fraction }
}

/** A number being keyed in. */
export interface Entry {
  mantissa: string
  negative: boolean
  /** Exponent digits once EEX is pressed ("" means EEX with none keyed yet). */
  exponent: string | null
  exponentNegative: boolean
}

export function newEntry(mantissa: string, exponent: string | null = null): Entry {
  return { mantissa, negative: false, exponent, exponentNegative: false }
}

export function entryDigitCount(e: Entry): number {
  return e.mantissa.replaceAll('.', '').length
}

export function entryValue(e: Entry): number {
  let m = e.mantissa === '' ? '0' : e.mantissa
  if (m.endsWith('.')) m = m.slice(0, -1)
  const ex = e.exponent === null ? '0' : e.exponent === '' ? '0' : e.exponent
  const text = `${e.negative ? '-' : ''}${m}e${e.exponentNegative ? '-' : ''}${ex}`
  const v = Number(text)
  return round10(Number.isNaN(v) ? 0 : v)
}
