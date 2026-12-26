// Behaviour and worked examples from the HP-67 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator67, keyCodes, type Key67 } from './calculator'

const f = (...k: Key67[]): Key67[] => ['f', ...k]
const g = (...k: Key67[]): Key67[] => ['g', ...k]
const h = (...k: Key67[]): Key67[] => ['h', ...k]
const NAMES: Record<string, Key67[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], EEX: ['eex'], CLX: ['clx'],
  A: ['a'], B: ['b'], C: ['c'], D: ['d'], E: ['e'], 'S+': ['sigma'], GTO: ['gto'], DSP: ['dsp'], '(i)': ['ind'], SST: ['sst'],
  STO: ['sto'], RCL: ['rcl'], 'R/S': ['rs'], f: ['f'], '.': ['dot'],
  GSB: f('gto'), LBL: f('sst'), FIX: f('dsp'), SCI: g('dsp'), ENG: h('dsp'), RTN: h('gto'),
  MEAN: f('sigma'), SDEV: g('sigma'), 'S-': h('sigma'), DSZ: f('sto'), ISZ: f('rcl'), STI: h('sto'), RCI: h('rcl'),
  'x<>I': h('ind'), 'P<>S': f('chs'), CLREG: f('eex'), PRGM: f('clx'), DEL: h('clx'), BST: h('sst'),
  'x=0': f('sub'), 'x<=y': g('mul'), SF: h('sub'), 'F?': h('mul'), 'n!': h('div'),
  LN: f('d7'), ex: g('d7'), 'x<>y': h('d7'), Rdn: h('d8'), sqrt: f('d9'), sq: g('d9'), sin: f('d4'), asin: g('d4'),
  '1/x': h('d4'), 'y^x': h('d5'), ABS: h('d6'), '>R': f('d1'), '>P': g('d1'), PAUSE: h('d1'), PI: h('d2'),
  '>HMS': g('d3'), REG: h('d3'), '%': f('d0'), '%CH': g('d0'), 'HMS+': h('dot'), STK: g('rs'), x: f('rs'), RND: f('ind'),
}

function run(script: string, c = new Calculator67()): Calculator67 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key67)
    for (let i = 0; c.busy && i < 3000; i++) c.advance(10_000)
  }
  return c
}
const shows = (script: string) => run(script).displayText

function programmed(script: string): Calculator67 {
  const c = new Calculator67()
  c.setMode('prgm')
  run(script, c)
  c.setMode('run')
  return run('RTN', c)
}

describe('keyboard', () => {
  it('has the five default functions while memory is empty', () => {
    expect(shows('4 A')).toBe('0.25')
    expect(shows('9 B')).toBe('3.00')
    expect(shows('2 ENTER 3 C')).toBe('8.00')
  })

  it('shows fixed, scientific and engineering notation', () => {
    expect(shows('123.4567 DSP 4')).toBe('123.4567')
    expect(shows('123.4567 SCI DSP 2')).toBe('1.23 02')
    expect(shows('.000012345 ENG DSP 1')).toBe('12. -06')
    expect(shows('.000012345 ENG DSP 0')).toBe('10. -06')
    expect(shows('.05 ENTER 7 y^x')).toBe('7.812500000 -10')
    expect(shows('15.6 EEX 12 ENTER 25 *')).toBe('3.900000000 14')
    expect(shows('EEX 6 ENTER 52 /')).toBe('19230.77')
  })

  it('computes percentages, powers and conversions', () => {
    expect(shows('50 ENTER 6.5 %')).toBe('3.25')
    expect(shows('10 ENTER 12 %CH')).toBe('20.00')
    expect(shows('6 n!')).toBe('720.00')
    expect(shows('3 ENTER 4 >P')).toBe('5.00')
    expect(shows('DSP 4 4.5 >HMS')).toBe('4.3000')
    expect(shows('DSP 4 45.1050 ENTER 44.4910 HMS+')).toBe('90.0000')
    expect(shows('2.567 RND 1000 *')).toBe('2570.00')
  })

  it('keeps sums in the secondary registers', () => {
    const data = [[6, -22], [11, -17], [14, -15], [12, -9], [5, -24], [-2, -29], [-9, -35]]
    const enter = (v: number) => (v < 0 ? `${-v} CHS` : String(v))
    const c = run(data.map(([high, low]) => `${enter(high!)} ENTER ${enter(low!)} S+`).join(' '))
    expect(c.displayText).toBe('7.00')
    expect(c.r[19]).toBe(7)
    expect(run('MEAN', c).displayText).toBe('-21.57')
    expect(run('x<>y', c).displayText).toBe('5.29')
  })

  it('addresses registers through I', () => {
    const c = run('5 STI 1.23 STO (i) 24 STI 85083 STO (i) 12 STI 77 STO (i)')
    expect([c.r[5], c.r[24], c.r[12]]).toEqual([1.23, 85083, 77])
    expect(run('P<>S RCL 2', c).displayText).toBe('77.00')
    run('CLREG', c)
    expect([c.r[24], c.r[2], c.r[12]]).toEqual([0, 0, 0])
  })

  it('shows Error until a key is pressed, keeping X', () => {
    const c = run('4 CHS sqrt')
    expect(c.displayText).toBe('Error')
    run('7', c)
    expect(c.displayText).toBe('-4.00')
  })
})

