// Algebraic objects: a small expression tree with infix parsing, display, derivative and tidying.

export type Node = { n: number } | { v: string } | { f: string; a: Node[] }

export const num = (n: number): Node => ({ n })
export const call = (f: string, ...a: Node[]): Node => ({ f, a })

const LEVEL: Record<string, number> = { '=': 1, '+': 2, '-': 2, '*': 3, '/': 3, neg: 4, '^': 5 }

export function showNode(node: Node, format: (x: number) => string, within = 0): string {
  if ('n' in node) {
    const text = format(node.n)
    return node.n < 0 && within > 2 ? `(${text})` : text
  }
  if ('v' in node) return node.v
  const level = LEVEL[node.f]
  if (level === undefined) return `${node.f}(${node.a.map((x) => showNode(x, format)).join(',')})`
  const [a, b] = node.a
  let text: string
  if (node.f === 'neg') text = `-${showNode(a!, format, level)}`
  else {
    // The right side of - / and ^ needs brackets at its own level.
    const tight = node.f === '-' || node.f === '/' || node.f === '^' ? 1 : 0
    text = `${showNode(a!, format, level)}${node.f}${showNode(b!, format, level + tight)}`
  }
  return level < within ? `(${text})` : text
}

export class SyntaxFault extends Error {}

/** Parses infix text such as SIN(X)^2+2*X=4. `isFunction` says which names may be applied. */
export function parseAlgebraic(text: string, isFunction: (name: string) => boolean): Node {
  const tokens = text.match(/(\d+\.?\d*|\.\d+)(E-?\d+)?|[^\s()+\-*/^=,]+|[()+\-*/^=,]/g) ?? []
  let at = 0
  const bad = (): never => {
    throw new SyntaxFault('Syntax Error')
  }
  const eat = (t: string) => (tokens[at] === t ? (at++, true) : false)
  const atom = (): Node => {
    const t = tokens[at++] ?? bad()
    if (/^(\d|\.\d)/.test(t)) return num(Number(t))
    if (t === '(') {
      const inner = equation()
      if (!eat(')') && at < tokens.length) bad()
      return inner
    }
    if (/^[()+\-*/^=,]$/.test(t)) return bad()
    if (tokens[at] !== '(') return { v: t }
    at++
    const name = t.toUpperCase()
    if (!isFunction(name)) return bad()
    const args = [equation()]
    while (eat(',')) args.push(equation())
    if (!eat(')') && at < tokens.length) bad()
    return call(name, ...args)
  }
  const power = (): Node => {
    const base = atom()
    return eat('^') ? call('^', base, signed()) : base
  }
  const signed = (): Node => {
    if (eat('-')) {
      const inner = signed()
      return 'n' in inner ? num(-inner.n) : call('neg', inner)
    }
    return power()
  }
  const chain = (ops: string[], next: () => Node) => () => {
    let node = next()
    while (ops.includes(tokens[at]!)) node = call(tokens[at++]!, node, next())
    return node
  }
  const product = chain(['*', '/'], signed)
  const sum = chain(['+', '-'], product)
  const equation = chain(['='], sum)
  const node = equation()
  return at === tokens.length ? node : bad()
}

export const names = (node: Node): string[] =>
  'v' in node ? [node.v] : 'f' in node ? [...new Set(node.a.flatMap(names))] : []

const same = (a: Node, b: Node) => JSON.stringify(a) === JSON.stringify(b)
const is = (node: Node, n: number) => 'n' in node && node.n === n

/** Folds arithmetic on numbers and drops terms that change nothing. */
export function simplify(node: Node): Node {
  if (!('f' in node)) return node
  const a = node.a.map(simplify)
  const [x, y] = a as [Node, Node]
  if (node.f === 'neg') return 'n' in x ? num(-x.n) : 'f' in x && x.f === 'neg' ? x.a[0]! : call('neg', x)
  if (a.length === 2 && 'n' in x && 'n' in y) {
    const v = node.f === '+' ? x.n + y.n : node.f === '-' ? x.n - y.n : node.f === '*' ? x.n * y.n : node.f === '/' ? x.n / y.n : node.f === '^' ? x.n ** y.n : NaN
    if (Number.isFinite(v)) return num(Number(v.toPrecision(12)))
  }
  switch (node.f) {
    case '+':
      if (is(x, 0)) return y
      if (is(y, 0)) return x
      if ('f' in y && y.f === 'neg') return call('-', x, y.a[0]!)
      break
    case '-':
      if (is(y, 0)) return x
      if (is(x, 0)) return simplify(call('neg', y))
      break
    case '*':
      if (is(x, 0) || is(y, 0)) return num(0)
      if (is(x, 1)) return y
      if (is(y, 1)) return x
      break
    case '/':
      if (is(x, 0)) return num(0)
      if (is(y, 1)) return x
      break
    case '^':
      if (is(y, 1)) return x
      if (is(y, 0) || is(x, 1)) return num(1)
      break
  }
  return { f: node.f, a }
}

