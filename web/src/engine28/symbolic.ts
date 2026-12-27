// Symbolic commands: solving, Taylor series and taking expressions apart.

import { call, collect, derivative, names, num, simplify, SyntaxFault, type Node } from './algebra'
import { algebraic, badType, COMMANDS, fail, type Command } from './commands'
import type { Calculator28 } from './calculator'
import { isDirectory, type Obj } from './objects'

const define = (name: string, command: Command) => (COMMANDS[name] = command)

export const nodeOf = (o: Obj): Node => (o.t === 'alg' ? o.v : o.t === 'name' ? { v: o.v } : o.t === 'real' ? num(o.v) : badType())
const nameOf = (o: Obj): string => (o.t === 'name' ? o.v : badType())

const occurrences = (node: Node, name: string): number =>
  'v' in node ? Number(node.v === name) : 'f' in node ? node.a.reduce((s, x) => s + occurrences(x, name), 0) : 0

const substitute = (node: Node, name: string, value: Node): Node =>
  'v' in node ? (node.v === name ? value : node) : 'f' in node ? { f: node.f, a: node.a.map((x) => substitute(x, name, value)) } : node

const times = (a: Node, b: Node) => call('*', a, b)
const sign = (node: Node) => simplify(node)

/** Rearranges `side = other` until `side` is just the name. */
function isolate(c: Calculator28, side: Node, other: Node, name: string): Node {
  const principal = c.flag(34)
  const pi: Node = c.constant('π')!.t === 'name' ? { v: 'π' } : num(3.14159265359)
  const turn = (n: number): Node => (c.radians ? times(num(n), pi) : num(180 * n))
  let used = 0
  const free = (letter: string): Node => ({ v: `${letter}1` })
  while (!('v' in side && side.v === name)) {
    if (!('f' in side) || ++used > 200) return fail('Unable to Isolate')
    const [a, b] = side.a as [Node, Node]
    const inA = occurrences(a, name) > 0
    const plusMinus = (x: Node) => (principal ? x : times({ v: 's1' }, x))
    const around = (x: Node, period: Node) => (principal ? x : call('+', x, times(period, free('n'))))
    const turns: Node = times(times(num(2), pi), { v: 'i' })
    switch (side.f) {
      case 'neg': [side, other] = [a, call('neg', other)]; break
      case '+': [side, other] = inA ? [a, call('-', other, b)] : [b, call('-', other, a)]; break
      case '-': [side, other] = inA ? [a, call('+', other, b)] : [b, call('-', a, other)]; break
      case '*': [side, other] = inA ? [a, call('/', other, b)] : [b, call('/', other, a)]; break
      case '/': [side, other] = inA ? [a, call('*', other, b)] : [b, call('/', a, other)]; break
      case '^':
        if (!inA) [side, other] = [b, around(call('/', call('LN', other), call('LN', a)), call('/', turns, call('LN', a)))]
        else if ('n' in b && b.n === 2) [side, other] = [a, plusMinus(call('√', other))]
        else if ('n' in b && Number.isInteger(b.n) && b.n % 2 === 0) [side, other] = [a, plusMinus(call('^', other, call('INV', b)))]
        else [side, other] = [a, call('^', other, call('INV', b))]
        break
      case 'SQ': [side, other] = [a, plusMinus(call('√', other))]; break
      case '√': [side, other] = [a, call('SQ', other)]; break
      case 'INV': [side, other] = [a, call('INV', other)]; break
      case 'EXP': [side, other] = [a, around(call('LN', other), turns)]; break
      case 'LN': [side, other] = [a, call('EXP', other)]; break
      case 'ALOG': [side, other] = [a, call('LOG', other)]; break
      case 'LOG': [side, other] = [a, call('ALOG', other)]; break
      case 'LNP1': [side, other] = [a, call('EXPM', other)]; break
      case 'EXPM': [side, other] = [a, call('LNP1', other)]; break
      case 'SIN': [side, other] = [a, principal ? call('ASIN', other) : call('+', times(call('ASIN', other), call('^', num(-1), free('n'))), times(turn(1), free('n')))]; break
      case 'COS': [side, other] = [a, around(plusMinus(call('ACOS', other)), turn(2))]; break
      case 'TAN': [side, other] = [a, around(call('ATAN', other), turn(1))]; break
      case 'ASIN': [side, other] = [a, call('SIN', other)]; break
      case 'ACOS': [side, other] = [a, call('COS', other)]; break
      case 'ATAN': [side, other] = [a, call('TAN', other)]; break
      case 'SINH': [side, other] = [a, call('ASINH', other)]; break
      case 'ASINH': [side, other] = [a, call('SINH', other)]; break
      case 'COSH': [side, other] = [a, plusMinus(call('ACOSH', other))]; break
      case 'ACOSH': [side, other] = [a, call('COSH', other)]; break
      case 'TANH': [side, other] = [a, call('ATANH', other)]; break
      case 'ATANH': [side, other] = [a, call('TANH', other)]; break
      default: return fail('Unable to Isolate')
    }
    other = sign(other)
  }
  return sign(other)
}

