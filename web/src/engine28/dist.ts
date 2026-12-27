// Upper-tail probabilities for the STAT menu.

import { checked, COMMANDS, fail, gamma, type Command } from './commands'
import { real } from './objects'

const define = (name: string, command: Command) => (COMMANDS[name] = command)

const logGamma = (x: number): number => (x > 30 ? (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI) + 1 / (12 * x) - 1 / (360 * x ** 3) : Math.log(gamma(x)))

/** Q(a, x), the regularized upper incomplete gamma function. */
function upperGamma(a: number, x: number): number {
  if (x <= 0) return 1
  const front = Math.exp(a * Math.log(x) - x - logGamma(a))
  if (x < a + 1) {
    let term = 1 / a
    let sum = term
    for (let n = 1; n < 1000 && Math.abs(term) > Math.abs(sum) * 1e-16; n++) sum += term *= x / (a + n)
    return 1 - sum * front
  }
  // Lentz's continued fraction.
  let b = x + 1 - a
  let c = 1e300
  let d = 1 / b
  let h = d
  for (let i = 1; i < 1000; i++) {
    const an = -i * (i - a)
    b += 2
    d = 1 / (an * d + b || 1e-300)
    c = b + an / c || 1e-300
    h *= d * c
    if (Math.abs(d * c - 1) < 1e-15) break
  }
  return front * h
}

/** I_x(a, b), the regularized incomplete beta function. */
function beta(x: number, a: number, b: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  if (x > (a + 1) / (a + b + 2)) return 1 - beta(1 - x, b, a)
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)) / a
  let c = 1
  let d = 1 / (1 - ((a + b) * x) / (a + 1) || 1e-300)
  let h = d
  for (let m = 1; m < 1000; m++) {
    let step = 1
    for (const n of [(m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)), -((a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1))]) {
      d = 1 / (1 + n * d || 1e-300)
      c = 1 + n / c || 1e-300
      h *= step = d * c
    }
    if (Math.abs(step - 1) < 1e-15) break
  }
  return front * h
}

const degrees = (n: number) => (n >= 1 && n < 1e6 ? Math.round(n) : fail('Bad Argument Value'))

define('UTPN', (c) => {
  const x = c.number()
  const v = c.number()
  const m = c.number()
  if (v <= 0) return fail('Bad Argument Value')
  const z = (x - m) / Math.sqrt(2 * v)
  const tail = upperGamma(0.5, z * z) / 2
  c.push(real(checked(z >= 0 ? tail : 1 - tail)))
})
define('UTPC', (c) => {
  const x = c.number()
  const n = degrees(c.number())
  c.push(real(checked(upperGamma(n / 2, x / 2))))
})
define('UTPT', (c) => {
  const t = c.number()
  const n = degrees(c.number())
  const tail = beta(n / (n + t * t), n / 2, 0.5) / 2
  c.push(real(checked(t >= 0 ? tail : 1 - tail)))
})
define('UTPF', (c) => {
  const x = c.number()
  const d = degrees(c.number())
  const n = degrees(c.number())
  c.push(real(checked(x <= 0 ? 1 : beta(d / (d + n * x), d / 2, n / 2))))
})
