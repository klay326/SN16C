// FORM: an editor that rewrites a subexpression by the rules of algebra.

import { call, collect, expand, num, simplify, type Node } from './algebra'
import { COMMANDS } from './commands'
import type { App, Calculator28 } from './calculator'
import { real } from './objects'
import { at, nodeOf, objects, put } from './symbolic'

type Op = (n: Node) => Node | null

const is = (n: Node, ...f: string[]): n is { f: string; a: Node[] } => 'f' in n && f.includes(n.f)
const b = (f: string, x: Node, y: Node) => call(f, x, y)
const neg = (x: Node): Node => (is(x, 'neg') ? x.a[0]! : 'n' in x ? num(-x.n) : call('neg', x))
const inv = (x: Node): Node => (is(x, 'INV') ? x.a[0]! : call('INV', x))
const same = (x: Node, y: Node) => JSON.stringify(x) === JSON.stringify(y)
const LOGS = ['LOG', 'LN']
const POWERS = ['EXP', 'ALOG']

const commute: Op = (n) => {
  if (!is(n, '+', '-', '*', '/', '=')) return null
  const [x, y] = n.a as [Node, Node]
  return n.f === '-' ? b('+', neg(y), x) : n.f === '/' ? b('*', inv(y), x) : b(n.f, y, x)
}

// Associating moves parentheses within a family: sums, products, or powers.
const FAMILY: [string, string][] = [['+', '-'], ['*', '/']]
const associate = (left: boolean): Op => (n) => {
  if (is(n, '^')) {
    const [x, y] = n.a as [Node, Node]
    if (left) return is(y, '*') ? b('^', b('^', x, y.a[0]!), y.a[1]!) : null
    return is(x, '^') ? b('^', x.a[0]!, b('*', x.a[1]!, y)) : null
  }
  const family = FAMILY.find((f) => is(n, ...f))
  if (!family) return null
  const { f: outer, a } = n as unknown as { f: string; a: Node[] }
  const [x, y] = a as [Node, Node]
  const [plus, minus] = family
  const join = (p: string, q: string) => (p === q ? plus : minus)
  if (left) return is(y, ...family) ? b(join(outer, y.f), b(outer, x, y.a[0]!), y.a[1]!) : null
  return is(x, ...family) ? b(x.f, x.a[0]!, b(join(x.f, outer), x.a[1]!, y)) : null
}

const distributePrefix = (kind: 'neg' | 'INV'): Op => (n) => {
  if (!is(n, kind)) return null
  const x = n.a[0]!
  if (kind === 'neg') {
    if (is(x, '+', '-')) return b(x.f === '+' ? '-' : '+', neg(x.a[0]!), x.a[1]!)
    if (is(x, '*', '/')) return b(x.f, neg(x.a[0]!), x.a[1]!)
    if (is(x, ...LOGS)) return call(x.f, inv(x.a[0]!))
  } else {
    if (is(x, '*', '/')) return b(x.f === '*' ? '/' : '*', inv(x.a[0]!), x.a[1]!)
    if (is(x, '^')) return b('^', x.a[0]!, neg(x.a[1]!))
    if (is(x, ...POWERS)) return call(x.f, neg(x.a[0]!))
  }
  return null
}

const distribute = (left: boolean): Op => (n) => {
  if (is(n, ...LOGS)) {
    const x = n.a[0]!
    return is(x, '*', '/') ? b(x.f === '*' ? '+' : '-', call(n.f, x.a[0]!), call(n.f, x.a[1]!)) : null
  }
  if (is(n, ...POWERS)) {
    const x = n.a[0]!
    return is(x, '+', '-') ? b(x.f === '+' ? '*' : '/', call(n.f, x.a[0]!), call(n.f, x.a[1]!)) : null
  }
  if (!is(n, '*', '/', '^')) return null
  const [x, y] = n.a as [Node, Node]
  // ←D spreads the right operand over a sum on the left; D→ the other way about.
  if (left) {
    if (!is(x, '+', '-') || n.f === '^') return null
    return b(x.f, b(n.f, x.a[0]!, y), b(n.f, x.a[1]!, y))
  }
  if (!is(y, '+', '-')) return null
  if (n.f === '*') return b(y.f, b('*', x, y.a[0]!), b('*', x, y.a[1]!))
  if (n.f === '/') return inv(b(y.f, b('*', inv(x), y.a[0]!), b('*', inv(x), y.a[1]!)))
  return b(y.f === '+' ? '*' : '/', b('^', x, y.a[0]!), b('^', x, y.a[1]!))
}