define('ISOL', (c) => {
  const [o, v] = c.take(2) as [Obj, Obj]
  const node = nodeOf(o)
  const name = nameOf(v)
  if (occurrences(node, name) !== 1) return fail('Unable to Isolate')
  const [left, right] = 'f' in node && node.f === '=' ? (node.a as [Node, Node]) : [node, num(0)]
  c.push(c.settle(occurrences(left, name) ? isolate(c, left, right, name) : isolate(c, right, left, name)))
})

/** Puts 0 in for a name and works out what becomes numeric. */
function atZero(c: Calculator28, node: Node, name: string): Node {
  c.numeric++
  try {
    return simplify(c.reduce(simplify(substitute(node, name, num(0))), 0))
  } finally {
    c.numeric--
  }
}

define('QUAD', (c) => {
  const [o, v] = c.take(2) as [Obj, Obj]
  const name = nameOf(v)
  let node = nodeOf(o)
  if ('f' in node && node.f === '=') node = call('-', node.a[0]!, node.a[1]!)
  const coefficient = (n: Node) => collect(simplify(substitute(n, name, num(0))))
  const first = derivative(node, name, c.angleFactor)
  const half = coefficient(derivative(first, name, c.angleFactor))
  const a = 'n' in half ? num(half.n / 2) : call('/', half, num(2))
  const b = coefficient(first)
  const k = coefficient(node)
  if ('n' in a && a.n === 0) {
    if ('n' in b && b.n === 0) return fail('Unable to Isolate')
    return c.push(c.settle(collect(call('/', call('neg', k), b))))
  }
  const disc = collect(call('-', call('^', b, num(2)), times(times(num(4), a), k)))
  const root: Node = !('n' in disc) ? call('√', disc) : disc.n >= 0 ? num(Number(Math.sqrt(disc.n).toPrecision(12))) : times({ v: 'i' }, num(Number(Math.sqrt(-disc.n).toPrecision(12))))
  const signed = c.flag(34) ? root : times({ v: 's1' }, root)
  c.push(c.settle(simplify(call('/', call('+', simplify(call('neg', b)), signed), simplify(times(num(2), a))))))
})

define('TAYLR', (c) => {
  const [o, v, n] = c.take(3) as [Obj, Obj, Obj]
  const name = nameOf(v)
  if (n.t !== 'real' || n.v < 0 || n.v > 20) return fail('Bad Argument Value')
  let slope = nodeOf(o)
  let series: Node = num(0)
  let factorial = 1
  for (let i = 0; i <= Math.round(n.v); i++) {
    if (i) {
      slope = collect(derivative(slope, name, c.angleFactor))
      factorial *= i
    }
    let k = atZero(c, slope, name)
    k = 'n' in k ? num(Number((k.n / factorial).toPrecision(12))) : factorial === 1 ? k : call('/', k, num(factorial))
    const power: Node = i === 0 ? num(1) : i === 1 ? { v: name } : call('^', { v: name }, num(i))
    series = call('+', series, times(k, power))
    if (JSON.stringify(slope).length > 20000) return fail('Insufficient Memory')
  }
  c.push(c.settle(collect(simplify(series))))
})

