// Number formats of the HP-32S display: FIX, SCI, ENG and ALL.

export type Style = 'FIX' | 'SCI' | 'ENG' | 'ALL'
export interface Format { style: Style; digits: number }

const group = (whole: string, comma: boolean) => whole.replace(/\B(?=(\d{3})+$)/g, comma ? '.' : ',')

export function formatValue(v: number, format: Format, radixComma = false, grouping = true): string {
  const point = radixComma ? ',' : '.'
  const sign = v < 0 ? '-' : ''
  const a = Math.abs(v)
  const plain = (text: string) => {
    const [whole = '0', frac] = text.split('.')
    return sign + (grouping ? group(whole, radixComma) : whole) + (frac === undefined ? (format.style === 'FIX' ? point : '') : point + frac)
  }
  const sci = (digits: number, step: number) => {
    const [m = '0', e = '0'] = a.toExponential(Math.min(11, digits)).split('e')
    let exponent = Number(e)
    const shift = ((exponent % step) + step) % step
    exponent -= shift
    let mantissa = m.replace('.', '')
    mantissa = mantissa.padEnd(shift + 1, '0')
    const frac = mantissa.slice(shift + 1)
    return `${sign}${mantissa.slice(0, shift + 1)}${frac || format.style !== 'ALL' ? point + frac : ''}E${exponent}`
  }
  if (format.style === 'SCI') return sci(format.digits, 1)
  if (format.style === 'ENG') return sci(format.digits, 3)
  if (format.style === 'ALL') {
    if (a !== 0 && (a >= 1e12 || a < 1e-11)) return sci(11, 1).replace(/[.,]?0+E/, 'E')
    const text = String(Number(a.toPrecision(12)))
    if (text.includes('e')) return sci(11, 1).replace(/[.,]?0+E/, 'E')
    return plain(text)
  }
  const fixed = a.toFixed(format.digits)
  // A number too large for the display, or one that would show as zero, goes to SCI.
  if (a >= 1e12 || (a !== 0 && Number(fixed) === 0)) return sci(format.digits, 1)
  return plain(fixed.replace('.', '.'))
}
