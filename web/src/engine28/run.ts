// The program interpreter. It is a generator that pauses before every step, so a program can be
// halted, single-stepped, made to wait, fed keys or interrupted.

import { SyntaxFault } from './algebra'
import { badType, COMMANDS, fail, Fault } from './commands'
import type { Calculator28 } from './calculator'
import { ArrayFault } from './matrix'
import { isDirectory, real, type Obj } from './objects'

export interface Step { step: Obj | null; halt?: true; wait?: number }
export type Run = Generator<Step, void, void>

/** ABORT and KILL: stops everything without an error message. */
export class Abort extends Error {}

export const isError = (e: unknown): e is Error => e instanceof Fault || e instanceof ArrayFault || e instanceof SyntaxFault

/** Words that only mean something as part of a program structure. */
export const STRUCTURE = ['IF', 'IFERR', 'THEN', 'ELSE', 'END', 'START', 'FOR', 'NEXT', 'STEP', 'DO', 'UNTIL', 'WHILE', 'REPEAT', '→']

const DEPTH = 100

/** Commands that run objects, and so may pause part way. */
export const FLOW: Record<string, (c: Calculator28) => Run> = {}
const flow = (name: string, f: (c: Calculator28) => Run) => {
  FLOW[name] = f
  COMMANDS[name] = (c) => c.drain(f(c))
}

function* evaluateName(c: Calculator28, name: string): Run {
  const local = c.local(name)
  if (local) return c.push(local)
  const found = c.lookup(name)
  if (found === undefined) return c.push(c.constant(name) ?? { t: 'name', v: name, quoted: true })
  if (isDirectory(found)) return c.enterDirectory(name, found)
  if (found.t === 'prog') return yield* runProgram(c, found.v)
  if (found.t === 'name') return yield* evaluate(c, found)
  c.push(found)
}

/** EVAL. */
export function* evaluate(c: Calculator28, o: Obj): Run {
  if (o.t === 'name') return yield* evaluateName(c, o.v)
  if (o.t === 'prog') return yield* runProgram(c, o.v)
  if (o.t === 'alg') return c.push(c.settle(c.reduce(o.v, 0)))
  if (o.t === 'cmd') return yield* obey(c, o.v)
  c.push(o)
}

export function* runProgram(c: Calculator28, items: Obj[]): Run {
  if (++c.depth > DEPTH) fail('Recursion Too Deep')
  const height = c.locals.length
  try {
    yield* run(c, items, 0, items.length)
  } finally {
    c.depth--
    c.locals.length = height
  }
}

/** One command by name. */
function* obey(c: Calculator28, name: string): Run {
  const f = FLOW[name]
  if (!f) return c.command(name)
  try {
    yield* f(c)
  } catch (error) {
    if (isError(error)) (error as { command?: string }).command ??= name
    throw error
  }
}

/** The index of the word that closes (or divides) the structure open at `from`. */
function find(items: Obj[], from: number, stops: string[]): number {
  let nested = 0
  for (let i = from; i < items.length; i++) {
    const o = items[i]!
    if (o.t !== 'cmd') continue
    if (nested === 0 && stops.includes(o.v)) return i
    if (['IF', 'IFERR', 'START', 'FOR', 'DO', 'WHILE'].includes(o.v)) nested++
    else if (nested > 0 && ['END', 'NEXT', 'STEP'].includes(o.v)) nested--
  }
  return fail('Syntax Error')
}

function truth(c: Calculator28): boolean {
  const o = c.pop()
  return o.t === 'real' ? o.v !== 0 : badType()
}

