// Worked examples from the HP-22 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator22, type Key22 } from './calculator'

const g = (k: Key22): Key22[] => ['shift', k]
const NAMES: Record<string, Key22[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], CLX: ['clx'], RESET: g('enter'), CLEAR: g('clx'),
  n: ['n'], i: ['i'], PMT: ['pmt'], PV: ['pv'], FV: ['fv'], '12x': g('n'), '12/': g('i'), ACC: g('pmt'), INT: g('pv'), BAL: g('fv'),
  '%': ['pct'], '%S': g('chs'), 'D%': g('pct'), 'S+': ['splus'], 'S-': g('splus'), mean: g('sto'), sd: g('rcl'), LR: g('swap'), 'x<>y': ['swap'],
  yx: g('mul'), sqrt: g('div'), STO: ['sto'], RCL: ['rcl'],
}

function run(script: string, c = new Calculator22()): Calculator22 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key22)
  }
  return c
}
const shows = (script: string) => run(script).displayText

describe('money keys', () => {
  it('solves a loan and then a changed term', () => {
    const c = run('2 12x 9.5 12/ 9000 PV PMT')
    expect(c.displayText).toBe('413.23')
    expect(run('3 12x PMT', c).displayText).toBe('288.30')
  })

  it('finds present values and payments', () => {
    expect(shows('3 12x 10 12/ 80 PMT PV')).toBe('2479.30')
    const c = run('60 n 10 12/ 3000 FV PV')
    expect(run('RESET 60 n 10 12/ 8000 ENTER 1823.37 - PV PMT', c).displayText).toBe('131.24')
  })

  it('charges more for later payment than for earlier', () => {
    const end = run('36 n 1 i 80 PMT PV').x
    const due = new Calculator22()
    due.begin = true
    run('36 n 1 i 80 PMT PV', due)
    expect(due.x).toBeCloseTo(end * 1.01, 6)
    expect(run('RESET 36 n 80 PMT', due).entered.i).toBe(false)
    run(`${due.money.pv} PV i`, due)
    expect(due.x).toBeCloseTo(1, 6)
  })

  it('amortises the mortgage', () => {
    expect(shows('8.75 12/ 354 PMT 45000 PV 22 ENTER 33 ACC')).toBe('3871.46')
    expect(shows('8.75 12/ 354 PMT 45000 PV 33 BAL')).toBe('44038.57')
    expect(shows('8.75 12/ 354 PMT 45000 PV 22 ENTER 33 ACC RCL n')).toBe('360.07')
  })
})

describe('other keys', () => {
  it('works with percentages', () => {
    expect(shows('6200 ENTER 5 % +')).toBe('6510.00')
    expect(shows('340 S+ 64 %S')).toBe('18.82')
  })

  it('averages and fits a line', () => {
    expect(shows('62 S+ 84 S+ 47 S+ 58 S+ 68 S+ 60 S+ 62 S+ 59 S+ 71 S+ 73 S+ mean')).toBe('64.40')
    const c = run('10100 ENTER 70.8 S+ 9000 ENTER 60 S+ 12700 ENTER 85 S+ 11120 ENTER 75.2 S+ 11000 ENTER 69.5 S+ 12500 ENTER 84 S+ LR')
    expect(c.displayText).toBe('393.90')
    expect(run('x<>y', c).displayText).toBe('144.11')
  })

  it('keeps registers and formats through a reload', () => {
    const c = run('5 STO 1 2 STO + 1 CLX RCL 1')
    expect(c.displayText).toBe('7.00')
    expect(Calculator22.fromJSON(JSON.parse(JSON.stringify(c))).memory[1]).toBe(7)
    expect(shows('.05 ENTER .05 *')).toBe('2.5000000 -03')
  })
})
