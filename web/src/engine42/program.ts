// Programs: the listing, running, branching, the menus and input they can ask for, and the solver
// and integrator that call them.

import type { Arg, Calculator42 } from './calculator'
import { define, FUNCTIONS } from './functions'
import { err, num, tidy, type Obj } from './value'

export interface Instr { op: string; arg?: Arg; extra?: string }

const argText = (arg: Arg): string => {
  const ind = arg.ind ? 'IND ' : ''
  if ('st' in arg) return `${ind}ST ${arg.st}`
  return ind + ('n' in arg ? String(arg.n).padStart(2, '0') : `"${arg.name}"`)
}

export function listing(line: Instr): string {
  const { op, arg, extra } = line
  if (op === '#') return extra!.replace('E', 'ᴇ')
  if (op === '"') return `"${extra}"`
  if (op === 'KEYG2' || op === 'KEYX2') return `KEY ${extra} ${op === 'KEYG2' ? 'GTO' : 'XEQ'} ${argText(arg!)}`
  return arg ? `${op} ${argText(arg)}` : op
}

/** A to J and a to e are local labels, like the numbers. */
const local = (arg: Arg) => 'n' in arg || ('name' in arg && /^[A-Ja-e]$/.test(arg.name))
const same = (a: Arg, b: Arg) => ('n' in a ? 'n' in b && a.n === b.n : 'name' in a && 'name' in b && a.name === b.name)

export function findLabel(c: Calculator42, target: Arg): number {
  const arg = c.target(target)
  const n = c.program.length
  const is = (k: number) => c.program[k]!.op === 'LBL' && same(c.program[k]!.arg!, arg)
  if (local(arg)) {
    // Local labels are looked for in the current program, from here round.
    let start = Math.min(c.pc, n - 1)
    while (start > 0 && c.program[start - 1]!.op !== 'END') start--
    let end = start
    while (end < n - 1 && c.program[end]!.op !== 'END') end++
    const length = end - start + 1
    for (let k = 0; k < length; k++) {
      const at = start + ((Math.max(c.pc, start) - start + k) % length)
      if (is(at)) return at
    }
  } else {
    for (let k = 0; k < n; k++) if (is(k)) return k
  }
  return err('Label Not Found')
}

/** Runs the line at the program pointer. Returns false when the program stops. */
function step(c: Calculator42): boolean {
  const line = c.program[c.pc] ?? { op: 'END' }
  c.pc++
  if (line.op === 'END' || line.op === 'RTN') {
    const back = c.returns.pop()
    if (back === undefined) {
      c.pc = 0
      return false
    }
    c.pc = back
    return back >= 0
  }
  if (line.op === 'STOP') return false
  const passed = c.execute(line.op, line.arg, line.extra)
  if (!passed) c.pc++
  return true
}

/** Continues the program for a slice of steps, or one step for SST. */
export function resume(c: Calculator42, limit = 20000): void {
  c.running = true
  const single = limit === 1
  try {
    for (let k = 0; k < limit; k++) {
      if (!step(c) || c.halt) {
        c.running = c.keyWait
        c.halt = false
        return
      }
      if (c.keyWait || c.waiting > 0) return
    }
    if (single) c.running = false
  } catch (error) {
    c.running = false
    c.halt = false
    c.pc = Math.max(0, c.pc - 1)
    c.fault(error)
  }
}

/** Calls a program as a function for the solver and integrator, leaving the stack as it was. */
function evaluate(c: Calculator42, label: string, variable: string, value: number): number {
  const saved = [c.x, c.y, c.z, c.t, c.lastx, c.lift, c.pc, c.returns, c.running] as const
  c.vars.set(variable, num(value))
  c.nested++
  try {
    c.pc = findLabel(c, { name: label })
    c.returns = [-1]
    let steps = 0
    while (step(c)) if (++steps > 20000 || c.halt) return err('Solver Interrupted')
    return c.real()
  } finally {
    c.nested--
    ;[c.x, c.y, c.z, c.t, c.lastx, c.lift, c.pc, c.returns, c.running] = saved
  }
}

const named = (arg: Arg) => ('name' in arg ? arg.name : err('Invalid Data'))
const stored = (c: Calculator42, name: string, or: number) => {
  const v = c.vars.get(name)
  return v ? c.real(v) : or
}

