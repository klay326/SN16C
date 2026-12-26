// Worked examples from the HP-45 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator45, type Key45 } from './calculator'

const NAMES: Record<string, Key45[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], EEX: ['eex'],
  CLX: ['clx'], CLEAR: ['gold', 'clx'], 'y^x': ['gold', 'recip'], '1/x': ['recip'], LASTX: ['gold', 'd0'],
  'x<>y': ['swap'], R: ['roll'], STO: ['sto'], RCL: ['rcl'], '%': ['pct'], 'd%': ['gold', 'pct'],
  'n!': ['gold', 'swap'], MEAN: ['gold', 'roll'], 'S+': ['sigma'], 'S-': ['gold', 'sigma'], sqrt: ['gold', 'sq'],
  sq: ['sq'], ln: ['ln'], log: ['gold', 'ln'], 'e^x': ['exp'], '10^x': ['gold', 'exp'], PI: ['gold', 'dot'],
  sin: ['sin'], cos: ['cos'], tan: ['tan'], asin: ['gold', 'sin'], FIX: ['fix'], SCI: ['gold', 'fix'],
  DEG: ['gold', 'enter'], RAD: ['gold', 'chs'], GRD: ['gold', 'eex'], '>P': ['topolar'], '>R': ['gold', 'topolar'],
  '>DMS': ['gold', 'sto'], 'DMS>': ['gold', 'rcl'], CM: ['gold', 'd7'], KG: ['gold', 'd8'], LTR: ['gold', 'd9'],
}

function run(script: string, c = new Calculator45()): Calculator45 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key45)
  }
  return c
}

const shows = (script: string) => run(script).displayText

describe('arithmetic, stack and LAST X', () => {
  it('starts at 0.00 and works in FIX 2', () => {
    expect(new Calculator45().displayText).toBe('0.00')
    expect(shows('12 ENTER 3 +')).toBe('15.00')
    expect(shows('12 ENTER 1.58 * 8 ENTER 2.67 * + 16 ENTER .54 * +')).toBe('48.96')
    expect(shows('9 ENTER 2 x<>y y^x')).toBe('512.00')
    expect(shows('25 1/x')).toBe('0.04')
  })

  it('recovers from a wrong operation with LAST X', () => {
    expect(shows('12 ENTER 3.157 /')).toBe('3.80')
    expect(shows('12 ENTER 3.157 / LASTX')).toBe('3.16')
    expect(shows('12 ENTER 3.157 / LASTX * 2.157 /')).toBe('5.56')
  })

  it('percentages keep the base', () => {
    expect(shows('300 ENTER 14 %')).toBe('42.00')
    expect(shows('300 ENTER 14 % +')).toBe('342.00')
    expect(shows('300 ENTER 14 % -')).toBe('258.00')
    expect(shows('70 ENTER 240 d%')).toBe('242.86')
  })
})

describe('registers', () => {
  it('stores, recalls and does register arithmetic', () => {
    const c = run('8 ENTER 20 + 17 + 43 + STO 3')
    expect(c.displayText).toBe('88.00')
    expect(run('8 RCL 3 /', c).displayText).toBe('0.09')
    run('CLEAR 6 STO 1 2 STO + 1', c)
    expect(run('RCL 1', c).displayText).toBe('8.00')
    expect(run('2 RCL + 1', c).displayText).toBe('10.00')
  })

  it('CLEAR keeps R1 to R4', () => {
    const c = run('5 STO 1 STO 5 CLEAR')
    expect([c.r[1], c.r[5]]).toEqual([5, 0])
  })
})

describe('statistics', () => {
  const ages = 'CLEAR 62 S+ 84 S+ 47 S+ 58 S+ 68 S+ 60 S+ 62 S+ 59 S+ 71 S+ 73 S+'

  it('counts, averages and gives the standard deviation', () => {
    const c = run(ages)
    expect(c.displayText).toBe('10.00')
    expect(run('MEAN', c).displayText).toBe('64.40')
    expect(run('x<>y', c).displayText).toBe('10.10')
    expect(run('RCL 7', c).displayText).toBe('644.00')
    expect(run('RCL 6', c).displayText).toBe('42392.00')
    run('87 S+ 49 S+', c)
    expect(c.displayText).toBe('12.00')
    expect(run('MEAN', c).displayText).toBe('65.00')
    expect(run('x<>y', c).displayText).toBe('12.29')
  })

  it('removes a wrong entry and recalls both sums', () => {
    const c = run('CLEAR 1 ENTER 62 S+ 0 ENTER 44 S+ 44 S- 1 ENTER 84 S+')
    expect(run('RCL S+', c).displayText).toBe('146.00')
    expect(run('x<>y', c).displayText).toBe('2.00')
  })
})

describe('angles and coordinates', () => {
  it('converts to polar and shows more places', () => {
    const c = run('4 ENTER 3 >P')
    expect(c.displayText).toBe('5.00')
    expect(run('x<>y', c).displayText).toBe('53.13')
    expect(run('FIX 8', c).displayText).toBe('53.13010235')
    expect(run('x<>y', c).displayText).toBe('5.00000000')
  })

  it('converts polar to rectangular', () => {
    const c = run('120 ENTER 8 >R')
    expect(c.displayText).toBe('-4.00')
    expect(run('x<>y', c).displayText).toBe('6.93')
  })

  it('adds angles given in degrees, minutes and seconds', () => {
    const c = run('10.0856 DMS>')
    expect(c.displayText).toBe('10.15')
    run('2.1742 DMS>', c)
    expect(c.displayText).toBe('2.30')
    expect(run('+', c).displayText).toBe('12.44')
    expect(run('>DMS', c).displayText).toBe('12.2638')
  })

  it('gives the same arc sine in degrees and radians', () => {
    expect(shows('.55 asin')).toBe('33.37')
    expect(shows('.55 asin >DMS')).toBe('33.2201')
    expect(shows('RAD .55 asin')).toBe('0.58')
    expect(shows('RAD .55 asin >DMS')).toBe('33.2201')
  })
})

describe('display and errors', () => {
  it('uses SCI, and full notation when FIX cannot hold the number', () => {
    expect(shows('FIX 8 100 ENTER')).toBe('1.000000000 02')
    expect(shows('FIX 3 .000396 ENTER')).toBe('0.000')
    expect(shows('FIX 3 .000396 ENTER SCI 3')).toBe('3.960 -04')
    expect(shows('FIX 3 .000396 ENTER SCI 3 FIX 6')).toBe('0.000396')
  })

  it('takes factorials of 0 to 69 only', () => {
    expect(shows('5 n!')).toBe('120.00')
    expect(run('2.5 n!').error).toBe(true)
  })

  it('blinks on an improper operation and lets the next key carry on', () => {
    const c = run('5 ENTER 0 /')
    expect(c.display.blinking).toBe(true)
    run('CLX', c)
    expect([c.display.blinking, c.x]).toEqual([false, 0])
    run('CHS y^x', c)
    expect(c.display.blinking).toBe(false)
  })

  it('has the conversion constants', () => {
    expect(shows('3 CM *')).toBe('7.62')
    expect(shows('16 LTR /')).toBe('4.23')
  })
})
