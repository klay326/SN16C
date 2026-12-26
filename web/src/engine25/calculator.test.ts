// Behaviour and worked examples from the HP-25 Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator25, type Key25 } from './calculator'

const f = (k: Key25): Key25[] => ['f', k]
const g = (k: Key25): Key25[] => ['g', k]
const NAMES: Record<string, Key25[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], EEX: ['eex'], CLX: ['clx'],
  STO: ['sto'], RCL: ['rcl'], GTO: ['gto'], 'R/S': ['rs'], 'S+': ['splus'], sq: g('d2'), pi: g('dot'), asin: g('d4'), 'x>=0': g('add'),
  sqrt: f('d2'), mean: f('swap'), sd: f('rdn'), lastx: f('dot'), pause: f('rs'), FIX: f('sst'), ENG: f('gto'), PRGM: f('chs'), REG: f('eex'),
}

function run(script: string, c = new Calculator25()): Calculator25 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key25)
  }
  while (c.running) c.step()
  return c
}

function program(script: string): Calculator25 {
  const c = new Calculator25()
  c.programMode = true
  run(script, c)
  c.programMode = false
  return run('PRGM', c)
}

describe('keyboard', () => {
  it('formats engineering notation', () => {
    expect(run('.000012345 ENG 2').displayText).toBe('12.345 -06')
    expect(run('.000012345 ENG 0').displayText).toBe('12.3 -06')
    expect(run('.000012345 ENG 0 10 *').displayText).toBe('123. -06')
  })

  it('computes statistics', () => {
    const c = run('62 S+ 84 S+ 47 S+ 58 S+ 68 S+ 60 S+ 62 S+ 59 S+ 71 S+ 73 S+')
    expect(run('mean', c).displayText).toBe('64.40')
    expect(run('sd', c).displayText).toBe('10.10')
  })

  it('recovers LAST X', () => {
    expect(run('7.32 ENTER 3.650112331 + lastx /').displayText).toBe('3.01')
  })
})

describe('programs', () => {
  it('shows step numbers and merged key codes', () => {
    const c = new Calculator25()
    c.programMode = true
    expect(c.displayText).toBe('00')
    expect(run('sq', c).displayText).toBe('01  15 02')
    expect(run('pi', c).displayText).toBe('02  15 73')
    expect(run('GTO 06', c).displayText).toBe('03  13 06')
    expect(run('STO + 3', c).displayText).toBe('04  23 51 03')
  })

  it('runs the can volume program, stopping for the area', () => {
    const c = program('sq pi * R/S *')
    expect(run('25 ENTER 10 R/S', c).displayText).toBe('314.16')
    expect(run('R/S', c).displayText).toBe('7853.98')
    expect(run('8 ENTER 4.5 R/S', c).displayText).toBe('63.62')
    expect(run('R/S', c).displayText).toBe('508.94')
  })

  it('branches on a test', () => {
    const c = program('asin x>=0 GTO 00 360 +')
    expect(run('.5 R/S', c).displayText).toBe('30.00')
    expect(run('.5 CHS PRGM R/S', c).displayText).toBe('330.00')
  })

  it('pauses, counts and stops on a key', () => {
    const c = program('0 STO 1 RCL 1 sq pause 1 STO + 1 GTO 03')
    c.press('rs')
    for (let i = 0; i < 100; i++) c.step()
    expect(c.running).toBe(true)
    expect(c.memory[1]).toBeGreaterThan(2)
    c.press('clx')
    expect(c.running).toBe(false)
  })

  it('runs the step a GTO names, in a program and from the keyboard', () => {
    const c = program('0 STO 1 1 STO + 1 RCL 1 pause GTO 03')
    c.press('rs')
    for (let i = 0; i < 200; i++) c.step()
    expect(c.memory[1]).toBeGreaterThan(2)
    expect(run('5 GTO 02 R/S', program('1 + 2 *')).x).toBe(10)
  })

  it('survives a reload', () => {
    const c = program('sq pi *')
    const d = Calculator25.fromJSON(JSON.parse(JSON.stringify(c)))
    expect(run('2 R/S', d).displayText).toBe('12.57')
  })
})