define('PGMSL', (c, arg) => void (c.solveProgram = named(c.target(arg))), { param: 'label' })
define('PGMIN', (c, arg) => void (c.integrateProgram = named(c.target(arg))), { param: 'label' })
define('SOLVE', (c, arg) => {
  const variable = named(c.target(arg))
  const label = c.solveProgram ?? err('Nonexistent')
  const f = (x: number) => {
    try {
      return evaluate(c, label, variable, x)
    } catch {
      return NaN
    }
  }
  let a = stored(c, variable, 0)
  let b = c.solveGuesses > 1 ? c.real() : a === 0 ? 1 : a * 1.01
  if (a === b) b = a === 0 ? 1 : a * 1.01
  let fa = f(a)
  let fb = f(b)
  // Widen the search until the function changes sign, then close in by secant and bisection.
  for (let k = 0; k < 60 && !(fa * fb <= 0); k++) {
    const width = (Math.abs(b - a) || 1) * 1.6
    if (Math.abs(fa) < Math.abs(fb) || Number.isNaN(fb)) fa = f((a -= width))
    else fb = f((b += width))
  }
  if (!(fa * fb <= 0)) {
    c.vars.set(variable, num(tidy(Math.abs(fa) < Math.abs(fb) ? a : b)))
    return err('Sign Reversal Not Found')
  }
  for (let k = 0; k < 120 && fa !== 0 && fb !== 0 && Math.abs(b - a) > Math.abs(a) * 1e-12 + 1e-14; k++) {
    let m = b - (fb * (b - a)) / (fb - fa)
    const [low, high] = a < b ? [a, b] : [b, a]
    if (!(m > low && m < high) || k % 4 === 3) m = (a + b) / 2
    const fm = f(m)
    if (fm * fa <= 0) [b, fb] = [m, fm]
    else [a, fa] = [m, fm]
  }
  const [root, value, other] = Math.abs(fa) <= Math.abs(fb) ? [a, fa, b] : [b, fb, a]
  c.vars.set(variable, num(tidy(root)))
  c.z = num(tidy(value))
  c.y = num(tidy(other))
  c.x = num(tidy(root))
  c.lift = true
  c.message = `${variable}=${c.format(c.x)}`
}, { param: 'variable' })

define('∫', (c, arg) => {
  const variable = named(c.target(arg))
  const label = c.integrateProgram ?? err('Nonexistent')
  const [from, to] = [stored(c, 'LLIM', 0), stored(c, 'ULIM', 0)]
  const accuracy = Math.max(stored(c, 'ACC', 1e-4), 1e-11)
  const f = (x: number) => evaluate(c, label, variable, x)
  // Romberg on a change of variable that never samples the end points.
  const half = (to - from) / 2
  const middle = (from + to) / 2
  const g = (u: number) => f(middle + half * ((3 * u - u ** 3) / 2)) * 1.5 * (1 - u * u) * half
  let rows: number[] = [0]
  let trapezoid = 0
  let estimate = 0
  let uncertainty = 0
  for (let level = 1; level <= 11; level++) {
    const n = 2 ** level
    let sum = 0
    for (let k = 1; k < n; k += 2) sum += g(-1 + (2 * k) / n)
    trapezoid = trapezoid / 2 + (sum * 2) / n
    const next = [trapezoid]
    for (let k = 1; k < level; k++) next[k] = next[k - 1]! + (next[k - 1]! - rows[k - 1]!) / (4 ** k - 1)
    const value = next[next.length - 1]!
    uncertainty = Math.abs(value - estimate)
    estimate = value
    rows = next
    if (level > 4 && uncertainty <= accuracy * Math.abs(value)) break
  }
  c.y = num(tidy(uncertainty))
  c.x = num(tidy(estimate))
  c.lift = true
  c.message = `∫=${c.format(c.x)}`
}, { param: 'variable' })

// ----- branching

