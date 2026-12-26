// Worked examples from the HP-55 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator55, type Key55 } from './calculator'

const f = (k: Key55): Key55[] => ['f', k]
const g = (k: Key55): Key55[] => ['g', k]
const NAMES: Record<string, Key55[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], EEX: ['eex'], CLX: ['clx'],
  'y^x': ['pow'], '1/x': ['recip'], '%': ['pct'], 'x<>y': ['swap'], R: ['roll'], STO: ['sto'], RCL: ['rcl'],
  'S+': ['sigma'], 'S-': f('sigma'), YHAT: ['yhat'], 'R/S': ['rs'], GTO: ['gto'], BST: ['bst'], SST: ['sst'],
  f: ['f'], g: ['g'], FIX: ['fix'], PI: f('dot'), LASTX: f('rcl'), MEAN: f('sto'), SDEV: g('sto'), LR: f('yhat'),
  CLR: f('clx'), 'CL.R': g('clx'), sqrt: f('chs'), sq: g('chs'), ln: f('swap'), log: f('roll'), 'n!': f('eex'),
  sin: f('pow'), cos: f('recip'), asin: g('pow'), DEG: f('sub'), RAD: f('add'), GRD: f('mul'),
  '>R': f('d0'), '>P': g('d0'), '>H': f('d1'), '>HMS': g('d1'), 'HMS+': f('enter'), 'HMS-': g('enter'),
  '>deg': f('d2'), '>rad': g('d2'), '>J': g('d3'), '>lbm': f('d4'), '>lbf': f('d5'), '>mm': g('d7'), '>ft': f('d8'), '>gal': f('d9'),
}

function run(script: string, c = new Calculator55()): Calculator55 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key55)
  }
  return c
}
const shows = (script: string) => run(script).displayText
const finish = (c: Calculator55) => {
  for (let i = 0; c.running && i < 1000; i++) c.step()
  return c
}

describe('keyboard', () => {
  it('does arithmetic, percentages and powers', () => {
    expect(shows('78 ENTER 25 %')).toBe('19.50')
    expect(shows('78 ENTER 25 % +')).toBe('97.50')
    expect(shows('7 ENTER 15 y^x')).toBe('4.747561510 12') // exact; the handbook shows …529
    expect(shows('12 ENTER 5 y^x')).toBe('248832.00')
    expect(shows('25000 ENTER 30 ENTER 9.4 / ln *')).toBe('29012.19')
    expect(shows('6 n!')).toBe('720.00')
  })

  it('keeps a constant and does register arithmetic', () => {
    const c = run('132.57 STO 0 47 * RCL 0 36 * RCL 0 29 * + +')
    expect(c.displayText).toBe('14847.84')
    run('6 STO 3 5 STO + 3', c)
    expect(run('RCL 3', c).displayText).toBe('11.00')
    run('4 STO - 3 8 STO * 3 14 STO / 3', c)
    expect(run('RCL 3', c).displayText).toBe('4.00')
    run('9 STO .9', c)
    expect([c.r[19], c.r[9]]).toEqual([9, 0])
  })

  it('works in degrees, radians and grads', () => {
    expect(shows('DEG 35 cos')).toBe('0.82')
    expect(shows('GRD .964 asin')).toBe('82.87')
    expect(shows('4 >deg')).toBe('229.18')
    expect(shows('27.55 >rad')).toBe('0.48')
  })

  it('converts coordinates and units', () => {
    const p = run('3 ENTER 4 >P')
    expect(p.displayText).toBe('5.00')
    expect(run('x<>y', p).displayText).toBe('36.87')
    const r = run('120 ENTER 8 >R')
    expect(r.displayText).toBe('-4.00')
    expect(run('x<>y', r).displayText).toBe('6.93')
    expect(shows('5000 >J')).toBe('5275279.27')
    expect(shows('40 >lbm')).toBe('88.18')
    expect(shows('100 >lbf')).toBe('22.48')
    expect(shows('12 >mm')).toBe('304.80')
    expect(shows('107 >ft')).toBe('351.05')
    expect(shows('5 >gal')).toBe('1.32')
  })

  it('adds and subtracts degrees, minutes and seconds', () => {
    expect(shows('FIX 6 45.105076 ENTER 44.491095 HMS+')).toBe('90.000171')
    expect(shows('FIX 6 97.47174 ENTER 23.145765 HMS-')).toBe('74.321975')
    expect(shows('5.1627 >H')).toBe('5.27')
    expect(shows('FIX 6 4.5 >HMS')).toBe('4.300000')
    expect(shows('FIX 6 42.57 >HMS')).toBe('42.341200')
  })

  it('flashes on an error and the next key only clears it', () => {
    const c = run('5 ENTER 0 /')
    expect(c.display.blinking).toBe(true)
    run('7', c)
    expect([c.display.blinking, c.x]).toEqual([false, 0])
  })
})

