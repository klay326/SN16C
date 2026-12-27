// Examples from the HP-92 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator92, type Key92 } from './calculator'

/** Words are keys; numbers are typed digit by digit. */
function press(script: string, c = new Calculator92()): Calculator92 {
  for (const word of script.split(' ')) {
    if (/^[\d.]+$/.test(word)) for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key92)
    else c.press(word as Key92)
  }
  return c
}
const at2 = (v: number) => Number(v.toFixed(2))

describe('HP-92', () => {
  it('amortizes the mortgage', () => {
    const c = press('clfin 50000 pv 394 pmt 8.75 f i 1 f amort 3 g amort amort')
    expect([c.x, c.y, c.z]).toEqual([49911.1, 1093.1, 88.9])
    expect(c.paper.some((l) => l.includes('364.58  INT'))).toBe(true)
  })

  it('finds the balance after 55 payments', () => {
    const c = press('9.25 f i 35000 pv 287.94 pmt 1 f amort 55 g amort amort')
    expect(at2(c.x)).toBe(33762.75)
  })

  it('solves a payment with no signs keyed', () => {
    expect(at2(press('360 n 0.75 i 30000 pv pmt').x)).toBe(241.39)
  })

  it('prices a bond and finds its yield on a 30/360 basis', () => {
    const c = press('6.75 g yield 8.25 yield 8.101977 f price 5.011992 g price price')
    expect([at2(c.x), at2(c.y)]).toEqual([87.33, 1.86])
    press('3 enter 8 div 88 add price yield', c)
    expect(at2(c.x)).toBe(8.12)
  })

  it('takes the duplex net present value', () => {
    const c = press('9 i 5 n 65000 chs pv 100 chs sto d0 4900 sto d1 5300 sto d2 4800 sto d3 74500 sto d4 f pv')
    expect(at2(c.x)).toBe(-5054.61)
  })

  it('depreciates the popcorn machine', () => {
    const c = press('2500 f soyd 400 f db 6 f sl 1 g sl 2 g soyd sl')
    expect([c.y, c.x]).toEqual([700, 1400])
  })

  it('adds days and survives a reload', () => {
    const c = press('1.011977 enter 31 f d0')
    expect(c.displayText.trim()).toBe('2.011977')
    const d = Calculator92.fromJSON(JSON.parse(JSON.stringify(press('5 sto splus d3', c))))
    expect(d.memory[23]).toBe(5)
  })
})
