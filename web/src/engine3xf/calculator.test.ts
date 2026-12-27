// Worked examples from the HP-37E and HP-38E Owner's Handbooks.
import { describe, expect, it } from 'vitest'
import { CalculatorF, type KeyF, type Model } from './calculator'

const NAMES: Record<string, KeyF[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], STO: ['sto'], RCL: ['rcl'],
  n: ['n'], i: ['i'], PV: ['pv'], PMT: ['pmt'], FV: ['fv'], f: ['f'], g: ['g'], '%': ['pct'], '%T': ['pctT'], 'S+': ['last'], 'R/S': ['last'], CLx: ['clx'],
}

function run(c: CalculatorF, script: string): CalculatorF {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as KeyF)
  }
  return c
}
const at = (model: Model, script: string) => run(new CalculatorF(model), script)

describe('37E', () => {
  it('finds a selling price from cost and markup on price', () => {
    expect(at('37E', '25 ENTER 75 f %T').displayText).toBe('100.00')
  })

  it('prices a snowmobile', () => {
    expect(at('37E', '3 f n 10 f i 80 CHS PMT PV').displayText).toBe('2479.30')
  })

  it('keeps a fraction of a period', () => {
    const c = new CalculatorF('37E')
    c.setSwitch(true)
    run(c, '6.25 f i 50 CHS PMT 1500 FV n')
    expect(c.displayText).toBe('27.81')
  })

  it('works percentages', () => {
    expect(at('37E', '285 ENTER 335 f %').displayText).toBe('17.54')
    expect(at('37E', '10.25 ENTER 5.50 + 3.25 + 21 + 5.50 %T').displayText).toBe('13.75')
  })

  it('has statistics on its Σ+ key', () => {
    expect(at('37E', '2 S+ 4 S+ 9 S+ f -').displayText).toBe('5.00')
  })
})

describe('38E', () => {
  it('works the money keys and survives a reload', () => {
    const c = at('38E', '30 g n 9 g i 100000 PV PMT')
    expect(c.displayText).toBe('-804.62')
    const d = CalculatorF.fromJSON('38E', JSON.parse(JSON.stringify(c)))
    run(d, '30 g n 10.5 g i 200 CHS PMT 22000 PV n')
    expect(d.core.n).toBeGreaterThan(0)
    expect(Number.isInteger(d.core.n)).toBe(false)
  })

  it('finds net present value and rate of return', () => {
    const c = at('38E', '80000 CHS g PV 500 CHS g PMT 4500 g PMT 5500 g PMT 4500 g PMT 130000 g PMT')
    expect(run(c, 'f FV').core.x).toBeGreaterThan(10)
  })

  it('records and runs a program', () => {
    const c = at('38E', 'g - 2 * g -')
    expect(c.core.program).toHaveLength(2)
    const d = at('38E', 'g - ENTER *')
    expect(d.displayText).toBe('02  61')
    run(c, 'g CLx 5 R/S')
    for (let i = 0; i < 20; i++) c.step()
    expect(c.core.x).toBe(10)
  })
})