describe('statistics', () => {
  it('gives both means and standard deviations', () => {
    const data = [[62, 1200], [84, 1000], [47, 1250], [58, 1500], [68, 1750], [60, 1300], [62, 1450], [59, 1350], [71, 1100], [73, 1950]]
    const c = run('CL.R ' + data.map(([y, x]) => `${y} ENTER ${x} S+`).join(' '))
    expect(c.displayText).toBe('10.00')
    expect(run('MEAN', c).displayText).toBe('1385.00')
    expect(run('x<>y', c).displayText).toBe('64.40')
    expect(run('SDEV', c).displayText).toBe('290.64')
    expect(run('x<>y', c).displayText).toBe('10.10')
  })

  it('fits a line and estimates from it', () => {
    const c = run('CL.R 3 ENTER 2 S+ 1 ENTER S+ 5 ENTER 6 S+ 5 ENTER 3 S+ 7 ENTER S+ 8 ENTER 6 S+ 8.5 ENTER 9 S+')
    expect(c.displayText).toBe('7.00')
    expect(run('LR', c).displayText).toBe('1.22')
    expect(run('x<>y', c).displayText).toBe('0.85')
    expect(run('0 YHAT', c).displayText).toBe('1.22')
    expect(run('5 YHAT', c).displayText).toBe('5.48')
  })

  it('subtracts vectors through the sums', () => {
    const c = run('CL.R DEG 45 ENTER 150 >R S+ 25 ENTER 40 >R S- RCL S+ >P')
    expect(c.displayText).toBe('113.24')
    expect(run('x<>y', c).displayText).toBe('51.94')
  })
})

describe('programs', () => {
  function programmed(script: string): Calculator55 {
    const c = new Calculator55()
    c.setMode('prgm')
    run(script, c)
    c.setMode('run')
    run('BST', c)
    return c
  }

  it('shows row-and-column keycodes', () => {
    const c = new Calculator55()
    c.setMode('prgm')
    expect(c.displayText).toBe('00.')
    expect(run('ENTER', c).displayText).toBe('01. 41')
    expect(run('3', c).displayText).toBe('02. 03')
    expect(run('y^x', c).displayText).toBe('03. 12')
    expect(run('GTO 00', c).displayText).toBe('04. -00')
  })

  it('computes a sphere volume and resumes after R/S', () => {
    const c = programmed('ENTER 3 y^x PI * 4 * 3 / R/S GTO 00')
    expect(finish(run('10 R/S', c)).displayText).toBe('4188.79')
    run('BST', c)
    expect(finish(run('25 R/S', c)).displayText).toBe('65449.85')
    run('GTO 00', c)
    expect(finish(run('15 R/S', c)).displayText).toBe('14137.17')
  })

  it('branches on x <= y', () => {
    // Arc sine, adding 360 when the angle is zero or negative.
    const c = programmed('g y^x 0 x<>y f GTO 08 GTO 00 3 6 0 + GTO 00')
    expect(finish(run('.5 R/S', c)).displayText).toBe('30.00')
    expect(finish(run('.5 CHS R/S', c)).displayText).toBe('330.00')
  })

  it('single-steps and stops on any key', () => {
    const c = programmed('1 + GTO 01')
    run('R/S', c)
    for (let i = 0; i < 30; i++) c.step()
    expect(c.running).toBe(true)
    run('CLX', c)
    expect([c.running, c.x > 0]).toEqual([false, true])
  })
})

describe('timer', () => {
  it('counts, takes splits and hands the time to X', () => {
    let ms = 1000
    const c = new Calculator55(() => ms)
    c.setMode('timer')
    expect(c.displayText).toBe('00.00.00 00')
    run('R/S', c)
    ms += 61_230
    expect(c.displayText).toBe('00.01.01 23')
    run('1', c)
    ms += 1000
    run('R/S', c)
    expect(c.displayText).toBe('00.01.02 23')
    expect(run('1', c).displayText).toBe('00.01.01 23')
    c.setMode('run')
    expect(c.displayText).toBe('0.010223')
  })

  it('starts from a time keyed into X and reads nonsense as zero', () => {
    const c = run('43.170992')
    c.setMode('timer')
    expect(c.displayText).toBe('43.17.09 92')
    c.setMode('run')
    run('CLX 1.75', c)
    c.setMode('timer')
    expect(c.displayText).toBe('00.00.00 00')
  })
})
