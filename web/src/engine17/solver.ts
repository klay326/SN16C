// The equation solver: equations typed as text, solved for whichever variable is asked.

export class SolveError extends Error {}
const bad = (message = 'INVALID EQUATION'): never => {
  throw new SolveError(message)
}

type Node =
  | { k: 'num'; v: number }
  | { k: 'var'; n: string }
  | { k: 'call'; f: string; a: Node[] }
  | { k: 'op'; o: string; a: Node; b: Node }

export interface Lists {
  flow(name: string, n: number): number
  times(name: string, n: number): number
  flows(name: string): number
  item(name: string, n: number): number
  items(name: string): number
  today(): number
  now(): number
  days(a: number, b: number, basis: number): number
  addDays(date: number, n: number): number
}

const WIDTH: Record<string, number> = {
  ABS: 1, ALOG: 1, CDATE: 0, CTIME: 0, DATE: 2, DDAYS: 3, EXP: 1, EXPM1: 1, FACT: 1, FLOW: 2, FP: 1, HMS: 1, HRS: 1, IDIV: 2, IF: 3, INT: 1, INV: 1, IP: 1, ITEM: 2, LN: 1,
  LNP1: 1, LOG: 1, MAX: 2, MIN: 2, MOD: 2, PI: 0, RND: 2, SGN: 1, SIZEC: 1, SIZES: 1, SPFV: 2, SPPV: 2, SQ: 1, SQRT: 1, 'Σ': 5, TRN: 2, USFV: 2, USPV: 2, '#T': 2, NOT: 1,
}
/** Functions whose first argument names a list. */
const NAMED = ['FLOW', 'ITEM', 'SIZEC', 'SIZES', '#T']