define('LBL', () => {}, { param: 'label' })
define('MVAR', () => {}, { param: 'variable' })
define('END', () => {})
define('RTN', (c) => {
  c.pc = 0
})
define('STOP', (c) => void (c.halt = true))
define('GTO', (c, arg) => void (c.pc = findLabel(c, arg)), { param: 'label' })
define('XEQ', (c, arg) => {
  const target = c.target(arg)
  // XEQ by name also reaches the built-in functions.
  if ('name' in target && !c.program.some((l) => l.op === 'LBL' && l.arg && same(l.arg, target))) {
    const f = FUNCTIONS[target.name]
    if (f && !f.param) return f.run(c, target)
  }
  const at = findLabel(c, target)
  if (c.running) {
    if (c.returns.length >= 8) c.returns.shift()
    c.returns.push(c.pc)
  } else {
    c.returns = []
    c.running = true
  }
  c.pc = at
}, { param: 'label' })

for (const [op, up] of [['ISG', true], ['DSE', false]] as const) define(op, (c, arg) => {
  const v = c.real(c.read(arg))
  const [whole, part = ''] = Math.abs(v).toFixed(5).split('.')
  let i = Number(whole) * (v < 0 ? -1 : 1)
  const end = Number(part.slice(0, 3))
  const by = Number(part.slice(3, 5)) || 1
  i += up ? by : -by
  c.write(arg, num(tidy((i < 0 ? -1 : 1) * (Math.abs(i) + Number(`0.${part}`)))))
  return up ? i <= end : i > end
}, { param: 'register' })

// ----- pausing and input

define('PSE', (c) => void (c.waiting = 1))
define('PROMP', (c) => {
  c.message = c.alpha
  c.halt = true
})
define('INPUT', (c, arg) => {
  const target = c.target(arg)
  let value: Obj
  if ('name' in target) {
    if (!c.vars.has(target.name)) c.vars.set(target.name, num(0))
    value = c.vars.get(target.name)!
  } else value = c.read(target)
  c.push(value)
  c.inputName = target
  c.message = `${'name' in target ? target.name : 'n' in target ? `R${String(target.n).padStart(2, '0')}` : target.st}?${c.format(value)}`
  c.halt = true
}, { param: 'register' })
define('GETKE', (c) => {
  if (c.nested) return err('Restricted Operation')
  c.keyWait = c.waitingForKey = true
})

// ----- the programmable menu

define('MENU', (c) => {
  c.closeMenus()
  c.openMenu('MENU')
})
for (const [op, jump] of [['KEYG', 'GTO'], ['KEYX', 'XEQ']] as const) {
  // The key number is asked for first, then the label.
  define(op, (c, arg) => {
    const n = 'n' in arg ? arg.n : err('Invalid Data')
    if (n < 1 || n > 9) return err('Invalid Data')
    c.prompt = { command: `${op}2`, op: `${op}2`, kind: 'label', digits: '', ind: false, stack: false, name: null, extra: String(n) }
  }, { param: 'digits', immediate: true })
  define(`${op}2`, (c, arg, extra) => {
    if (!arg) return err('Invalid Data')
    const k = Number(extra) - 1
    c.keyMenu[k] = { op: jump, label: arg }
    c.menuLabels[k] = 'name' in arg ? arg.name : String('n' in arg ? arg.n : '')
  })
}
define('VARME', (c, arg) => {
  c.varProgram = named(c.target(arg))
  c.integrating = false
  c.closeMenus()
  c.openMenu('VARMENU')
}, { param: 'label' })

// ----- editing

define('CLP', (c, arg) => {
  let at = findLabel(c, arg)
  while (at > 0 && c.program[at - 1]!.op !== 'END') at--
  let end = at
  while (c.program[end] && c.program[end]!.op !== 'END') end++
  c.program.splice(at, end - at + 1)
  if (!c.program.length || c.program[c.program.length - 1]!.op !== 'END') c.program.push({ op: 'END' })
  c.pc = Math.min(at, c.program.length - 1)
}, { param: 'label', immediate: true })
define('DEL', (c, arg) => {
  const n = 'n' in arg ? arg.n : 1
  for (let k = 0; k < n && c.program[c.pc] && c.program[c.pc]!.op !== 'END'; k++) c.program.splice(c.pc, 1)
}, { param: 'size', immediate: true })
define('PRP', (c) => c.program.forEach((line, k) => c.paper.push(`${String(k + 1).padStart(2, '0')} ${listing(line)}`.slice(0, 24))))

// A number keyed into a program.
define('#', (c, _, extra) => c.push(num(c.parseNumber(extra ?? err('Invalid Data')))))
