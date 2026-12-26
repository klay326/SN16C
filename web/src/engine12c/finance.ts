// Time-value-of-money and cash-flow mathematics (port of SN16C/HP12C/Finance12C.swift).
// Rates are percentages per period, as keyed into the i register.

export type TvmTarget = 'n' | 'i' | 'pv' | 'pmt' | 'fv'
export interface CashFlow {
  amount: number
  count: number
}

const finite = (x: number): number | null => (Number.isFinite(x) ? x : null)
const negative = (x: number): boolean => x < 0 || Object.is(x, -0)

/** Solves for one TVM register given the other four; null is the machine's "Error 5". */
export function solveTvm(target: TvmTarget, n: number, i: number, pv: number, pmt: number, fv: number, begin: boolean, compoundOdd = false): number | null {
  const s = begin ? 1.0 : 0.0
  const r = i / 100
  // A fractional n is an odd period before the first payment period.
  const whole = Math.trunc(n)
  const odd = oddFactor(r, n - whole, compoundOdd)
  switch (target) {
    case 'i':
      return solveRate(n, pv, pmt, fv, s, compoundOdd)
    case 'n': {
      if (r === 0) {
        if (pmt === 0) return null
        return finite(-(pv + fv) / pmt)
      }
      const c = (pmt * (1 + r * s)) / r
      const ratio = (c - fv) / (c + pv)
      if (!(ratio > 0 && 1 + r > 0 && 1 + r !== 1)) return null
      return finite(Math.log(ratio) / Math.log(1 + r))
    }
    case 'pv': {
      if (r === 0) return finite(-(fv + pmt * whole))
      const g = Math.pow(1 + r, -whole)
      return finite(-(fv * g + (pmt * (1 + r * s) * (1 - g)) / r) / odd)
    }
    case 'fv': {
      if (r === 0) return finite(-(pv + pmt * whole))
      const g = Math.pow(1 + r, -whole)
      return finite(-(pv * odd + (pmt * (1 + r * s) * (1 - g)) / r) / g)
    }
    case 'pmt': {
      if (r === 0) {
        if (whole === 0) return null
        return finite(-(pv + fv) / whole)
      }
      const g = Math.pow(1 + r, -whole)
      const annuity = ((1 + r * s) * (1 - g)) / r
      if (annuity === 0) return null
      return finite(-(pv * odd + fv * g) / annuity)
    }
  }
}

/** The equation of value as a function of the rate (a fraction), zero at the answer. */
function balance(r: number, n: number, pv: number, pmt: number, fv: number, s: number, compoundOdd: boolean): number {
  const whole = Math.trunc(n)
  if (Math.abs(r) < 1e-12) return pv + pmt * whole + fv
  const g = Math.pow(1 + r, -whole)
  return pv * oddFactor(r, n - whole, compoundOdd) + (pmt * (1 + r * s) * (1 - g)) / r + fv * g
}

/** How PV grows over an odd period of `frac` of a payment period. */
function oddFactor(r: number, frac: number, compound: boolean): number {
  if (frac === 0) return 1
  return compound ? Math.pow(1 + r, frac) : 1 + r * frac
}

