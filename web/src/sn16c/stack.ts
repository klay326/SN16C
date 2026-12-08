// The Stack panel: T, Z, Y, X and LSTx, each in the current base with its bits underneath.
import { Calculator } from '../engine16c/calculator'
import { DecimalFloat } from '../engine16c/decimal'

const NAMES = ['T', 'Z', 'Y', 'X', 'LSTx'] as const

function groupDigits(s: string, size: number, fromRight = true): string {
  const parts: string[] = []
  for (let end = s.length; end > 0; end -= size) parts.unshift(s.slice(Math.max(0, end - size), end))
  return (fromRight ? parts : parts).join(' ')
}

export function formatFloat(word: bigint): string {
  const v = DecimalFloat.fromWord(word)
  if (!v) return 'not a number'
  if (v.isZero) return '0'
  const digits = String(v.mantissa)
  const sign = v.negative ? '-' : ''
  return `${sign}${digits[0]}.${digits.slice(1)}E${v.exponent < 0 ? '-' : '+'}${String(Math.abs(v.exponent)).padStart(2, '0')}`
}

export function formatWord(calc: Calculator, w: bigint): string {
  if (calc.floatMode) return formatFloat(w)
  switch (calc.base) {
    case 10: {
      const { negative, magnitude } = calc.signMagnitude(w)
      const neg = negative && (magnitude !== 0n || calc.complement === 1)
      return (neg ? '-' : '') + groupDigits(magnitude.toString(), 3)
    }
    case 16: return groupDigits(w.toString(16).toUpperCase(), 4)
    case 8: return groupDigits(w.toString(8), 3)
    default: return groupDigits(w.toString(2), 4)
  }
}

export function binaryRow(calc: Calculator, w: bigint): string {
  if (calc.floatMode) return groupDigits(w.toString(2).padStart(56, '0'), 4)
  return groupDigits(w.toString(2).padStart(calc.wordSize, '0'), 4)
}

export interface StackPanel {
  el: HTMLElement
  update(calc: Calculator): void
}

export function createStackPanel(): StackPanel {
  const el = document.createElement('section')
  el.className = 'stack'
  el.setAttribute('aria-label', 'Stack')
  const title = document.createElement('h2')
  title.textContent = 'Stack'
  const info = document.createElement('p')
  info.className = 'stack-info'
  el.append(title, info)
  const rows = NAMES.map((name) => {
    const row = document.createElement('div')
    row.className = 'stack-row'
    const label = document.createElement('span')
    label.className = 'stack-name'
    label.textContent = name
    const value = document.createElement('span')
    value.className = 'stack-value'
    const bits = document.createElement('span')
    bits.className = 'stack-bits'
    row.append(label, value, bits)
    el.appendChild(row)
    return { value, bits }
  })
  return {
    el,
    update(calc) {
      const words = [calc.t, calc.z, calc.y, calc.x, calc.lastX]
      const baseName = calc.floatMode ? 'FLOAT' : { 16: 'HEX', 10: 'DEC', 8: 'OCT', 2: 'BIN' }[calc.base]
      const mode = calc.floatMode ? '56-bit decimal' : `${calc.wordSize}-bit, ${['unsigned', "1's compl.", "2's compl."][calc.complement]}`
      info.textContent = `${baseName} · ${mode}`
      rows.forEach((r, i) => {
        r.value.textContent = formatWord(calc, words[i]!)
        r.bits.textContent = binaryRow(calc, words[i]!)
      })
    },
  }
}
