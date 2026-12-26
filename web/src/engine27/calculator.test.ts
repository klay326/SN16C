// Worked examples from the HP-27 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator27, type Key27 } from './calculator'

const f = (k: Key27): Key27[] => ['f', k]
const g = (k: Key27): Key27[] => ['g', k]
const NAMES: Record<string, Key27[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], STO: ['sto'], RCL: ['rcl'],
  n: f('swap'), i: f('rdn'), PMT: f('sto'), PV: f('rcl'), FV: f('yx'), RESET: g('enter'), NPV: g('rcl'), IRR: g('yx'),
  'S+': ['splus'], CLS: f('chs'), LR: g('yhat'), yhat: ['yhat'], mean: ['xbar'], sd: g('xbar'), r: g('swap'), ND: g('sto'),
  'x<>y': ['swap'], '%': ['pct'], FIX: f('yhat'), fact: f('d3'), recip: g('d3'),
}

function run(script: string, c = new Calculator27()): Calculator27 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key27)
  }
  return c
}
const shows = (script: string) => run(script).displayText

describe('money', () => {
  it('solves loans', () => {
    const c = run('24 n 9.5 ENTER 12 / i 9000 PV PMT')
    expect(c.displayText).toBe('413.23')
    expect(run('36 n PMT', c).displayText).toBe('288.30')
    expect(shows('9.25 ENTER 12 / i 200 PMT 22000 PV n')).toBe('245.26')
    expect(shows('300 n 230 PMT 32500 PV i 12 *')).toBe('7.01')
    expect(shows('36 n 9 ENTER 12 / i 60 PMT PV')).toBe('1886.81')
    expect(shows('3 n 12 i 42500 PV FV')).toBe('59709.44')
  })

  it('discounts cash flows', () => {
    expect(shows('65000 PV 9 i 100 CHS NPV 4900 NPV 5300 NPV 4800 NPV 74500 NPV')).toBe('-5054.61')
    expect(shows('8000 PV 7 n 0 STO 0 STO 1 500 STO 2 1300 STO 3 1000 STO 4 STO 5 4500 STO 6 IRR')).toBe('0.62')
  })
})

describe('statistics', () => {
  const lots = '10100 ENTER 70.8 S+ 9000 ENTER 60 S+ 12700 ENTER 85 S+ 11120 ENTER 75.2 S+ 11000 ENTER 69.5 S+ 12500 ENTER 84 S+'

  it('fits a line and projects from it', () => {
    const c = run(`${lots} LR`)
    expect(c.displayText).toBe('393.90')
    expect(run('x<>y', c).displayText).toBe('144.11')
    expect(run('100 yhat', c).displayText).toBe('14804.83')
    expect(run('r', c).x).toBeGreaterThan(0.9)
  })

  it('reads the normal curve', () => {
    const c = run('185 ENTER 151 - 15 / ND')
    expect(c.x).toBeCloseTo(0.0117, 4)
    expect(c.y).toBeCloseTo(0.0306, 4)
  })

  it('has factorial, reciprocal and saved registers', () => {
    expect(shows('5 fact')).toBe('120.00')
    expect(shows('25 recip')).toBe('0.04')
    const c = run('9 STO 9')
    expect(Calculator27.fromJSON(JSON.parse(JSON.stringify(c))).memory[9]).toBe(9)
  })
})