define('SHOW', (c) => {
  const [o, v] = c.take(2) as [Obj, Obj]
  const name = nameOf(v)
  const expose = (node: Node, depth: number): Node => {
    if (depth > 20) return fail('Circular Reference')
    if ('n' in node) return node
    if ('f' in node) return { f: node.f, a: node.a.map((x) => expose(x, depth)) }
    if (node.v === name) return node
    const value = c.lookup(node.v)
    if (!value || isDirectory(value) || (value.t !== 'alg' && value.t !== 'name')) return node
    const inner = expose(nodeOf(value), depth + 1)
    return names(inner).includes(name) ? inner : node
  }
  c.push(c.settle(expose(nodeOf(o), 0)))
})

/** The objects of an expression in the order they are written, each with its place in the tree. */
export function objects(node: Node, path: number[] = []): { path: number[] }[] {
  if (!('f' in node)) return [{ path }]
  const kids = node.a.map((x, i) => objects(x, [...path, i]))
  const infix = node.a.length === 2 && ['+', '-', '*', '/', '^', '=', '<', '>', '≤', '≥', '==', '≠'].includes(node.f)
  return infix ? [...kids[0]!, { path }, ...kids[1]!] : [{ path }, ...kids.flat()]
}

export const at = (node: Node, path: number[]): Node => path.reduce((n, i) => (n as { a: Node[] }).a[i]!, node)

export function put(node: Node, path: number[], value: Node): Node {
  if (!path.length) return value
  const { f, a } = node as { f: string; a: Node[] }
  return { f, a: a.map((x, i) => (i === path[0] ? put(x, path.slice(1), value) : x)) }
}

/** The place of object n (from 1); beyond the end means the whole expression. */
function position(node: Node, n: number): number[] {
  if (n < 1) return fail('Bad Argument Value')
  return objects(node)[n - 1]?.path ?? []
}

const algebraArguments = (c: Calculator28, count: number) => {
  const [o, n, ...rest] = c.take(count) as [Obj, Obj, ...Obj[]]
  if (n.t !== 'real') return badType()
  const node = nodeOf(o)
  return { node, path: position(node, Math.round(n.v)), rest }
}

define('OBGET', (c) => {
  const { node, path } = algebraArguments(c, 2)
  const found = at(node, path)
  c.push({ t: 'list', v: ['f' in found ? { t: 'cmd', v: found.f === 'neg' ? 'NEG' : found.f } : c.settle(found)] })
})
define('EXGET', (c) => {
  const { node, path } = algebraArguments(c, 2)
  c.push(c.settle(at(node, path)))
})
define('EXSUB', (c) => {
  const { node, path, rest } = algebraArguments(c, 3)
  c.push(algebraic(put(node, path, nodeOf(rest[0]!))))
})
define('OBSUB', (c) => {
  const { node, path, rest } = algebraArguments(c, 3)
  const list = rest[0]!
  if (list.t !== 'list' || list.v.length !== 1) return badType()
  const item = list.v[0]!
  const found = at(node, path)
  let next: Node
  if (item.t === 'cmd') {
    // A function takes the place of one with the same number of arguments.
    if (!('f' in found)) throw new SyntaxFault('Syntax Error')
    next = { f: item.v === 'NEG' ? 'neg' : item.v, a: found.a }
  } else {
    if ('f' in found) return badType()
    next = nodeOf(item)
  }
  c.push(algebraic(put(node, path, next)))
})