const merge = (left: boolean): Op => (n) => {
  if (!is(n, '+', '-', '*', '/')) return null
  const [x, y] = n.a as [Node, Node]
  const sum = n.f === '+' || n.f === '-'
  if (sum && is(x, ...LOGS) && is(y, x.f)) return call(x.f, b(n.f === '+' ? '*' : '/', x.a[0]!, y.a[0]!))
  if (!sum && is(x, ...POWERS) && is(y, x.f)) return call(x.f, b(n.f === '*' ? '+' : '-', x.a[0]!, y.a[0]!))
  if (!is(x, '*', '/', '^') || !is(y, x.f)) return null
  const [p, q] = x.a as [Node, Node]
  const [r, s] = y.a as [Node, Node]
  if (left) {
    if (!same(p, r)) return null
    if (sum && x.f === '*') return b('*', p, b(n.f, q, s))
    if (!sum && x.f === '^') return b('^', p, b(n.f === '*' ? '+' : '-', q, s))
    return null
  }
  if (!same(q, s)) return null
  if (sum && (x.f === '*' || x.f === '/')) return b(x.f, b(n.f, p, r), q)
  if (!sum && x.f === '^') return b('^', b(n.f, p, r), q)
  return null
}

const logOfPower: Op = (n) => {
  if (!is(n, ...LOGS)) return null
  const x = n.a[0]!
  return is(x, '^') ? b('*', call(n.f, x.a[0]!), x.a[1]!) : null
}
const powerOfLog: Op = (n) => {
  if (!is(n, '*')) return null
  const x = n.a[0]!
  return is(x, ...LOGS) ? call(x.f, b('^', x.a[0]!, n.a[1]!)) : null
}
const splitPower: Op = (n) => {
  if (!is(n, ...POWERS)) return null
  const x = n.a[0]!
  if (is(x, '*')) return b('^', call(n.f, x.a[0]!), x.a[1]!)
  return is(x, '/') ? b('^', call(n.f, x.a[0]!), inv(x.a[1]!)) : null
}
const joinPower: Op = (n) => {
  if (!is(n, '^')) return null
  const x = n.a[0]!
  return is(x, ...POWERS) ? call(x.f, b('*', x.a[0]!, n.a[1]!)) : null
}
const addFractions: Op = (n) => {
  if (!is(n, '+', '-')) return null
  const [x, y] = n.a as [Node, Node]
  if (is(x, '/') && is(y, '/')) return b('/', b(n.f, b('*', x.a[0]!, y.a[1]!), b('*', x.a[1]!, y.a[0]!)), b('*', x.a[1]!, y.a[1]!))
  if (is(y, '/')) return b('/', b(n.f, b('*', x, y.a[1]!), y.a[0]!), y.a[1]!)
  return is(x, '/') ? b('/', b(n.f, x.a[0]!, b('*', x.a[1]!, y)), x.a[1]!) : null
}

export const OPERATIONS: Record<string, Op> = {
  '↔': commute, '←A': associate(true), 'A→': associate(false), '←D': distribute(true), 'D→': distribute(false), '←M': merge(true), 'M→': merge(false),
  '-()': distributePrefix('neg'), '1/()': distributePrefix('INV'), 'L*': logOfPower, 'L()': powerOfLog, 'E^': splitPower, 'E()': joinPower, AF: addFractions,
  DNEG: (n) => call('neg', call('neg', n)),
  DINV: (n) => call('INV', call('INV', n)),
  // Double negation or inversion, then distributing the inner one.
  '→-()': (n) => { const x = distributePrefix('neg')(call('neg', n)); return x && call('neg', x) },
  '→1/()': (n) => { const x = distributePrefix('INV')(call('INV', n)); return x && call('INV', x) },
  '*1': (n) => b('*', n, num(1)),
  '/1': (n) => b('/', n, num(1)),
  '^1': (n) => b('^', n, num(1)),
  '+1-1': (n) => b('-', b('+', n, num(1)), num(1)),
}

