// The 97's keyboard over the 67's instructions, from the HP-97 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator97, type Key97 } from './calculator'

const press = (c: Calculator97, keys: string) => {
  keys.split(' ').forEach((k) => c.press(k as Key97))
  for (let i = 0; i < 2000 && c.busy; i++) c.advance(40)
  return c
}

describe('97 keyboard', () => {
  it('does arithmetic, registers and indirection', () => {
    const c = press(new Calculator97(), 'd5 enter d2 add')
    expect(c.x).toBe(7)
    press(c, 'sto i d3 sto ind')
    expect(c.r[25]).toBe(7)
    expect(c.r[7]).toBe(3)
    press(c, 'd2 sto add ind rcl i')
    expect(c.r[7]).toBe(5)
    expect(c.x).toBe(7)
  })

  it('runs a labelled program with a test and a print', () => {
    const c = new Calculator97()
    c.setMode('prgm')
    press(c, 'lbl a sq f div mul print rtn')
    c.setMode('run')
    press(c, 'gto a d3 a')
    expect(c.x).toBeCloseTo(9 * Math.PI, 6)
    expect(c.paper.at(-1)).toContain('***')
  })

  it('calls a lower-case label and counts with DSZ', () => {
    const c = new Calculator97()
    c.setMode('prgm')
    press(c, 'lbl a d3 sto i d0 lbl d1 gsb f a f bst i gto d1 rtn lbl f a d2 add rtn')
    c.setMode('run')
    press(c, 'a')
    expect(c.x).toBe(6)
  })

  it('prints the stack and survives a reload', () => {
    const c = press(new Calculator97(), 'd4 f print')
    expect(c.paper.map((l) => l.trim().split(/\s+/)[1])).toEqual(['T', 'Z', 'Y', 'X'])
    const d = Calculator97.fromJSON(JSON.parse(JSON.stringify(c)))
    expect(d.paper).toEqual(c.paper)
    expect(d.x).toBe(4)
  })
})
