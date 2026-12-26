// Date arithmetic and bond pricing (port of SN16C/HP12C/Calendar12C.swift). Dates are keyed as
// MM.DDYYYY, or DD.MMYYYY in day-first mode, and are valid from 1582 to 4046.

export interface DateParts {
  year: number
  month: number
  day: number
}

/** Integer division truncating toward zero, like Swift's `/` on Int. */
const idiv = (a: number, b: number): number => Math.trunc(a / b)

/** Days since 1970-01-01 in the proleptic Gregorian calendar. */
export function days(d: DateParts): number {
  const y = d.year - (d.month <= 2 ? 1 : 0)
  const era = idiv(y >= 0 ? y : y - 399, 400)
  const yoe = y - era * 400
  const doy = idiv(153 * (d.month + (d.month > 2 ? -3 : 9)) + 2, 5) + d.day - 1
  const doe = yoe * 365 + idiv(yoe, 4) - idiv(yoe, 100) + doy
  return era * 146_097 + doe - 719_468
}

export function dateFromDays(n: number): DateParts {
  const z = n + 719_468
  const era = idiv(z >= 0 ? z : z - 146_096, 146_097)
  const doe = z - era * 146_097
  const yoe = idiv(doe - idiv(doe, 1460) + idiv(doe, 36_524) - idiv(doe, 146_096), 365)
  const doy = doe - (365 * yoe + idiv(yoe, 4) - idiv(yoe, 100))
  const mp = idiv(5 * doy + 2, 153)
  const d = doy - idiv(153 * mp + 2, 5) + 1
  const m = mp < 10 ? mp + 3 : mp - 9
  return { year: yoe + era * 400 + (m <= 2 ? 1 : 0), month: m, day: d }
}

/** 1 for Monday through 7 for Sunday. */
export function weekday(n: number): number {
  return ((((n + 3) % 7) + 7) % 7) + 1
}

export function daysInMonth(y: number, m: number): number {
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!
}

export function parseDate(v: number, dayFirst: boolean): DateParts | null {
  if (!(v > 0)) return null
  const parts = v.toFixed(6).split('.')
  if (parts.length !== 2) return null
  const head = Number.parseInt(parts[0]!, 10)
  const frac = parts[1]!
  const day2 = Number.parseInt(frac.slice(0, 2), 10)
  const year = Number.parseInt(frac.slice(-4), 10)
  if ([head, day2, year].some(Number.isNaN)) return null
  const d = { year, month: dayFirst ? day2 : head, day: dayFirst ? head : day2 }
  if (d.year < 1582 || d.year > 4046 || d.month < 1 || d.month > 12) return null
  if (d.day < 1 || d.day > daysInMonth(d.year, d.month)) return null
  return d
}

export function encodeDate(d: DateParts, dayFirst: boolean): number {
  const head = dayFirst ? d.day : d.month
  const mid = dayFirst ? d.month : d.day
  return head + mid / 100 + d.year / 1_000_000
}

/** Days between dates on a 30-day-month, 360-day-year basis. */
export function days360(a: DateParts, b: DateParts): number {
  const d1 = Math.min(a.day, 30)
  const d2 = b.day === 31 && d1 >= 30 ? 30 : b.day
  return 360 * (b.year - a.year) + 30 * (b.month - a.month) + (d2 - d1)
}

function addMonths(d: DateParts, months: number): DateParts {
  const index = d.year * 12 + (d.month - 1) + months
  const y = idiv(index, 12)
  const m = (index % 12) + 1
  return { year: y, month: m, day: Math.min(d.day, daysInMonth(y, m)) }
}

/** The coupon date `halves` half-years before maturity (month ends stay month ends). */
function couponDate(maturity: DateParts, halves: number): DateParts {
  const d = addMonths(maturity, -6 * halves)
  if (maturity.day === daysInMonth(maturity.year, maturity.month)) d.day = daysInMonth(d.year, d.month)
  return d
}

/** Price per 100 of face (semi-annual coupons, actual/actual, redeemed at par) and accrued interest. */
export function bondPrice(settlement: DateParts, maturity: DateParts, yld: number, coupon: number): { price: number; accrued: number } | null {
  if (!(days(settlement) < days(maturity))) return null
  let n = 0
  let last = maturity
  while (days(last) > days(settlement)) {
    n += 1
    last = couponDate(maturity, n)
  }
  const e = days(couponDate(maturity, n - 1)) - days(last)
  const accruedDays = days(settlement) - days(last)
  const fraction = (e - accruedDays) / e
  const r = yld / 200
  const cp = coupon / 2
  const accrued = (cp * accruedDays) / e
  // In the last coupon period the discounting is simple.
  if (n === 1) return { price: (100 + cp) / (1 + fraction * r) - accrued, accrued }
  let p = 100 / Math.pow(1 + r, n - 1 + fraction)
  for (let j = 1; j <= n; j++) p += cp / Math.pow(1 + r, j - 1 + fraction)
  return { price: p - accrued, accrued }
}

const negative = (x: number): boolean => x < 0 || Object.is(x, -0)

/** Yield to maturity (percent) for a given clean price, by bisection. */
export function bondYield(settlement: DateParts, maturity: DateParts, target: number, coupon: number): number | null {
  const f = (y: number): number | null => {
    const p = bondPrice(settlement, maturity, y, coupon)
    return p === null ? null : p.price - target
  }
  let lo = -50.0
  let hi = 1000.0
  const flo = f(lo)
  const fhi = f(hi)
  if (flo === null || fhi === null || negative(flo) === negative(fhi)) return null
  let fl = flo
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2
    const fm = f(mid)
    if (fm === null) return null
    if (negative(fm) === negative(fl)) {
      lo = mid
      fl = fm
    } else hi = mid
  }
  return (lo + hi) / 2
}