const INFIX = ['+', '-', '*', '/', '^', '=', '<', '>', '≤', '≥', '==', '≠']

/** The expression with every operation bracketed, and where each object lands in the text. */
export function layout(node: Node, format: (x: number) => string): { text: string; spans: [number, number][] } {
  let text = ''
  const spans: [number, number][] = []
  const mark = (s: string) => {
    spans.push([text.length, text.length + s.length])
    text += s
  }
  const walk = (n: Node): void => {
    if ('n' in n) return mark(format(n.n))
    if ('v' in n) return mark(n.v)
    if (n.a.length === 2 && INFIX.includes(n.f)) {
      text += '('
      walk(n.a[0]!)
      mark(n.f)
      walk(n.a[1]!)
      text += ')'
      return
    }
    mark(n.f === 'neg' ? '-' : n.f)
    text += '('
    n.a.forEach((x, i) => {
      if (i) text += ','
      walk(x)
    })
    text += ')'
  }
  walk(node)
  return { text, spans }
}

const WIDTH = 23

export class Form implements App {
  private cursor = 0
  private page = 0
  private level: string | null = null

  constructor(private node: Node) {}

  private path(): number[] {
    const list = objects(this.node)
    this.cursor = Math.max(0, Math.min(this.cursor, list.length - 1))
    return list[this.cursor]!.path
  }

  private menu(): string[] {
    const here = at(this.node, this.path())
    const ops = Object.keys(OPERATIONS).filter((name) => OPERATIONS[name]!(here) !== null)
    return ['COLCT', 'EXPAN', 'LEVEL', 'EXGET', '[←]', '[→]', ...ops]
  }

  labels(): string[] {
    const all = this.menu()
    const pages = Math.ceil(all.length / 6)
    const page = ((this.page % pages) + pages) % pages
    return all.slice(page * 6, page * 6 + 6)
  }

  menuKey(c: Calculator28, index: number): void {
    const label = this.labels()[index]
    if (!label) return
    this.level = null
    const path = this.path()
    const here = at(this.node, path)
    if (label === '[←]') return void (this.cursor = Math.max(0, this.cursor - 1))
    if (label === '[→]') return void (this.cursor = Math.min(objects(this.node).length - 1, this.cursor + 1))
    if (label === 'LEVEL') return void (this.level = `LEVEL ${path.length}`)
    if (label === 'EXGET') {
      c.app = null
      return c.push(c.settle(this.node), real(this.cursor + 1), c.settle(here))
    }
    const whole = label === 'COLCT' || label === 'EXPAN'
    const next = label === 'COLCT' ? collect(here) : label === 'EXPAN' ? simplify(expand(here)) : OPERATIONS[label]!(here)
    if (!next) return
    this.node = put(this.node, path, next)
    this.page = 0
    if (whole) this.cursor = 0
    else this.cursor = Math.max(0, objects(this.node).findIndex((o) => o.path.join() === path.join()))
  }

  key(_: Calculator28, key: string, shift: boolean): void {
    if (key === 'next') this.page += shift ? -1 : 1
  }

  close(c: Calculator28): void {
    c.push(c.settle(this.node))
  }

  rows(c: Calculator28): string[] {
    const { text, spans } = layout(this.node, (x) => c.format(real(x)))
    this.path()
    const [from, to] = spans[this.cursor]!
    const marked = `${text.slice(0, from)}\u0001${text.slice(from, to)}\u0002${text.slice(to)}`
    // Wrap into screen lines, keeping the marks, and show the pair holding the cursor.
    const lines: string[] = ['']
    let shown = 0
    let cursorLine = 0
    let open = false
    for (const ch of marked) {
      if (ch === '\u0001' || ch === '\u0002') {
        open = ch === '\u0001'
        if (open) cursorLine = lines.length - 1
        lines[lines.length - 1] += ch
        continue
      }
      if (shown === WIDTH) {
        if (open) lines[lines.length - 1] += '\u0002'
        lines.push(open ? '\u0001' : '')
        shown = 0
      }
      lines[lines.length - 1] += ch
      shown++
    }
    return [this.level ?? '', lines[cursorLine]!, lines[cursorLine + 1] ?? '', '']
  }
}

COMMANDS['FORM'] = (c) => {
  const node = nodeOf(c.pop())
  c.openApp(new Form(node))
}
