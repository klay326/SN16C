// Worked examples from the HP-65 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator65, type Key65 } from './calculator'

const f = (k: Key65): Key65[] => ['f', k]
const inv = (k: Key65): Key65[] => ['finv', k]
const g = (k: Key65): Key65[] => ['g', k]
const NAMES: Record<string, Key65[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], EEX: ['eex'], CLX: ['clx'],
  A: ['a'], B: ['b'], C: ['c'], D: ['d'], E: ['e'], DSP: ['dsp'], GTO: ['gto'], LBL: ['lbl'], RTN: ['rtn'], SST: ['sst'],
  STO: ['sto'], RCL: ['rcl'], 'R/S': ['rs'], g: ['g'],
  STK: f('chs'), PRGM: f('clx'), LN: f('d7'), sqrt: f('d9'), sq: inv('d9'), sin: f('d4'), asin: inv('d4'),
  cos: f('d5'), acos: inv('d5'), tan: f('d6'), '>P': f('d1'), '>R': inv('d1'), 'DMS+': f('d2'), 'DMS-': inv('d2'),
  '>DMS': f('d3'), '>DEC': inv('d3'), '>OCT': f('d0'), 'OCT>': inv('d0'), INT: f('dot'), FRAC: inv('dot'),
  SF1: f('sub'), CF1: inv('sub'), TF1: f('add'),
  'x<>y': g('d7'), Rdn: g('d8'), Rup: g('d9'), '1/x': g('d4'), 'y^x': g('d5'), ABS: g('d6'), PI: g('d2'), 'n!': g('d3'),
  LSTX: g('d0'), DSZ: g('dot'), 'x<=y': g('gto'), DEL: g('clx'), DEG: g('enter'), RAD: g('chs'), GRD: g('eex'),
}

function run(script: string, c = new Calculator65()): Calculator65 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key65)
    for (let i = 0; c.running && i < 2000; i++) c.step()
  }
  return c
}
const shows = (script: string) => run(script).displayText

/** A calculator with `script` keyed into cleared program memory, back in RUN at the top. */
function programmed(script: string): Calculator65 {
  const c = new Calculator65()
  c.setMode('prgm')
  run(`PRGM ${script}`, c)
  c.setMode('run')
  return run('RTN', c)
}

describe('keyboard', () => {
  it('does arithmetic with a repeating constant', () => {
    expect(shows('4 ENTER 5 * 2 ENTER 3 + / 6 -')).toBe('-2.00')
    expect(shows('12 ENTER 5 * 11 ENTER 4 * + 10 ENTER 3 * +')).toBe('134.00')
    expect(shows('1.10 ENTER ENTER ENTER 1000 * * * * * *')).toBe('1771.56')
    expect(shows('1000 ENTER 1.10 ENTER 6 y^x *')).toBe('1771.56')
    expect(shows('6 n!')).toBe('720.00')
  })

  it('sets fixed and scientific display', () => {
    expect(shows('123.4567 ENTER DSP .4')).toBe('123.4567')
    expect(shows('123.4567 ENTER DSP .0')).toBe('123.')
    expect(shows('123.4567 ENTER DSP 2')).toBe('1.23 02')
    expect(shows('123.4567 ENTER DSP 4')).toBe('1.2346 02')
  })

  it('works with angles', () => {
    expect(shows('90 sin')).toBe('1.00')
    expect(shows('.5 asin')).toBe('30.00')
    expect(shows('60 cos')).toBe('0.50')
    const p = run('3 ENTER 4 >P')
    expect([p.displayText, run('x<>y', p).displayText]).toEqual(['5.00', '36.87'])
    const r = run('120 ENTER 8 >R')
    expect([r.displayText, run('x<>y', r).displayText]).toEqual(['-4.00', '6.93'])
  })

  it('converts degrees, minutes and seconds', () => {
    expect(shows('DSP .4 RAD PI ENTER 7 / >DMS')).toBe('25.4251')
    expect(shows('DSP .4 45.1050 ENTER 44.4910 DMS+')).toBe('90.0000')
    expect(shows('DSP .4 9.3947 ENTER 9.2507 DMS-')).toBe('0.1440')
  })

  it('converts octal and truncates', () => {
    expect(shows('512 >OCT')).toBe('1000.00')
    expect(shows('2000 OCT>')).toBe('1024.00')
    expect(shows('998 OCT>')).toBe('656.00')
    expect(shows('DSP .4 12.1980 INT')).toBe('12.0000')
    expect(shows('DSP .4 12.1980 FRAC')).toBe('0.1980')
    expect(shows('3 CHS ABS')).toBe('3.00')
  })

  it('does register arithmetic on R1-R9', () => {
    const c = run('6 STO 1 2 STO + 1 5 STO - 1 2 STO * 1')
    expect(run('RCL 1', c).displayText).toBe('6.00')
  })

  it('blinks zero on an error and the next key only clears it', () => {
    const c = run('5 ENTER 0 /')
    expect([c.displayText, c.display.blinking]).toEqual(['0.00', true])
    run('7', c)
    expect([c.display.blinking, c.x]).toEqual([false, 0])
  })
})

