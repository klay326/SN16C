// Helpers shared by the engine tests: the Swift tests' `keys` / `press` helpers, ported.

import { Calculator41 } from './calculator'
import { idForAlpha, idForPlain, KEYS } from './layout'
import type { Model41 } from './types'

export function press(c: Calculator41, n: string): void {
  if (n === 'alpha' || n === 'user' || n === 'prgm') {
    c.pressKey(n)
    return
  }
  if (n.startsWith('@')) {
    const id = idForAlpha(n.slice(1))
    if (id !== null) {
      c.pressKey(id)
      return
    }
  }
  const plain = idForPlain(n)
  if (plain !== null) {
    c.pressKey(plain)
    return
  }
  const spec = KEYS.find((k) => k.shifted === n)
  if (spec) {
    c.pressKey(idForPlain('SHIFT')!)
    c.pressKey(spec.id)
    return
  }
  for (const ch of n) c.pressKey(idForPlain(ch === '.' ? '·' : ch)!)
}

export function keys(c: Calculator41, ...names: string[]): void {
  for (const n of names) press(c, n)
}

export const calc = (model: Model41 = 'cv41') => new Calculator41(model)
