// Commands that reach beyond the stack: variables, directories, programs, the solver and statistics.

import { badType, checked, COMMANDS, fail, type Command } from './commands'
import type { Calculator28 } from './calculator'
import { matrix } from './matrix'
import { isDirectory, real, type Directory, type Obj } from './objects'

const define = (name: string, command: Command) => (COMMANDS[name] = command)
const quoted = (v: string): Obj => ({ t: 'name', v, quoted: true })

define('STO', (c) => {
  const [value, name] = c.take(2) as [Obj, Obj]
  if (name.t !== 'name') return badType()
  c.store(name.v, value)
})
define('RCL', (c) => c.push(c.variable(c.name())))
define('PURGE', (c) => {
  const o = c.pop()
  const list = o.t === 'list' ? o.v : [o]
  for (const name of list) {
    if (name.t !== 'name') return badType()
    const d = c.directory()
    const found = d[name.v]
    if (isDirectory(found) && Object.keys(found).length) return fail('Non-Empty Directory')
    delete d[name.v]
  }
})
for (const op of ['+', '-', '*', '/']) define(`STO${op}`, (c) => {
  const [a, b] = c.take(2) as [Obj, Obj]
  // Either the variable or the amount may come first; the order sets the order of the operation.
  const name = b.t === 'name' ? b : a.t === 'name' ? a : badType()
  const other = name === b ? a : b
  const value = c.variable((name as { v: string }).v)
  c.push(...(name === b ? [value, other] : [other, value]))
  c.command(op)
  c.store((name as { v: string }).v, c.pop())
})
for (const [name, command] of [['SNEG', 'NEG'], ['SINV', 'INV'], ['SCONJ', 'CONJ']] as const) define(name, (c) => {
  const v = c.name()
  c.push(c.variable(v))
  c.command(command)
  c.store(v, c.pop())
})

define('MEM', (c) => c.push(real(32000 - Math.min(32000, JSON.stringify(c.home).length + JSON.stringify(c.stack).length))))
define('MENU', (c) => {
  const o = c.pop()
  if (o.t !== 'list') return badType()
  c.custom = o.v
  c.openMenu('CUSTOM')
})
define('ORDER', (c) => {
  const o = c.pop()
  if (o.t !== 'list') return badType()
  const d = c.directory()
  const first: Directory = {}
  for (const name of o.v) if (name.t === 'name' && d[name.v] !== undefined) first[name.v] = d[name.v]!
  c.replaceDirectory({ ...first, ...d })
})
define('PATH', (c) => c.push({ t: 'list', v: ['HOME', ...c.path].map(quoted) }))
define('HOME', (c) => void (c.path = []))
define('CRDIR', (c) => {
  const name = c.name()
  const d = c.directory()
  if (d[name] !== undefined) return fail('Directory Exists')
  c.replaceDirectory({ [name]: {}, ...d })
})
define('VARS', (c) => c.push({ t: 'list', v: Object.keys(c.directory()).map(quoted) }))
define('CLUSR', (c) => c.replaceDirectory({}))

define('LAST', (c) => {
  if (!c.flag(31)) return fail('LAST Disabled')
  c.push(...c.lastArgs)
})
define('KEY', (c) => {
  const key = c.keys.shift()
  if (key === undefined) c.push(real(0))
  else c.push({ t: 'str', v: key }, real(1))
})
define('BEEP', (c) => {
  const [f, d] = c.take(2) as [Obj, Obj]
  if (f.t !== 'real' || d.t !== 'real') return badType()
  if (!c.flag(51)) c.beeps.push([Math.min(4400, Math.abs(f.v)), Math.min(5, Math.abs(d.v))])
})
define('CLLCD', (c) => {
  c.shown = {}
  c.pixels = null
})
define('CLMF', (c) => void (c.message = null))
define('DISP', (c) => {
  const line = c.integer()
  const o = c.pop()
  c.shown[line] = o.t === 'str' ? o.v : c.format(o)
})
define('STOF', (c) => {
  const o = c.pop()
  if (o.t !== 'bin') return badType()
  const bits = BigInt(o.v)
  for (let n = 1; n <= 64; n++) c.setFlag(n, ((bits >> BigInt(n - 1)) & 1n) === 1n)
})
define('RCLF', (c) => {
  let bits = 0n
  for (let n = 1; n <= 64; n++) if (c.flag(n)) bits |= 1n << BigInt(n - 1)
  c.push({ t: 'bin', v: bits.toString() })
})
define('ERRN', (c) => c.push(c.binary(BigInt(c.lastError.number))))
define('ERRM', (c) => c.push({ t: 'str', v: c.lastError.message }))
// The recovery settings in the MODE menu. Flags 29 and 30 hold the two that have no flag of their own.
for (const [name, n] of [['CMD', 29], ['UNDOM', 30], ['LASTM', 31], ['ML', 45]] as const) define(name, (c) => {
  c.setFlag(n, !c.flag(n))
  const on = n === 29 || n === 30 ? !c.flag(n) : c.flag(n)
  c.message = [`${name.replace(/M$/, '')} ${on ? 'enabled' : 'disabled'}`]
})

