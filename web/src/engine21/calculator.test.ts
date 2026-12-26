// Behaviour and worked examples from the HP-21 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator21, type Key21 } from './calculator'

const s = (k: Key21): Key21[] => ['shift', k]
const NAMES: Record<string, Key21[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], EEX: ['eex'], CLX: ['clx'], CLR: s('clx'),
  '1/x': ['recip'], 'y^x': s('recip'), SIN: ['sin'], COS: ['cos'], TAN: ['tan'], ASIN: s('sin'), ACOS: s('cos'), 'x<>y': ['swap'],
  '>R': s('swap'), Rdn: ['rdn'], '>P': s('rdn'), ex: ['exp'], LN: s('exp'), STO: ['sto'], LOG: s('sto'), RCL: ['rcl'], '10x': s('rcl'),
  SQRT: s('chs'), PI: s('eex'), 'M+': s('add'), 'M-': s('sub'), 'M*': s('mul'), 'M/': s('div'), DSP: ['dsp'],
}

function run(script: string, c = new Calculator21()): Calculator21 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key21)
  }
  return c
}
const shows = (script: string) => run(script).displayText

describe('display', () => {
  it('switches between fixed and scientific', () => {
    expect(shows('123.4567')).toBe('123.4567')
    expect(shows('123.4567 DSP .6')).toBe('123.456700')
    expect(shows('123.4567 DSP 2')).toBe('1.23 02')
    expect(shows('123.4567 DSP 9')).toBe('1.2345670 02')
    expect(shows('1.000000094 DSP 7')).toBe('1.0000001 00')
    expect(shows('1.000000094 DSP 8')).toBe('1.0000000 00')
  })

  it('turns to scientific when fixed cannot show the number', () => {
    expect(shows('.05 ENTER 3 y^x')).toBe('1.2500000 -04')
    expect(shows('1582000 ENTER 1842 *')).toBe('2914044000.')
    expect(shows('15.6 EEX 12 ENTER 25 *')).toBe('3.9000000 14')
    expect(shows('EEX 6 ENTER 52 /')).toBe('19230.77')
    expect(shows('6.625 EEX CHS 27 ENTER 50 *')).toBe('3.3125000 -25')
    expect(shows('EEX 49 ENTER EEX 50 * 100 *')).toBe('9.9999999 99')
  })
})

describe('functions', () => {
  it('computes powers, roots and conversions', () => {
    expect(shows('3 ENTER 6 y^x')).toBe('729.00')
    expect(shows('16 SQRT SQRT')).toBe('2.00')
    expect(shows('25 1/x')).toBe('0.04')
    expect(shows('105 LOG CHS 8.25 +')).toBe('6.23')
    const rad = run('')
    rad.angle = 'rad'
    expect(run('3 ENTER 4 >P', rad).displayText).toBe('5.00')
    expect(run('x<>y', rad).displayText).toBe('0.64')
    expect(shows('120 ENTER 8 >R x<>y')).toBe('6.93')
  })

  it('adds vectors the way the pilot does', () => {
    const c = run('225 ENTER 125 >R STO Rdn 180 ENTER 25 >R M+ Rdn + RCL >P')
    expect(c.displayText).toBe('143.77')
    expect(run('x<>y 360 +', c).displayText).toBe('217.94')
  })

  it('keeps a running total in storage', () => {
    const c = run('45 ENTER 47 + 49 + 43 + 55 * STO .02 * M- 46 ENTER 48 + 57.5 * M+ .03 * M- RCL')
    expect(c.displayText).toBe('15160.45')
  })

  it('shows Error until CLx or a new number', () => {
    expect(shows('1 ENTER 0 /')).toBe('Error')
    expect(shows('1 ENTER 0 / CLX')).toBe('0.00')
    expect(shows('1 ENTER 0 / 7')).toBe('7.')
  })

  it('cancels the shift and survives a reload', () => {
    const c = run('9')
    c.press('shift')
    c.press('shift')
    expect(run('STO', c).memory).toBe(9)
    expect(Calculator21.fromJSON(JSON.parse(JSON.stringify(c))).memory).toBe(9)
  })
})