describe('programs', () => {
  it('starts with the five window functions', () => {
    expect(shows('4 A')).toBe('0.25')
    expect(shows('9 B')).toBe('3.00')
    expect(shows('2 ENTER 3 C')).toBe('8.00')
    expect(shows('1 ENTER 2 D')).toBe('1.00')
    expect(shows('1 ENTER 2 E')).toBe('1.00')
  })

  it('edits the reciprocal key into a factorial', () => {
    const c = run('GTO A')
    c.setMode('prgm')
    expect(run('SST', c).displayText).toBe('11')
    expect(run('SST', c).displayText).toBe('35')
    expect(run('SST', c).displayText).toBe('04')
    expect(run('DEL', c).displayText).toBe('35')
    expect(run('3', c).displayText).toBe('03')
    c.setMode('run')
    expect(run('5 A', c).displayText).toBe('120.00')
  })

  it('merges the codes the handbook lists', () => {
    const c = new Calculator65()
    c.setMode('prgm')
    expect(run('PRGM', c).displayText).toBe('00 00')
    expect(run('LSTX', c).displayText).toBe('35 00')
    expect(run('STO 5', c).displayText).toBe('33 05')
    expect(run('STO 9', c).displayText).toBe('09')
    expect(c.pointer).toBe(4)
  })

  it('stops for data and repeats', () => {
    const c = programmed('STK LBL 9 R/S * .85 * + GTO 9')
    run('R/S', c)
    expect(run('5 ENTER 2 R/S', c).displayText).toBe('8.50')
    expect(run('7 ENTER 4 R/S', c).displayText).toBe('32.30')
    expect(run('8 ENTER 5 R/S', c).displayText).toBe('66.30')
    expect(run('22 ENTER 6 R/S', c).displayText).toBe('178.50')
  })

  it('branches on x <= y', () => {
    const c = programmed('LBL E asin 0 x<>y x<=y 3 6 0 + RTN')
    expect(run('.5 E', c).displayText).toBe('30.00')
    expect(run('.5 CHS E', c).displayText).toBe('330.00')
  })

  it('loops with DSZ', () => {
    const c = programmed('LBL A STO 8 STK LBL 1 RCL 8 + DSZ GTO 1 RTN')
    expect(run('5 A', c).displayText).toBe('15.00')
    expect(run('20 A', c).displayText).toBe('210.00')
    expect(run('25 A', c).displayText).toBe('325.00')
  })

  it('tests a flag', () => {
    const c = programmed('LBL A TF1 1/x sq RTN')
    expect(run('SF1 2 A', c).displayText).toBe('0.25')
    expect(run('CF1 2 A', c).displayText).toBe('4.00')
  })

  it('calls a function and comes back', () => {
    const c = programmed('LBL A B 1 + RTN LBL B 2 * RTN')
    expect(run('5 A', c).displayText).toBe('11.00')
  })

  it('single-steps and reads a saved card', () => {
    const c = programmed('1 + 2 *')
    run('5 ENTER SST SST SST SST', c)
    expect(c.x).toBe(12)
    const other = new Calculator65()
    other.loadProgram(JSON.parse(JSON.stringify(c.program)))
    expect(other.program).toEqual(c.program)
  })
})