/** Finds the root nearest zero: scan outwards for a sign change, then bisect. */
function solveRate(n: number, pv: number, pmt: number, fv: number, s: number, compoundOdd: boolean): number | null {
  if (!(n > 0)) return null
  const f = (r: number) => balance(r, n, pv, pmt, fv, s, compoundOdd)
  const grid: number[] = [0]
  let step = 1e-7
  while (step < 1000) {
    grid.push(step)
    grid.push(-step)
    step *= 1.12
  }
  let bestBracket: [number, number] | null = null
  const points = grid.filter((g) => g > -1).sort((a, b) => a - b)
  points.push(-0.9999)
  points.sort((a, b) => a - b)
  let previous: { r: number; v: number } | null = null
  let bestDistance = Infinity
  for (const r of points) {
    const v = f(r)
    if (!Number.isFinite(v)) {
      previous = null
      continue
    }
    if (previous) {
      if (v === 0) {
        if (Math.abs(r) < bestDistance) {
          bestDistance = Math.abs(r)
          bestBracket = [r, r]
        }
      } else if (negative(previous.v) !== negative(v) && previous.v !== 0) {
        const distance = Math.min(Math.abs(previous.r), Math.abs(r))
        if (distance < bestDistance) {
          bestDistance = distance
          bestBracket = [previous.r, r]
        }
      }
    }
    previous = { r, v }
  }
  if (!bestBracket) return null
  let [lo, hi] = bestBracket
  if (lo === hi) return lo * 100
  let flo = f(lo)
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2
    const fm = f(mid)
    if (fm === 0) {
      lo = mid
      hi = mid
      break
    }
    if (negative(fm) === negative(flo)) {
      lo = mid
      flo = fm
    } else hi = mid
  }
  return ((lo + hi) / 2) * 100
}

/** Net present value at `i` percent per period of `cf0` followed by flows, each repeated `count` times. */
export function npv(cf0: number, flows: CashFlow[], i: number): number {
  const r = i / 100
  let total = cf0
  let t = 0
  for (const flow of flows) {
    for (let k = 0; k < flow.count; k++) {
      t += 1
      total += flow.amount / Math.pow(1 + r, t)
    }
  }
  // Binary rounding can leave a trace where the ten-digit machine gets exactly zero.
  const largest = Math.max(Math.abs(cf0), ...flows.map((f) => Math.abs(f.amount)))
  return Math.abs(total) <= largest * 1e-12 ? 0 : total
}

/** Internal rate of return in percent, or null if there is none. */
export function irr(cf0: number, flows: CashFlow[]): number | null {
  const f = (r: number) => npv(cf0, flows, r * 100)
  const points: number[] = [-0.9999]
  let r = -0.99
  while (r < 10) {
    points.push(r)
    r += r < 0.5 ? 0.01 : 0.25
  }
  let best: [number, number] | null = null
  let bestDistance = Infinity
  for (let k = 0; k + 1 < points.length; k++) {
    const a = points[k]!
    const b = points[k + 1]!
    const fa = f(a)
    const fb = f(b)
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) continue
    if (fa === 0) {
      if (Math.abs(a) < bestDistance) {
        bestDistance = Math.abs(a)
        best = [a, a]
      }
    } else if (negative(fa) !== negative(fb)) {
      const d = Math.min(Math.abs(a), Math.abs(b))
      if (d < bestDistance) {
        bestDistance = d
        best = [a, b]
      }
    }
  }
  if (!best) return null
  let [lo, hi] = best
  if (lo === hi) return lo * 100
  let flo = f(lo)
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2
    const fm = f(mid)
    if (negative(fm) === negative(flo)) {
      lo = mid
      flo = fm
    } else hi = mid
  }
  return ((lo + hi) / 2) * 100
}

/** Straight line (0), sum-of-the-years'-digits (1) and declining balance (2) for year `year`. */
export function depreciation(method: number, cost: number, salvage: number, life: number, year: number, factor: number): { amount: number; remaining: number } | null {
  if (!(life > 0 && year >= 1)) return null
  const base = cost - salvage
  switch (method) {
    case 0: {
      const d = base / life
      return { amount: d, remaining: base - d * year }
    }
    case 1: {
      const sum = (life * (life + 1)) / 2
      const d = (base * (life - year + 1)) / sum
      const before = year - 1
      const cumulative = (base * (before * life - (before * (before - 1)) / 2)) / sum
      return { amount: d, remaining: base - cumulative - d }
    }
    default: {
      const rate = factor / 100 / life
      const before = cost * Math.pow(1 - rate, year - 1)
      let d = before * rate
      if (before - d < salvage) d = Math.max(0, before - salvage)
      return { amount: d, remaining: before - d - salvage }
    }
  }
}