export function* run(c: Calculator28, items: Obj[], from: number, to: number): Run {
  let i = from
  while (i < to) {
    const o = items[i]!
    yield { step: o }
    if (o.t === 'name') {
      if (o.quoted) c.push(o)
      else yield* evaluateName(c, o.v)
      i++
      continue
    }
    if (o.t !== 'cmd') {
      c.push(o)
      i++
      continue
    }
    switch (o.v) {
      case 'IF': case 'IFERR': {
        const then = find(items, i + 1, ['THEN'])
        const split = find(items, then + 1, ['ELSE', 'END'])
        const divider = items[split]!
        const end = divider.t === 'cmd' && divider.v === 'ELSE' ? find(items, split + 1, ['END']) : split
        let yes: boolean
        if (o.v === 'IF') {
          yield* run(c, items, i + 1, then)
          yes = truth(c)
        } else {
          // IFERR runs the THEN part when the test part ends in an error.
          const locals = c.locals.length
          yes = false
          try {
            yield* run(c, items, i + 1, then)
          } catch (error) {
            if (!isError(error)) throw error
            c.noteError(error)
            c.locals.length = locals
            yes = true
          }
        }
        if (yes) yield* run(c, items, then + 1, split)
        else if (split !== end) yield* run(c, items, split + 1, end)
        i = end + 1
        break
      }
      case 'START': case 'FOR': {
        const [first, last] = c.take(2) as [Obj, Obj]
        if (first.t !== 'real' || last.t !== 'real') return badType()
        let body = i + 1
        let counter: string | null = null
        if (o.v === 'FOR') {
          const v = items[body]
          if (v?.t !== 'name') return fail('Syntax Error')
          counter = v.v
          body++
        }
        const end = find(items, body, ['NEXT', 'STEP'])
        const stepping = (items[end] as { v: string }).v === 'STEP'
        let value = first.v
        for (;;) {
          yield { step: null }
          if (counter) c.locals.push({ [counter]: real(value) })
          yield* run(c, items, body, end)
          if (counter) c.locals.pop()
          const by = stepping ? c.number() : 1
          value = Number((value + by).toPrecision(12))
          if (by >= 0 ? value > last.v : value < last.v) break
        }
        i = end + 1
        break
      }
      case 'DO': {
        const until = find(items, i + 1, ['UNTIL'])
        const end = find(items, until + 1, ['END'])
        do {
          yield { step: null }
          yield* run(c, items, i + 1, until)
          yield* run(c, items, until + 1, end)
        } while (!truth(c))
        i = end + 1
        break
      }
      case 'WHILE': {
        const repeat = find(items, i + 1, ['REPEAT'])
        const end = find(items, repeat + 1, ['END'])
        for (;;) {
          yield { step: null }
          yield* run(c, items, i + 1, repeat)
          if (!truth(c)) break
          yield* run(c, items, repeat + 1, end)
        }
        i = end + 1
        break
      }
      case '→': {
        // Local variables: names, then the program or expression that uses them.
        const locals: string[] = []
        let j = i + 1
        for (; j < to; j++) {
          const v = items[j]!
          if (v.t !== 'name' || v.quoted) break
          locals.push(v.v)
        }
        const body = items[j]
        if (!locals.length || (body?.t !== 'prog' && body?.t !== 'alg')) return fail('Syntax Error')
        const values = c.take(locals.length)
        c.locals.push(Object.fromEntries(locals.map((n, k) => [n, values[k]!])))
        if (body.t === 'prog') yield* run(c, body.v, 0, body.v.length)
        else yield* evaluate(c, body)
        c.locals.pop()
        i = j + 1
        break
      }
      default:
        if (STRUCTURE.includes(o.v)) return fail('Syntax Error')
        yield* obey(c, o.v)
        i++
    }
  }
}

flow('EVAL', function* (c) {
  yield* evaluate(c, c.pop())
})
flow('→NUM', function* (c) {
  const o = c.pop()
  c.numeric++
  try {
    yield* evaluate(c, o)
  } finally {
    c.numeric--
  }
})
flow('IFT', function* (c) {
  const [test, action] = c.take(2) as [Obj, Obj]
  if (test.t !== 'real') return badType()
  if (test.v !== 0) yield* evaluate(c, action)
})
flow('IFTE', function* (c) {
  const [test, yes, no] = c.take(3) as [Obj, Obj, Obj]
  if (test.t !== 'real') return badType()
  yield* evaluate(c, test.v !== 0 ? yes : no)
})
flow('STR→', function* (c) {
  const o = c.pop()
  if (o.t !== 'str') return badType()
  const items = c.parse(o.v)
  yield* run(c, items, 0, items.length)
})
flow('HALT', function* () {
  yield { step: null, halt: true }
})
flow('WAIT', function* (c) {
  const seconds = c.number()
  yield { step: null, wait: Math.max(0, Math.min(3600, seconds)) }
})
flow('CONT', function* (c) {
  const task = c.halted.pop()
  if (!task) return
  const outer = c.locals
  c.locals = task.locals
  yield* task.gen
  c.locals = outer
})
flow('ABORT', function* () {
  throw new Abort()
})
flow('KILL', function* (c) {
  c.halted = []
  throw new Abort()
})
flow('SST', function* (c) {
  c.singleStep()
})