// The solver.
define('STEQ', (c) => c.store('EQ', c.pop()))
define('RCEQ', (c) => c.push(c.variable('EQ')))
define('SOLVR', (c) => {
  c.variable('EQ')
  c.openMenu('SOLVR')
})

/** ROOT: expression, name, guess (or a list of two or three guesses). */
define('ROOT', (c) => {
  const [o, name, guess] = c.take(3) as [Obj, Obj, Obj]
  if (name.t !== 'name') return badType()
  const guesses = (guess.t === 'list' ? guess.v : [guess]).map((g) => (g.t === 'real' ? g.v : badType()))
  const f = (x: number) => c.sample(o, name.v, x)
  let a = guesses[0]!
  let b = guesses[1] ?? (a === 0 ? 0.01 : a * 1.01)
  if (a === b) b = a + 0.01
  let fa = f(a)
  let fb = f(b)
  for (let i = 0; i < 150 && fb !== 0; i++) {
    const bracketed = fa * fb < 0
    let next = fb === fa ? b + (b - a || 1) * 2 : b - (fb * (b - a)) / (fb - fa)
    if (bracketed && !(next > Math.min(a, b) && next < Math.max(a, b))) next = (a + b) / 2
    if (!bracketed) next = Math.max(b - 100 * Math.abs(b - a), Math.min(b + 100 * Math.abs(b - a), next))
    if (next === b || (bracketed && Math.abs(b - a) <= Math.abs(b) * 1e-14)) break
    const fn = f(next)
    if (!bracketed || fn * fb < 0) [a, fa] = [b, fb]
    else fa /= 2
    b = next
    fb = fn
  }
  const scale = Math.max(1, Math.abs(f(b + (Math.abs(b) || 1) * 0.01)))
  if (Math.abs(fb) > 1e-6 * scale && !(fa * fb < 0)) return fail('Constant?')
  c.store(name.v, real(checked(b)))
  c.push(real(checked(b)))
})

/** ∫: integrand, {name lower upper}, accuracy. Returns the value and an error estimate. */
define('∫', (c) => {
  const [o, limits, accuracy] = c.take(3) as [Obj, Obj, Obj]
  if (accuracy.t !== 'real' || limits.t !== 'list' || limits.v.length !== 3) return badType()
  const [name, lo, hi] = limits.v as [Obj, Obj, Obj]
  if (name.t !== 'name' || lo.t !== 'real' || hi.t !== 'real') return badType()
  const half = (hi.v - lo.v) / 2
  const tolerance = Math.max(1e-11, accuracy.v)
  // Romberg on a substitution that never samples the ends.
  const f = (u: number) => c.sample(o, name.v, (hi.v + lo.v) / 2 + (half * u * (3 - u * u)) / 2) * half * 1.5 * (1 - u * u)
  let previous: number[] = []
  let value = 0
  let doubt = Infinity
  let sum = 0
  for (let level = 0; level < 12; level++) {
    const h = 1 / 2 ** level
    for (let i = 0; i < 2 ** level; i++) sum += f(-1 + (2 * i + 1) * h)
    const row = [sum * h]
    for (let k = 1; k <= level; k++) row.push(row[k - 1]! + (row[k - 1]! - previous[k - 1]!) / (4 ** k - 1))
    const next = row[row.length - 1]!
    doubt = Math.abs(next - value)
    value = next
    previous = row
    if (level > 3 && doubt <= tolerance * Math.abs(value)) break
  }
  c.push(real(checked(value)), real(checked(Math.max(doubt, tolerance * Math.abs(value)))))
})

