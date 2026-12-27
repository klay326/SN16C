// The printer keys from the HP-19C/29C Owner's Handbook; the rest is the 29C's.
import { describe, expect, it } from 'vitest'
import { Calculator19, type Key19 } from './calculator'

const press = (c: Calculator19, keys: string) => {
  keys.split(' ').forEach((k) => c.press(k as Key19))
  return c
}

describe('printer', () => {
  it('prints X, the stack and the registers', () => {
    const c = press(new Calculator19(), 'd5 enter d2 add prx')
    expect(c.paper.at(-1)).toContain('7.00  ***')
    press(c, 'f prx')
    expect(c.paper.at(-1)).toContain('7.00  X')
    press(c, 'f rcl')
    expect(c.paper.at(-1)).toContain('R29')
  })

  it('notes keyboard functions in NORM', () => {
    const c = new Calculator19()
    c.printMode = 'norm'
    press(c, 'd3 enter d4 mul')
    expect(c.paper.map((l) => l.trim())).toEqual(['3.00  ENT↑', '12.00  ×'])
  })

  it('lists a program in its own key codes and survives a reload', () => {
    const c = new Calculator19()
    c.programMode = true
    press(c, 'g gto d1 g d2 rs')
    c.programMode = false
    press(c, 'g gsb g enter')
    expect(c.paper.slice(0, 2)).toEqual(['01  25 14 01', '02  25 02'])
    const d = Calculator19.fromJSON(JSON.parse(JSON.stringify(c)))
    expect(d.paper).toEqual(c.paper)
    press(d, 'd4 gsb d1')
    for (let i = 0; i < 10; i++) d.step()
    expect(d.x).toBe(16)
  })
})
