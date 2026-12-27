// Turns a command line into objects.

import { parseAlgebraic, SyntaxFault } from './algebra'
import { type Modes, type Obj } from './objects'

export interface Words {
  /** The command a word stands for, if any. */
  command(word: string): string | undefined
  isFunction(name: string): boolean
}

const BASES: Record<string, string> = { d: '', h: '0x', o: '0o', b: '0b' }

export function parseLine(text: string, words: Words, modes: Modes): Obj[] {
  let at = 0
  const bad = (): never => {
    throw new SyntaxFault('Syntax Error')
  }
  const separator = () => (modes.comma ? /[\s;]/ : /[\s,]/)
  const skip = () => {
    while (at < text.length && separator().test(text[at]!)) at++
  }
  const until = (end: string) => {
    const close = text.indexOf(end, at)
    const inner = text.slice(at, close < 0 ? text.length : close)
    at = close < 0 ? text.length : close + 1
    return inner
  }
  const toNumber = (s: string) => {
    const t = modes.comma ? s.replace(',', '.') : s
    return /^[+-]?(\d+\.?\d*|\.\d+)(E[+-]?\d+)?$/i.test(t) ? Number(t) : null
  }
  const sequence = (end: string): Obj[] => {
    const out: Obj[] = []
    for (;;) {
      skip()
      if (at >= text.length) return out
      if (end && text[at] === end) {
        at++
        return out
      }
      out.push(one())
    }
  }
  const vector = (): number[] | number[][] => {
    skip()
    if (text[at] === '[') {
      const rows: number[][] = []
      while (text[at] === '[') {
        at++
        rows.push(vector() as number[])
        skip()
      }
      if (text[at] === ']') at++
      if (rows.some((r) => r.length !== rows[0]!.length)) bad()
      return rows
    }
    const row: number[] = []
    for (;;) {
      skip()
      if (at >= text.length) return row.length ? row : bad()
      if (text[at] === ']') {
        at++
        return row.length ? row : bad()
      }
      row.push(toNumber(word()) ?? bad())
    }
  }
  const word = () => {
    const start = at
    at++
    while (at < text.length && !separator().test(text[at]!) && !/['"«»{}[\]()#]/.test(text[at]!)) at++
    return text.slice(start, at)
  }
  const one = (): Obj => {
    const c = text[at]!
    if (c === "'") {
      at++
      const inner = until("'").trim()
      if (!inner) return bad()
      const node = parseAlgebraic(inner, words.isFunction)
      return 'v' in node ? { t: 'name', v: node.v, quoted: true } : { t: 'alg', v: node }
    }
    if (c === '"') {
      at++
      return { t: 'str', v: until('"') }
    }
    if (c === '«') {
      at++
      return { t: 'prog', v: sequence('»') }
    }
    if (c === '{') {
      at++
      return { t: 'list', v: sequence('}') }
    }
    if (c === '[') {
      at++
      return { t: 'arr', v: vector() }
    }
    if (c === '(') {
      at++
      const parts = until(')').split(modes.comma ? ';' : ',').map((p) => toNumber(p.trim()))
      const [re, im] = parts
      return parts.length === 2 && re != null && im != null ? { t: 'cplx', re, im } : bad()
    }
    if (c === '#') {
      at++
      skip()
      const digits = word()
      const last = digits.slice(-1).toLowerCase()
      const current = { DEC: 'd', HEX: 'h', OCT: 'o', BIN: 'b' }[modes.base]
      // A trailing letter names the base; in HEX mode B and D are digits, so h must be typed to end with them.
      const suffix = 'ho'.includes(last) || (modes.base !== 'HEX' && 'db'.includes(last)) ? last : current
      const body = suffix === last && last in BASES ? digits.slice(0, -1) : digits
      try {
        return { t: 'bin', v: BigInt.asUintN(modes.wordSize, BigInt(BASES[suffix]! + body)).toString() }
      } catch {
        return bad()
      }
    }
    if (/[»}\]]/.test(c) || c === ')') return bad()
    const w = word()
    const n = toNumber(w)
    if (n !== null) return { t: 'real', v: n }
    const command = words.command(w)
    return command ? { t: 'cmd', v: command } : { t: 'name', v: w, quoted: false }
  }
  return sequence('')
}
