// Port of SN16C/DecimalFloat.swift. The 16C's floating-point decimal number:
// ±d.ddddddddd × 10^exponent, a ten-digit mantissa and a two-digit exponent,
// rounded half-up to ten digits. Registers hold it as 14 BCD nibbles.

export interface Cell {
  char: string
  dot: boolean
  comma: boolean
}

export const CELL_COUNT = 11

export function blankCell(): Cell {
  return { char: ' ', dot: false, comma: false }
}

export function blankCells(): Cell[] {
  return Array.from({ length: CELL_COUNT }, blankCell)
}

const POW10_CACHE: bigint[] = [1n]
export function pow10(n: number): bigint {
  while (POW10_CACHE.length <= n) POW10_CACHE.push(POW10_CACHE[POW10_CACHE.length - 1]! * 10n)
  return POW10_CACHE[n]!
}

function digitCount(v: bigint): number {
  return v === 0n ? 0 : v.toString().length
}

/** Floor square root of a non-negative bigint. */
export function isqrt(n: bigint): bigint {
  if (n < 2n) return n
  let x = BigInt(Math.floor(Math.sqrt(Number(n))))
  while (x * x > n) x -= 1n
  while ((x + 1n) * (x + 1n) <= n) x += 1n
  return x
}

export interface Result {
  value: DecimalFloat
  overflow: boolean
}

export class DecimalFloat {
  readonly negative: boolean
  /** Zero, or ten digits in 1_000_000_000...9_999_999_999. */
  readonly mantissa: number
  /** Power of ten of the leading mantissa digit, -99...99. */
  readonly exponent: number

  constructor(negative = false, mantissa = 0, exponent = 0) {
    this.negative = negative
    this.mantissa = mantissa
    this.exponent = exponent
  }

  static readonly zero = new DecimalFloat()

  get isZero(): boolean {
    return this.mantissa === 0
  }

  get negated(): DecimalFloat {
    return this.isZero ? this : new DecimalFloat(!this.negative, this.mantissa, this.exponent)
  }

  get magnitude(): DecimalFloat {
    return new DecimalFloat(false, this.mantissa, this.exponent)
  }

  /** Rounds `coefficient × 10^scale` to ten digits. Overflow clamps; underflow becomes zero. */
  static make(negative: boolean, coefficient: bigint, scale: number): Result {
    if (coefficient === 0n) return { value: DecimalFloat.zero, overflow: false }
    const count = digitCount(coefficient)
    if (count > 10) {
      const divisor = pow10(count - 10)
      const remainder = coefficient % divisor
      coefficient /= divisor
      if (remainder * 2n >= divisor) coefficient += 1n
      scale += count - 10
      if (coefficient === pow10(10)) {
        coefficient /= 10n
        scale += 1
      }
    } else if (count < 10) {
      coefficient *= pow10(10 - count)
      scale -= 10 - count
    }
    const exponent = scale + 9
    if (exponent > 99) {
      return { value: new DecimalFloat(negative, 9_999_999_999, 99), overflow: true }
    }
    if (exponent < -99) return { value: DecimalFloat.zero, overflow: false }
    return { value: new DecimalFloat(negative, Number(coefficient), exponent), overflow: false }
  }

  static add(a: DecimalFloat, b: DecimalFloat): Result {
    if (a.isZero) return { value: b, overflow: false }
    if (b.isZero) return { value: a, overflow: false }
    const [big, small] = a.exponent >= b.exponent ? [a, b] : [b, a]
    const gap = big.exponent - small.exponent
    if (gap > 20) return { value: big, overflow: false }
    const bigCoefficient = BigInt(big.mantissa) * pow10(gap)
    const smallCoefficient = BigInt(small.mantissa)
    const scale = small.exponent - 9
    if (big.negative === small.negative) {
      return DecimalFloat.make(big.negative, bigCoefficient + smallCoefficient, scale)
    }
    if (bigCoefficient >= smallCoefficient) {
      return DecimalFloat.make(big.negative, bigCoefficient - smallCoefficient, scale)
    }
    return DecimalFloat.make(small.negative, smallCoefficient - bigCoefficient, scale)
  }

  static subtract(a: DecimalFloat, b: DecimalFloat): Result {
    return DecimalFloat.add(a, b.negated)
  }

  static multiply(a: DecimalFloat, b: DecimalFloat): Result {
    return DecimalFloat.make(
      a.negative !== b.negative,
      BigInt(a.mantissa) * BigInt(b.mantissa),
      a.exponent + b.exponent - 18,
    )
  }

  /** Returns null when dividing by zero. */
  static divide(a: DecimalFloat, b: DecimalFloat): Result | null {
    if (b.isZero) return null
    return DecimalFloat.make(
      a.negative !== b.negative,
      (BigInt(a.mantissa) * pow10(20)) / BigInt(b.mantissa),
      a.exponent - b.exponent - 20,
    )
  }