export function parse(text: string): { left: Node; right: Node | null } {
  const tokens = text.toUpperCase().match(/\d+(\.\d*)?(ᴇ-?\d+)?|\.\d+|<=|>=|<>|[≤≥≠]|#T|[A-ZΣ$_%#][A-Z0-9Σ$_%#.]*|\S/g) ?? []
  let at = 0
  const peek = () => tokens[at]
  const take = (want?: string) => {
    const t = tokens[at++]
    if (t === undefined || (want && t !== want)) return bad()
    return t
  }
  const logical = (): Node => {
    let a = comparison()
    while (peek() === 'AND' || peek() === 'OR' || peek() === 'XOR') a = { k: 'op', o: take(), a, b: comparison() }
    return a
  }
  let top = true
  const comparison = (): Node => {
    let a = sum()
    const marks = top ? ['<', '>', '≤', '≥', '≠', '<=', '>=', '<>'] : ['=', '<', '>', '≤', '≥', '≠', '<=', '>=', '<>']
    if (marks.includes(peek() ?? '')) a = { k: 'op', o: take(), a, b: sum() }
    return a
  }
  const sum = (): Node => {
    let a = product()
    while (peek() === '+' || peek() === '-' || peek() === '−') a = { k: 'op', o: take() === '+' ? '+' : '-', a, b: product() }
    return a
  }
  const product = (): Node => {
    let a = signed()
    while (['*', '×', '/', '÷'].includes(peek() ?? '')) a = { k: 'op', o: ['*', '×'].includes(take()) ? '*' : '/', a, b: signed() }
    return a
  }
  const signed = (): Node => {
    if (peek() === '-' || peek() === '−') {
      take()
      return { k: 'op', o: '-', a: { k: 'num', v: 0 }, b: signed() }
    }
    return power()
  }
  const power = (): Node => {
    const a = atom()
    if (peek() !== '^') return a
    take()
    return { k: 'op', o: '^', a, b: signed() }
  }
  const atom = (): Node => {
    const t = take()
    if (/^[\d.]/.test(t)) return { k: 'num', v: Number(t.replace('ᴇ', 'E')) }
    if (t === '(') {
      const was = top
      top = false
      const inner = logical()
      top = was
      take(')')
      return inner
    }
    if (!/^[A-ZΣ$_%#]/.test(t)) return bad()
    const width = WIDTH[t]
    if (width === undefined || (width > 0 && peek() !== '(')) return width === undefined && peek() !== '(' ? { k: 'var', n: t } : bad()
    const args: Node[] = []
    if (width > 0) {
      const was = top
      top = false
      take('(')
      for (let k = 0; k < width; k++) {
        if (k) take(':')
        args.push(logical())
      }
      take(')')
      top = was
    }
    return { k: 'call', f: t, a: args }
  }
  const left = logical()
  let right: Node | null = null
  if (peek() === '=') {
    take()
    right = logical()
  }
  if (at < tokens.length) return bad()
  return { left, right }
}

/** The variables of an equation in the order they appear. */
export function variablesIn(text: string): string[] {
  const found: string[] = []
  const walk = (n: Node | null): void => {
    if (!n) return
    if (n.k === 'var') {
      if (!found.includes(n.n)) found.push(n.n)
    } else if (n.k === 'op') {
      walk(n.a)
      walk(n.b)
    } else if (n.k === 'call') {
      const counter = n.f === 'Σ' && n.a[0]?.k === 'var' ? n.a[0].n : null
      const before = new Set(found)
      n.a.forEach((a, k) => !(k === 0 && NAMED.includes(n.f)) && walk(a))
      // A summation counter isn't something to ask for.
      if (counter && !before.has(counter)) found.splice(found.indexOf(counter), 1)
    }
  }
  const e = parse(text)
  walk(e.left)
  walk(e.right)
  return found
}

function run(n: Node, vars: Map<string, number>, lists: Lists): number {
  if (n.k === 'num') return n.v
  if (n.k === 'var') return vars.get(n.n) ?? 0
  if (n.k === 'op') {
    const a = run(n.a, vars, lists)
    const b = run(n.b, vars, lists)
    switch (n.o) {
      case '+': return a + b
      case '-': return a - b
      case '*': return a * b
      case '/': return b === 0 ? bad('CALCULATION ERROR') : a / b
      case '^': return a ** b
      case '=': return Number(a === b)
      case '<': return Number(a < b)
      case '>': return Number(a > b)
      case '≤': case '<=': return Number(a <= b)
      case '≥': case '>=': return Number(a >= b)
      case '≠': case '<>': return Number(a !== b)
      case 'AND': return Number(a !== 0 && b !== 0)
      case 'OR': return Number(a !== 0 || b !== 0)
      default: return Number((a !== 0) !== (b !== 0))
    }
  }
  const v = (k: number) => run(n.a[k]!, vars, lists)
  const name = () => (n.a[0]!.k === 'var' ? n.a[0]!.n : bad())
  switch (n.f) {
    case 'IF': return v(0) !== 0 ? v(1) : v(2)
    case 'Σ': {
      const counter = name()
      const [from, to, step] = [v(1), v(2), v(3)]
      if (step === 0 || (to - from) / step > 10000) return bad('CALCULATION ERROR')
      const saved = vars.get(counter)
      let total = 0
      for (let i = from; step > 0 ? i <= to : i >= to; i += step) {
        vars.set(counter, i)
        total += v(4)
      }
      if (saved === undefined) vars.delete(counter)
      else vars.set(counter, saved)
      return total
    }
    case 'ABS': return Math.abs(v(0))
    case 'ALOG': return 10 ** v(0)
    case 'CDATE': return lists.today()
    case 'CTIME': return lists.now()
    case 'DATE': return lists.addDays(v(0), v(1))
    case 'DDAYS': return lists.days(v(0), v(1), v(2))
    case 'EXP': return Math.exp(v(0))
    case 'EXPM1': return Math.expm1(v(0))
    case 'FACT': {
      const x = v(0)
      if (x < 0 || !Number.isInteger(x) || x > 170) return bad('CALCULATION ERROR')
      let out = 1
      for (let k = 2; k <= x; k++) out *= k
      return out
    }
    case 'FLOW': return lists.flow(name(), v(1))
    case '#T': return lists.times(name(), v(1))
    case 'SIZEC': return lists.flows(name())
    case 'ITEM': return lists.item(name(), v(1))
    case 'SIZES': return lists.items(name())
    case 'FP': return v(0) - Math.trunc(v(0))
    case 'HMS': {
      const x = Math.abs(v(0))
      const s = Math.round((x % 1) * 3600)
      return Math.sign(v(0)) * (Math.trunc(x) + Math.trunc(s / 60) / 100 + (s % 60) / 10000)
    }
    case 'HRS': {
      const x = Math.abs(v(0))
      const m = Math.floor((x % 1) * 100 + 1e-9)
      return Math.sign(v(0)) * (Math.trunc(x) + m / 60 + (((x % 1) * 100 - m) * 100) / 3600)
    }
    case 'IDIV': return Math.trunc(v(0) / v(1))
    case 'INT': return Math.floor(v(0))
    case 'INV': return v(0) === 0 ? bad('CALCULATION ERROR') : 1 / v(0)
    case 'IP': return Math.trunc(v(0))
    case 'LN': return Math.log(v(0))
    case 'LNP1': return Math.log1p(v(0))
    case 'LOG': return Math.log10(v(0))
    case 'MAX': return Math.max(v(0), v(1))
    case 'MIN': return Math.min(v(0), v(1))
    case 'MOD': return v(0) - v(1) * Math.floor(v(0) / v(1))
    case 'NOT': return Number(v(0) === 0)
    case 'PI': return 3.14159265359
    case 'RND': return Number(v(0).toFixed(Math.max(0, Math.min(11, v(1)))))
    case 'SGN': return Math.sign(v(0))
    case 'SPFV': return (1 + v(0) / 100) ** v(1)
    case 'SPPV': return (1 + v(0) / 100) ** -v(1)
    case 'SQ': return v(0) ** 2
    case 'SQRT': return Math.sqrt(v(0))
    case 'TRN': return Number(Math.trunc(v(0) * 10 ** v(1)) / 10 ** v(1))
    case 'USFV': return v(0) === 0 ? v(1) : ((1 + v(0) / 100) ** v(1) - 1) / (v(0) / 100)
    case 'USPV': return v(0) === 0 ? v(1) : (1 - (1 + v(0) / 100) ** -v(1)) / (v(0) / 100)
    default: return bad()
  }
}

/** Finds the value of `unknown` that makes both sides equal, starting from its current value. */
export function solve(text: string, unknown: string, values: Map<string, number>, lists: Lists): number {
  const e = parse(text)
  const vars = new Map(values)
  // A variable alone on one side is worked out directly.
  if (e.left.k === 'var' && e.left.n === unknown && e.right && !uses(e.right, unknown)) return finite(run(e.right, vars, lists))
  if (e.right?.k === 'var' && e.right.n === unknown && !uses(e.left, unknown)) return finite(run(e.left, vars, lists))
  const f = (x: number) => {
    vars.set(unknown, x)
    try {
      return run(e.left, vars, lists) - (e.right ? run(e.right, vars, lists) : 0)
    } catch {
      return NaN
    }
  }
  const start = values.get(unknown) ?? 0
  const guesses = [start, start === 0 ? 1 : start * 1.01, 0.01, 1, 10, 100, 1000, -1, -100, 1e5, -1e5, 1e-4]
  let low: [number, number] | null = null
  let high: [number, number] | null = null
  for (const x of guesses) {
    const y = f(x)
    if (y === 0) return x
    if (y < 0) low = [x, y]
    if (y > 0) high = [x, y]
    if (low && high) break
  }
  if (!low || !high) return bad('NO SOLUTION FOUND')
  let [a, fa] = low
  let [b, fb] = high
  for (let k = 0; k < 200; k++) {
    let m = b - (fb * (b - a)) / (fb - fa)
    if (!(m > Math.min(a, b) && m < Math.max(a, b)) || k % 4 === 3) m = (a + b) / 2
    const fm = f(m)
    if (Number.isNaN(fm)) return bad('NO SOLUTION FOUND')
    if (fm === 0) return m
    if (fm < 0) [a, fa] = [m, fm]
    else [b, fb] = [m, fm]
    if (Math.abs(b - a) <= Math.abs(a) * 1e-13 + 1e-13) break
  }
  const x = Math.abs(fa) < Math.abs(fb) ? a : b
  // A sign change across a jump is not a solution.
  if (Math.abs(f(x)) > 1e-4 * (1 + Math.abs(run(e.left, vars, lists)))) return bad('NO SOLUTION FOUND')
  return x
}
const uses = (n: Node, name: string): boolean => (n.k === 'var' ? n.n === name : n.k === 'op' ? uses(n.a, name) || uses(n.b, name) : n.k === 'call' ? n.a.some((a) => uses(a, name)) : false)
const finite = (x: number) => (Number.isFinite(x) ? x : bad('CALCULATION ERROR'))
