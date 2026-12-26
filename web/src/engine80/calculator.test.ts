// Worked examples from the HP-80 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator80, type Key80 } from './calculator'

const g = (k: Key80): Key80[] => ['gold', k]
const NAMES: Record<string, Key80[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], SAVE: ['save'], CHS: ['chs'], CLX: ['clx'], CLEAR: g('clx'),
  n: ['n'], i: ['i'], PMT: ['pmt'], PV: ['pv'], FV: ['fv'], YTM: g('i'), INTR: g('pmt'), BOND: g('pv'), '%': ['pct'], 'D%': g('pct'),
  'y^x': ['pow'], sqrt: g('pow'), 'x<>y': ['swap'], Rdn: ['rdn'], STO: ['sto'], RCL: ['rcl'], 'S+': ['sigma'], 'S-': g('sigma'),
  mean: ['mean'], resume: g('mean'), TL: ['tl'], FIT: g('tl'), SOD: ['sod'], SCHED: g('sod'), DAY: ['day'], DATE: g('day'), D6: g('d6'),
}

function run(script: string, c = new Calculator80()): Calculator80 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key80)
  }
  return c
}
const shows = (script: string) => run(script).displayText

describe('basics', () => {
  it('works the stack, percentages, roots and the constant', () => {
    expect(shows('12 SAVE 3 * ')).toBe('36.00')
    expect(shows('300 SAVE 14 % +')).toBe('342.00')
    expect(shows('60 SAVE 240 D%')).toBe('300.00')
    expect(shows('49 sqrt')).toBe('7.00')
    expect(shows('8 SAVE 20 + 17 + 43 + STO 3 SAVE 5 * 20 RCL /')).toBe('0.23')
  })

  it('counts days and finds dates', () => {
    expect(shows('12.101974 SAVE 3.141976 DAY')).toBe('460.00')
    expect(shows('D6 5.061973 SAVE 120 DATE')).toBe('9.031973')
    expect(run('2.291973 SAVE 3.011973 DAY').error).toBe(true)
  })
})

describe('money', () => {
  it('works out whichever value is missing, then forgets the others', () => {
    expect(shows('7 n 6 i 500 PV FV')).toBe('751.82')
    expect(shows('2 SAVE 4 * n 4 SAVE 4 / i 15000 FV PV')).toBe('13852.25')
    expect(shows('10 n 6000 PV 10000 FV i')).toBe('5.24')
    expect(shows('5.4 SAVE 12 / i 887 PV 1000000 FV n 12 /')).toBe('130.43')
    expect(shows('7 n 15000 PMT 50000 PV i 1 n')).toBe('1.00')
    expect(shows('20 n 4.75 i 1000 PMT PV')).toBe('12730.67')
  })

  it('converts an add-on rate', () => {
    const c = run('18 n 5 i i')
    expect(c.displayText).toBe('9.27')
    expect(run('x<>y D6', c).displayText).toBe('0.059722')
    expect(shows('18 n 5 i i x<>y 1500 *')).toBe('89.58')
  })

  it('computes accrued interest and discounted notes', () => {
    const c = run('50 n 7 i 450 PV INTR')
    expect(c.displayText).toBe('4.38')
    expect(run('x<>y', c).displayText).toBe('4.32')
    const note = run('37 n 6 i 1000 FV INTR')
    expect([note.x, note.y, note.z, note.t].map((v) => v.toFixed(2))).toEqual(['6.17', '6.04', '6.08', '6.04'])
  })

  it('discounts cash flows', () => {
    const c = run('CLEAR 10 i 100000 CHS PV 34000 PV S+')
    expect(c.displayText).toBe('-69090.91')
    expect(run('27500 PV S+', c).displayText).toBe('-46363.64')
    expect(run('59700 PV S+', c).displayText).toBe('-1510.14')
    expect(run('7800 PV S+', c).displayText).toBe('3817.36')
  })

  it('adds up mortgage interest between two payments', () => {
    const c = run('0 STO 12 n 360 n 8 SAVE 12 / i 300 PMT S+')
    expect(c.displayText).toBe('3258.46')
    expect(run('x<>y', c).displayText).toBe('40543.51')
  })

  it('schedules by the sum of the digits', () => {
    const c = run('1 n 6 n 2100 PV SCHED')
    expect(c.displayText).toBe('600.00')
    expect(run('x<>y', c).displayText).toBe('1500.00')
    expect(run('x<>y SOD', c).displayText).toBe('500.00')
    const rebate = run('25 n 30 n 180 PV SCHED')
    expect(rebate.displayText).toBe('2.32')
    expect(run('x<>y', rebate).displayText).toBe('5.81')
    expect(run('39.33 SAVE 5 * x<>y -', rebate).displayText).toBe('190.84')
  })

  it('prices bonds and finds their yields', () => {
    expect(shows('1.231973 SAVE 3.061978 DAY 3.22 i 4.5 PMT BOND')).toBe('105.99')
    expect(shows('1.231973 SAVE 3.061978 DAY 4.5 PMT 106 PV YTM')).toBe('3.22')
    const book = run('15 SAVE 30 / 10 + 12 / 9 + 365 * n 3 i 4 PMT BOND D6')
    expect(book.displayText).toBe('108.489240')
    expect(shows('10 SAVE 12 / 9 + 365 * n 4 PMT 106.75 PV YTM')).toBe('3.19')
  })
})

describe('statistics', () => {
  it('finds the mean, deviation, squares and count, and carries on', () => {
    const c = run('CLEAR 62 S+ 84 S+ 47 S+ 58 S+ 68 S+ 60 S+ 62 S+ 59 S+ 71 S+ 73 S+')
    expect(c.displayText).toBe('644.00')
    expect(run('mean', c).displayText).toBe('64.40')
    expect(run('Rdn', c).displayText).toBe('10.10')
    expect(run('Rdn', c).displayText).toBe('42392.00')
    expect(run('Rdn', c).displayText).toBe('10.00')
    expect(run('resume 87 S+ 49 S+', c).displayText).toBe('780.00')
  })

  it('takes back a wrong entry', () => {
    expect(shows('CLEAR 62 S+ 44 S+ 44 S- 84 S+ mean')).toBe('73.00')
  })

  it('fits a trend line', () => {
    const c = run('CLEAR 476 TL 589 TL 570 TL 625 TL 619 TL 570 TL')
    expect(c.displayText).toBe('6.00')
    expect(run('FIT', c).displayText).toBe('513.33')
    expect(run('7 n TL', c).displayText).toBe('636.33')
    expect(run('TL', c).displayText).toBe('653.90')
    expect(run('Rdn Rdn', c).displayText).toBe('17.57')
  })
})

describe('entry', () => {
  it('lets CLx take back the value just loaded', () => {
    expect(shows('7 n 6 i 9 PV CLX 500 PV FV')).toBe('751.82')
  })

  it('blinks until cleared, and survives a reload', () => {
    const c = run('1 SAVE 0 /')
    expect(c.display.blinking).toBe(true)
    expect(run('CLX 5 STO', c).display.blinking).toBe(false)
    expect(Calculator80.fromJSON(JSON.parse(JSON.stringify(c))).constant).toBe(5)
  })
})