  /** Returns null for a negative argument. */
  get squareRoot(): DecimalFloat | null {
    if (this.negative) return null
    if (this.isZero) return DecimalFloat.zero
    let coefficient = BigInt(this.mantissa)
    let scale = this.exponent - 9
    if (scale % 2 !== 0) {
      coefficient *= 10n
      scale -= 1
    }
    coefficient *= pow10(20)
    const root = isqrt(coefficient)
    return DecimalFloat.make(false, root, Math.trunc(scale / 2) - 10).value
  }

  // MARK: 56-bit BCD register format

  /** Fourteen BCD nibbles: sign, ten mantissa digits, three-digit ten's-complement exponent. */
  get word(): bigint {
    if (this.isZero) return 0n
    let result = this.negative ? 9n : 0n
    let divisor = 1_000_000_000
    for (let i = 0; i < 10; i++) {
      result = (result << 4n) | BigInt(Math.floor(this.mantissa / divisor) % 10)
      divisor /= 10
    }
    const field = this.exponent >= 0 ? this.exponent : 1000 + this.exponent
    return (
      (result << 12n) |
      (BigInt(Math.floor(field / 100)) << 8n) |
      (BigInt(Math.floor(field / 10) % 10) << 4n) |
      BigInt(field % 10)
    )
  }

  /** Decodes a register word; null if it isn't valid floating-point format. */
  static fromWord(word: bigint): DecimalFloat | null {
    if (word >> 56n !== 0n) return null
    if (word === 0n) return DecimalFloat.zero
    const sign = word >> 52n
    if (sign !== 0n && sign !== 9n) return null
    let mantissa = 0
    for (let position = 12; position >= 3; position--) {
      const digit = Number((word >> BigInt(position * 4)) & 0xfn)
      if (digit > 9) return null
      mantissa = mantissa * 10 + digit
    }
    if (mantissa < 1_000_000_000) return null
    const exponentSign = Number((word >> 8n) & 0xfn)
    const tens = Number((word >> 4n) & 0xfn)
    const ones = Number(word & 0xfn)
    if ((exponentSign !== 0 && exponentSign !== 9) || tens > 9 || ones > 9) return null
    const field = tens * 10 + ones
    const exponent = exponentSign === 0 ? field : field - 100
    if (exponent === -100) return null
    return new DecimalFloat(sign !== 0n, mantissa, exponent)
  }

  // MARK: Conversion to and from integer mode

  /** `magnitude × 2^binaryExponent`, as produced when FLOAT is pressed in Integer mode. */
  static fromInteger(negative: boolean, magnitude: bigint, binaryExponent: number): Result {
    if (magnitude === 0n) return { value: DecimalFloat.zero, overflow: false }
    if (binaryExponent > 400) return DecimalFloat.make(negative, 1n, 200)
    if (binaryExponent < -400) return { value: DecimalFloat.zero, overflow: false }
    const limit = pow10(36)
    let coefficient = magnitude
    let scale = 0
    for (let i = 0; i < Math.abs(binaryExponent); i++) {
      if (binaryExponent > 0) {
        coefficient *= 2n
      } else {
        coefficient *= 5n
        scale -= 1
      }
      if (coefficient >= limit) {
        coefficient /= 10n
        scale += 1
      }
    }
    return DecimalFloat.make(negative, coefficient, scale)
  }

  /** `mantissa × 2^exponent` with 2^31 ≤ mantissa < 2^32, as produced on leaving Floating Point mode. */
  get binaryParts(): { mantissa: bigint; exponent: number } {
    if (this.isZero) return { mantissa: 0n, exponent: 0 }
    let value = BigInt(this.mantissa)
    let binary = 0
    const decimal = this.exponent - 9
    if (decimal > 0) {
      for (let i = 0; i < decimal; i++) {
        value *= 10n
        while (value >> 100n !== 0n) {
          value >>= 1n
          binary += 1
        }
      }
    } else {
      for (let i = 0; i < -decimal; i++) {
        while (value >> 120n === 0n) {
          value <<= 1n
          binary -= 1
        }
        value /= 10n
      }
    }
    const length = value.toString(2).length
    if (length > 32) {
      const shift = BigInt(length - 32)
      value = (value + (1n << (shift - 1n))) >> shift
      binary += length - 32
      if (value >> 32n !== 0n) {
        value >>= 1n
        binary += 1
      }
    } else if (length < 32) {
      value <<= BigInt(32 - length)
      binary -= 32 - length
    }
    return { mantissa: value, exponent: binary }
  }

  /** Integer part of the magnitude, or null if it is too large. */
  get integerPart(): number | null {
    if (this.exponent < 0) return 0
    if (this.exponent > 9) return null
    return Math.floor(this.mantissa / Number(pow10(9 - this.exponent)))
  }

  // MARK: Display

