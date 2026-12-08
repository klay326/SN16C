// Number helpers shared by the HP-41 engine and its modules. Mirrors the Swift `Calculator41.r10`
// (`String(format: "%.9e")` rounding) so ten-digit results agree with the Mac app.

export interface Decomposed {
  /** Ten decimal digits of |v|, as rounded to ten significant digits. */
  digits: number[]
  exp: number
}

/** Round half away from zero, like Swift's `rounded()`. */
export function roundHalfAway(v: number): number {
  return v < 0 ? -Math.round(-v) : Math.round(v)
}

/**
 * The ten digits and exponent of |v|. `printf` rounds the exact binary value half to even, while
 * `toExponential` rounds exact ties up, so exact ties (e.g. 12345678905) are settled here.
 */
export function decompose(v: number): Decomposed {
  const a = Math.abs(v)
  if (a === 0) return { digits: new Array<number>(10).fill(0), exp: 0 }
  const long = a.toExponential(60)
  const [mant, expText] = long.split('e') as [string, string]
  const all = mant.replace('.', '')
  let exp = Number(expText)
  const head = all.slice(0, 10)
  const rest = all.slice(10)
  let digits: string
  if (/^50*$/.test(rest)) {
    // Exact tie: half to even.
    digits = head
    if (Number(head[9]) % 2 === 1) {
      const n = (BigInt(head) + 1n).toString()
      if (n.length > 10) {
        digits = n.slice(0, 10)
        exp += 1
      } else digits = n
    }
  } else {
    const s = a.toExponential(9)
    const [m2, e2] = s.split('e') as [string, string]
    digits = m2.replace('.', '')
    exp = Number(e2)
  }
  return { digits: [...digits].map(Number), exp }
}

/** Rounds to the ten significant digits the machine keeps; underflow becomes zero. */
export function r10(v: number): number {
  if (v === 0 || !Number.isFinite(v)) return v
  const { digits, exp } = decompose(v)
  const r = Number(`${v < 0 ? '-' : ''}${digits[0]}.${digits.slice(1).join('')}e${exp}`)
  return Math.abs(r) < 1e-99 ? 0 : r
}

export function pad(n: number, width: number): string {
  return String(n).padStart(width, '0')
}

/** Swift `Double(String)` for the strings the engine builds: empty or malformed gives null. */
export function parseDouble(s: string): number | null {
  if (s === '' || /\s/.test(s)) return null
  const v = Number(s)
  return Number.isNaN(v) ? null : v
}