describe('programs', () => {
  it('writes the handbook keycodes', () => {
    const c = programmed('LBL A PI * PAUSE x RTN')
    expect(c.program.slice(0, 5).map((s) => keyCodes(s).join(' '))).toEqual(['31 25 11', '35 73', '71', '35 72', '31 84'])
    c.setMode('prgm')
    expect(run('GTO . 0 0 1', c).displayText).toBe('001 31 25 11')
  })

  it('runs a labelled program and keeps one step per instruction', () => {
    const c = programmed('LBL A sq PI * RTN')
    expect(run('2 A', c).displayText).toBe('12.57')
    expect(run('3 A', c).displayText).toBe('28.27')
  })

  it('calls subroutines three deep', () => {
    const c = programmed('LBL A GSB 1 10 + RTN LBL 1 GSB 2 2 * RTN LBL 2 1 + RTN')
    expect(run('5 A', c).displayText).toBe('22.00')
  })

  it('skips one step after a false test and loops with DSZ', () => {
    const c = programmed('LBL A STI CLX LBL 1 RCI + DSZ GTO 1 RTN')
    expect(run('5 A', c).displayText).toBe('15.00')
  })

  it('clears a test-cleared flag when it is tested', () => {
    const c = programmed('LBL A F? 2 GTO 1 0 RTN LBL 1 1 RTN')
    run('SF 2', c)
    expect(run('A', c).displayText).toBe('1.00')
    run('RTN', c)
    expect(run('A', c).displayText).toBe('0.00')
  })

  it('jumps back by a negative number in I', () => {
    const c = programmed('1 + PAUSE GTO (i)')
    run('3 CHS STI 0', c)
    c.press('rs')
    for (let i = 0; i < 12; i++) c.advance(10_000)
    expect(c.x).toBeGreaterThan(2)
    c.press('sigma')
    expect(c.busy).toBe(false)
  })

  it('edits, merges and reloads cards', () => {
    const c = programmed('1 + 2 *')
    c.setMode('prgm')
    run('GTO . 0 0 2 DEL', c)
    expect(c.program.slice(0, 3).map((s) => s.join())).toEqual(['d1', 'd2', 'mul'])
    const card = JSON.parse(JSON.stringify(c.programCard))
    const other = new Calculator67()
    other.loadProgram(card)
    expect(other.program).toEqual(c.program)
    other.pointer = 3
    other.mergeProgram(card)
    expect(other.program.slice(0, 6).map((s) => s.join())).toEqual(['d1', 'd2', 'mul', 'd1', 'd2', 'mul'])
    expect(Calculator67.fromJSON(JSON.parse(JSON.stringify(c))).program).toEqual(c.program)
  })

  it('reviews the stack one register at a time', () => {
    const c = run('1 ENTER 2 ENTER 3 ENTER 4')
    for (const k of g('rs')) c.press(k)
    expect(c.displayText).toBe('1.00')
    c.advance(1000)
    expect(c.displayText).toBe('2.00')
  })
})