  cells(decimals: number, scientific: boolean): Cell[] {
    if (!scientific) {
      const fixed = this.fixedParts(decimals)
      if (fixed) return layout(this.negative, fixed.integer, fixed.fraction, null)
    }
    // Scientific shows seven mantissa digits and cuts the rest off rather than rounding.
    const text = padded(Math.floor(this.mantissa / 1000), 7)
    return layout(this.negative, text.slice(0, 1), text.slice(1), {
      negative: this.exponent < 0,
      digits: padded(Math.abs(this.exponent), 2),
    })
  }

  private fixedParts(decimals: number): { integer: string; fraction: string } | null {
    if (this.isZero) return { integer: '0', fraction: '0'.repeat(decimals) }
    if (this.exponent >= 10) return null
    const most = 10 - Math.max(this.exponent + 1, 1)
    for (let places = Math.min(decimals, most); places <= most; places++) {
      const parts = this.fixedPartsAt(places)
      if (parts) return parts
    }
    return null
  }

  private fixedPartsAt(placesIn: number): { integer: string; fraction: string } | null {
    let places = placesIn
    const drop = 9 - this.exponent - places
    if (drop > 10) return null
    const divisor = Number(pow10(drop))
    const rounded = Math.floor((this.mantissa + Math.floor(divisor / 2)) / divisor)
    if (rounded === 0) return null
    let text = String(rounded)
    if (text.length > 10) {
      if (places <= 0) return null
      text = text.slice(0, -1)
      places -= 1
    }
    if (text.length < places + 1) text = '0'.repeat(places + 1 - text.length) + text
    return {
      integer: text.slice(0, text.length - places),
      fraction: places === 0 ? '' : text.slice(text.length - places),
    }
  }
}

function padded(value: number, width: number): string {
  const text = String(value)
  return '0'.repeat(Math.max(0, width - text.length)) + text
}

/** Left-justified mantissa with digit separators, plus an optional exponent in the last three cells. */
export function layout(
  negative: boolean,
  integer: string,
  fraction: string,
  exponent: { negative: boolean; digits: string } | null,
  showsPoint = true,
): Cell[] {
  const cells = blankCells()
  if (negative) cells[0]!.char = '-'
  const last = exponent === null ? 10 : 7
  let position = 1
  const integerDigits = [...integer]
  integerDigits.forEach((digit, index) => {
    if (position > last) return
    const cell = cells[position]!
    cell.char = digit
    const remaining = integerDigits.length - 1 - index
    if (remaining === 0) cell.dot = showsPoint
    else if (remaining % 3 === 0) cell.comma = true
    position += 1
  })
  for (const digit of fraction) {
    if (position > last) break
    cells[position]!.char = digit
    position += 1
  }
  if (exponent) {
    if (exponent.negative) cells[8]!.char = '-'
    const digits = exponent.digits.slice(-2)
    for (let offset = 0; offset < digits.length; offset++) cells[9 + offset]!.char = digits[offset]!
  }
  return cells
}

/** Keystrokes of a floating-point number while it is being keyed in. */
export class FloatEntry {
  mantissa = ''
  negative = false
  /** Two exponent digits once EEX has been pressed. */
  exponent: string | null = null
  exponentNegative = false

  clone(): FloatEntry {
    return Object.assign(new FloatEntry(), this)
  }

  private get parts(): { integer: string; fraction: string } {
    const pieces = this.mantissa.split('.')
    const integer = pieces[0] ?? ''
    return { integer: integer === '' ? '0' : integer, fraction: pieces.length > 1 ? pieces[1]! : '' }
  }

  get digitCount(): number {
    return [...this.mantissa].filter((c) => c >= '0' && c <= '9').length
  }

  get integerDigitCount(): number {
    return this.parts.integer.length
  }

  get value(): DecimalFloat {
    return this.evaluated.value
  }

  /** The number keyed so far, and whether it has gone out of range. */
  get evaluated(): { value: DecimalFloat; outOfRange: boolean } {
    const { integer, fraction } = this.parts
    let scale = -fraction.length
    if (this.exponent !== null) {
      const power = parseInt(this.exponent, 10) || 0
      scale += this.exponentNegative ? -power : power
    }
    const coefficient = BigInt(integer + fraction)
    const result = DecimalFloat.make(this.negative, coefficient, scale)
    return { value: result.value, outOfRange: result.overflow || (coefficient !== 0n && result.value.isZero) }
  }

  get cells(): Cell[] {
    let { integer, fraction } = this.parts
    if (this.exponent !== null) {
      // Digits that would run into the exponent field are hidden but kept.
      integer = integer.slice(0, 7)
      fraction = fraction.slice(0, 7 - integer.length)
    }
    return layout(
      this.negative,
      integer,
      fraction,
      this.exponent === null ? null : { negative: this.exponentNegative, digits: this.exponent },
      this.mantissa.includes('.'),
    )
  }
}
