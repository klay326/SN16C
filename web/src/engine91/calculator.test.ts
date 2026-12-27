// Behaviour and examples from the HP-91 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator91, type Key91 } from './calculator'

const press = (keys: string, c = new Calculator91()) => {
  keys.split(' ').forEach((k) => c.press(k as Key91))
  return c
}

describe('HP-91', () => {
  it('does arithmetic and the shifted functions', () => {
    expect(press('d1 d2 enter d3 add').displayText.trim()).toBe('15.00')
    expect(press('d5 f pctsum').x).toBe(120)
  })

  it('accumulates into R.0 to R.5', () => {
    const c = press('d7 enter d5 splus d5 enter d3 splus d9 enter d8 splus')
    expect(c.memory.slice(10, 16)).toEqual([3, 16, 98, 21, 155, 122])
    press('d8 pctsum', c)
    expect(c.x).toBe(50)
  })

  it('adds hours, minutes and seconds', () => {
    const c = press('d1 dot d4 d5 enter d2 dot d3 d0 f sqrt')
    expect(c.x).toBeCloseTo(4.15, 6)
    expect(c.lastX).toBe(2.3)
  })

  it('prints what was done, and survives a reload', () => {
    const c = new Calculator91()
    c.printMode = 'all'
    press('d3 enter d4 mul', c)
    expect(c.paper.map((l) => l.trim())).toEqual(['3.00  ENT↑', '4.00  ×', '12.00  ***'])
    const d = Calculator91.fromJSON(JSON.parse(JSON.stringify(c)))
    expect([d.x, d.printMode, d.paper.length]).toEqual([12, 'all', 3])
  })
})
