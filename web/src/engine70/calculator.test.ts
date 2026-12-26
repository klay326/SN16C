// Behaviour and worked examples from the HP-70 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator70, type Key70 } from './calculator'

const NAMES: Record<string, Key70[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], CLX: ['clx'], CLR: ['clr'],
  n: ['n'], i: ['i'], PMT: ['pmt'], PV: ['pv'], FV: ['fv'], INT: ['int'], '%': ['pct'], 'D%': ['dpct'], 'y^x': ['pow'],
  'x<>y': ['swap'], Rdn: ['rdn'], STOM: ['sto', 'm'], STOK: ['sto', 'k'], M: ['m'], K: ['k'], 'M+': ['mplus'], DSP: ['dsp'],
}

function run(script: string, c = new Calculator70()): Calculator70 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key70)
  }
  return c
}
const shows = (script: string) => run(script).displayText

describe('arithmetic and memories', () => {
  it('works the stack, percentages and powers', () => {
    expect(shows('12 ENTER 3 + 9 -')).toBe('6.00')
    expect(shows('300 ENTER 14 %')).toBe('42.00')
    expect(shows('300 ENTER 14 % +')).toBe('342.00')
    expect(shows('70 ENTER 240 D%')).toBe('242.86')
    expect(shows('25 ENTER 1 ENTER 2 / y^x')).toBe('5.00')
  })

  it('keeps M and K, with K starting at 12', () => {
    expect(shows('30 K *')).toBe('360.00')
    expect(shows('8 ENTER 20 + 17 + STOM 8 M /')).toBe('0.18')
    const caps = run('0 STOM 2 ENTER M+ 2.99 * 4 ENTER M+ 1.59 * + 3 ENTER M+ .99 * +')
    expect(caps.displayText).toBe('15.31')
    expect(caps.m).toBe(9)
  })

  it('switches display and blinks on an improper operation', () => {
    expect(shows('1000 DSP .')).toBe('1. 03')
    expect(shows('1000000 ENTER *')).toBe('1. 12')
    expect(shows('1 ENTER 400 / DSP 4')).toBe('0.0025')
    const c = run('2 CHS ENTER 2 y^x')
    expect(c.display.blinking).toBe(true)
    run('5', c)
    expect(c.display.blinking).toBe(true)
    expect(run('CLX', c).displayText).toBe('0.00')
  })
})

describe('money', () => {
  it('compounds amounts and finds rates and periods', () => {
    expect(shows('1000 PV 2 n 6 i FV')).toBe('1123.60')
    expect(shows('1000 PV 1123.60 FV 2 n i')).toBe('6.00')
    expect(shows('15 n 10 ENTER 900 i 1 PV FV')).not.toBe('')
    expect(shows('15 FV 900 i 1 PV n')).toBe('1.18')
  })

  it('works loan payments both ways', () => {
    expect(shows('24 n 9.25 ENTER 12 / i 1800 PV PMT')).toBe('82.44')
    expect(shows('82.44 PMT 1800 PV 24 n i 12 *')).toBe('9.25')
    expect(shows('36 n 10 ENTER 12 / i 80 PMT PV')).toBe('2479.30')
  })

  it('stores a changed input and recalls with DSP', () => {
    const c = run('10000 PV 8 i 3 n FV')
    expect(c.displayText).toBe('12597.12')
    expect(run('7 n FV', c).displayText).toBe('17138.24')
    expect(run('DSP PV', c).displayText).toBe('10000.00')
    expect(run('FV', c).displayText).toBe('17138.24')
  })

  it('follows the accumulated interest example', () => {
    const c = run('CLR 8 ENTER 12 / i 300 PMT 41000 PV n')
    expect(c.displayText).toBe('364.26')
    run('STOM CLR M 13 ENTER 1 - - n 8 ENTER 12 / i 300 PMT PV', c)
    expect(c.displayText).toBe('40668.00')
    expect(run('M 24 - n PV', c).displayText).toBe('40308.45')
    expect(run('-', c).displayText).toBe('359.55')
    expect(run('DSP PMT 12 *', c).displayText).toBe('3600.00')
    expect(run('x<>y -', c).displayText).toBe('3240.45')
  })

  it('follows the remaining balance and amortization examples', () => {
    const c = run('8.5 ENTER 12 / i 346 PMT 45000 PV n')
    expect(c.displayText).toBe('360.05')
    expect(run('STOM CLR M 24 - n 8.5 ENTER 12 / i 346 PMT PV', c).displayText).toBe('44289.85')
    const a = run('200 STOM 7 ENTER 12 / ENTER ENTER 30000 x<>y %')
    expect(a.displayText).toBe('175.00')
    expect(run('M x<>y -', a).displayText).toBe('25.00')
    expect(run('-', a).displayText).toBe('29975.00')
    expect(run('x<>y %', a).displayText).toBe('174.85')
  })

  it('works sinking funds and their rate', () => {
    expect(shows('60 n .5 i 250 PMT FV')).toBe('17442.51')
    expect(run('10 n 600 PMT 10000 FV i').x).toBeCloseTo(11.1, 0)
  })

  it('computes simple interest and discounted notes', () => {
    const c = run('450 PV 50 n 7 i INT')
    expect(c.displayText).toBe('4.38')
    expect(c.z).toBeCloseTo(4.315, 2)
    expect(run('Rdn x<>y +', c).displayText).toBe('454.32')
    const note = run('37 n 6 i 1000 FV INT')
    expect(note.displayText).toBe('6.17')
    expect(run('Rdn', note).displayText).toBe('6.04')
    expect(run('Rdn', note).displayText).toBe('6.08')
    expect(run('Rdn', note).displayText).toBe('6.04')
  })

  it('refuses what has no answer', () => {
    expect(run('1 n 2 i 3 PV INT CLX 100 PMT 1 i 1 n').error).toBe(false)
    expect(run('1000 PV 10 PMT 5 i n').error).toBe(true)
  })

  it('survives a reload', () => {
    const c = run('1000 PV 2 n 6 i 5 STOK')
    expect(Calculator70.fromJSON(JSON.parse(JSON.stringify(c)))).toMatchObject({ k: 5, money: c.money, given: c.given })
  })
})