// Statistics: the data are the rows of the matrix in ΣDAT.
const data = (c: Calculator28): number[][] => {
  const o = c.lookup('ΣDAT')
  if (!o || isDirectory(o)) return []
  if (o.t !== 'arr') return badType()
  return (Array.isArray(o.v[0]) ? o.v : (o.v as number[]).map((v) => [v])) as number[][]
}
const columns = (c: Calculator28): [number, number] => {
  const p = c.lookup('ΣPAR')
  if (p && !isDirectory(p) && p.t === 'list') return p.v.slice(0, 2).map((x) => (x.t === 'real' ? x.v : 1)) as [number, number]
  return [1, 2]
}
const needRows = (c: Calculator28, n: number) => {
  const rows = data(c)
  return rows.length >= n ? rows : fail(rows.length ? 'Insufficient Σ Data' : 'Nonexistent ΣDAT')
}
const vectorOrValue = (values: number[]): Obj => (values.length === 1 ? real(checked(values[0]!)) : { t: 'arr', v: values.map(checked) })
const perColumn = (c: Calculator28, min: number, f: (col: number[]) => number) => {
  const rows = needRows(c, min)
  c.push(vectorOrValue(rows[0]!.map((_, j) => f(rows.map((r) => r[j]!)))))
}
const total = (v: number[]) => v.reduce((a, b) => a + b, 0)
const mean = (v: number[]) => total(v) / v.length
const variance = (v: number[]) => total(v.map((x) => (x - mean(v)) ** 2)) / (v.length - 1)

const save = (c: Calculator28, rows: number[][]) => {
  const d = c.directory()
  if (!rows.length) delete d.ΣDAT
  else c.store('ΣDAT', { t: 'arr', v: rows })
}
define('Σ+', (c) => {
  const o = c.pop()
  const row = o.t === 'real' ? [o.v] : o.t === 'arr' ? matrix.flat(o.v) : badType()
  const rows = data(c)
  if (rows.length && rows[0]!.length !== row.length) return fail('Invalid Dimension')
  save(c, [...rows, row])
})
define('Σ-', (c) => {
  const rows = needRows(c, 1)
  c.push(vectorOrValue(rows[rows.length - 1]!))
  save(c, rows.slice(0, -1))
})
define('NΣ', (c) => c.push(real(data(c).length)))
define('CLΣ', (c) => save(c, []))
define('STOΣ', (c) => {
  const o = c.pop()
  if (o.t !== 'arr') return badType()
  c.store('ΣDAT', o)
})
define('RCLΣ', (c) => c.push(c.variable('ΣDAT')))
define('TOT', (c) => perColumn(c, 1, total))
define('MEAN', (c) => perColumn(c, 1, mean))
define('VAR', (c) => perColumn(c, 2, variance))
define('SDEV', (c) => perColumn(c, 2, (v) => Math.sqrt(variance(v))))
define('MAXΣ', (c) => perColumn(c, 1, (v) => Math.max(...v)))
define('MINΣ', (c) => perColumn(c, 1, (v) => Math.min(...v)))
define('COLΣ', (c) => {
  const [x, y] = c.take(2) as [Obj, Obj]
  c.store('ΣPAR', { t: 'list', v: [x, y] })
})

const pairs = (c: Calculator28) => {
  const rows = needRows(c, 2)
  const [i, j] = columns(c)
  if (i > rows[0]!.length || j > rows[0]!.length) return fail('Invalid Dimension')
  const x = rows.map((r) => r[i - 1]!)
  const y = rows.map((r) => r[j - 1]!)
  const mx = mean(x)
  const my = mean(y)
  const sxy = total(x.map((v, k) => (v - mx) * (y[k]! - my)))
  return { mx, my, sxy, sxx: total(x.map((v) => (v - mx) ** 2)), syy: total(y.map((v) => (v - my) ** 2)), n: rows.length }
}
define('CORR', (c) => {
  const p = pairs(c)
  c.push(real(p.sxx && p.syy ? checked(p.sxy / Math.sqrt(p.sxx * p.syy)) : fail('Infinite Result')))
})
define('COV', (c) => {
  const p = pairs(c)
  c.push(real(checked(p.sxy / (p.n - 1))))
})
const fit = (c: Calculator28) => {
  const p = pairs(c)
  const slope = p.sxx ? p.sxy / p.sxx : fail('Infinite Result')
  return { slope, intercept: p.my - slope * p.mx }
}
define('LR', (c) => {
  const { slope, intercept } = fit(c)
  c.push(real(checked(intercept)), real(checked(slope)))
})
define('PREDV', (c) => {
  const x = c.number()
  const { slope, intercept } = fit(c)
  c.push(real(checked(slope * x + intercept)))
})