/** Gathers like terms of a sum, as COLCT does for simple polynomials. */
export function collect(node: Node): Node {
  if (!('f' in node)) return node
  if (node.f === '=') return call('=', collect(node.a[0]!), collect(node.a[1]!))
  if (node.f !== '+' && node.f !== '-' && node.f !== 'neg') return simplify({ f: node.f, a: node.a.map(collect) })
  const terms: { factor: number; rest: Node | null }[] = []
  const add = (n: Node, sign: number) => {
    if ('f' in n && (n.f === '+' || n.f === '-')) {
      add(n.a[0]!, sign)
      return add(n.a[1]!, n.f === '-' ? -sign : sign)
    }
    if ('f' in n && n.f === 'neg') return add(n.a[0]!, -sign)
    let factor = sign
    let rest: Node | null = collect(n)
    if ('n' in rest) [factor, rest] = [sign * rest.n, null]
    else if ('f' in rest && rest.f === '*' && 'n' in rest.a[0]!) [factor, rest] = [sign * rest.a[0].n, rest.a[1]!]
    const found = terms.find((t) => (t.rest === null ? rest === null : rest !== null && same(t.rest, rest)))
    if (found) found.factor += factor
    else terms.push({ factor, rest })
  }
  add(node, 1)
  let out: Node | null = null
  for (const { factor, rest } of terms) {
    if (factor === 0) continue
    const size: number = out === null ? factor : Math.abs(factor)
    const term: Node = rest === null ? num(size) : size === 1 ? rest : size === -1 ? call('neg', rest) : call('*', num(size), rest)
    out = out === null ? term : call(factor < 0 ? '-' : '+', out, term)
  }
  return out ?? num(0)
}

/** Multiplies out products over sums, one layer at a time, as EXPAN does. */
export function expand(node: Node): Node {
  if (!('f' in node)) return node
  const [x, y] = node.a as [Node, Node]
  const sum = (n: Node): n is { f: string; a: Node[] } => 'f' in n && (n.f === '+' || n.f === '-')
  if (node.f === '*' && sum(y)) return call(y.f, call('*', x, y.a[0]!), call('*', x, y.a[1]!))
  if (node.f === '*' && sum(x)) return call(x.f, call('*', x.a[0]!, y), call('*', x.a[1]!, y))
  if (node.f === '/' && sum(x)) return call(x.f, call('/', x.a[0]!, y), call('/', x.a[1]!, y))
  if (node.f === '^' && sum(x) && 'n' in y && Number.isInteger(y.n) && y.n > 1) return call('*', x, y.n === 2 ? x : call('^', x, num(y.n - 1)))
  return { f: node.f, a: node.a.map(expand) }
}

/** d(node)/d(name). `angle` is the factor that turns the angle unit into radians. */
export function derivative(node: Node, name: string, angle: number): Node {
  const d = (n: Node): Node => {
    if ('n' in n) return num(0)
    if ('v' in n) return num(n.v === name ? 1 : 0)
    if (!names(n).includes(name)) return num(0)
    const [u, v] = n.a as [Node, Node]
    const du = d(u)
    const k = (x: Node) => (angle === 1 ? x : call('*', x, call('/', { v: 'π' }, num(180))))
    const chain = (outer: Node) => call('*', outer, du)
    switch (n.f) {
      case '+': case '-': return call(n.f, du, d(v))
      case '=': return call('=', du, d(v))
      case 'neg': return call('neg', du)
      case '*': return call('+', call('*', du, v), call('*', u, d(v)))
      case '/': return call('/', call('-', call('*', du, v), call('*', u, d(v))), call('^', v, num(2)))
      case '^':
        if (!names(v).includes(name)) return chain(call('*', v, call('^', u, simplify(call('-', v, num(1))))))
        return call('*', n, call('+', call('*', d(v), call('LN', u)), call('/', call('*', v, du), u)))
      case 'SIN': return chain(k(call('COS', u)))
      case 'COS': return call('neg', chain(k(call('SIN', u))))
      case 'TAN': return chain(k(call('INV', call('SQ', call('COS', u)))))
      case 'LN': return call('/', du, u)
      case 'LOG': return call('/', du, call('*', u, call('LN', num(10))))
      case 'EXP': return chain(n)
      case 'ALOG': return chain(call('*', n, call('LN', num(10))))
      case 'SQ': return chain(call('*', num(2), u))
      case '√': return call('/', du, call('*', num(2), n))
      case 'INV': return call('neg', call('/', du, call('SQ', u)))
      case 'SINH': return chain(call('COSH', u))
      case 'COSH': return chain(call('SINH', u))
      default: throw new SyntaxFault('Undefined Result')
    }
  }
  return simplify(d(node))
}
