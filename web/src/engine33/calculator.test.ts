// Behaviour and examples from the HP-33E/33C Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator33, type Key33 } from './calculator'

const f = (k: Key33): Key33[] => ['f', k]
const g = (k: Key33): Key33[] => ['g', k]
const NAMES: Record<string, Key33[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], STO: ['sto'], RCL: ['rcl'], GTO: ['gto'],
  GSB: ['gsb'], RTN: g('gsb'), 'R/S': ['rs'], 'S+': ['splus'], '.': ['dot'], sqrt: f('d0'), sq: g('d0'), pi: g('dot'), pause: f('rs'),
  LR: f('rcl'), r: f('sto'), yhat: f('rdn'), mean: g('rcl'),
}

function run(script: string, c = new Calculator33()): Calculator33 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key33)
  }
  for (let n = 0; c.running && n < 10_000; n++) c.step()
  return c
}

function program(script: string): Calculator33 {
  const c = new Calculator33()
  c.programMode = true
  run(script, c)
  c.programMode = false
  c.pc = 0
  return c
}

describe('programs', () => {
  it('shows merged key codes', () => {
    const c = new Calculator33()
    c.programMode = true
    expect(run('STO + 1', c).displayText).toBe('01  23 51 01')
    expect(run('GSB 07', c).displayText).toBe('02  12 07')
    expect(run('RTN', c).displayText).toBe('03  15 12')
    expect(run('GTO 03', c).displayText).toBe('04  13 03')
  })

  it('loops back to the line GTO names', () => {
    const c = program('0 STO 1 1 STO + 1 RCL 1 pause GTO 03')
    c.press('rs')
    for (let i = 0; i < 200; i++) c.step()
    expect(c.memory[1]).toBeGreaterThan(2)
  })

  it('calls subroutines and returns', () => {
    // Lines 01-03 call line 04 twice; lines 04-05 square.
    const c = program('GSB 04 GSB 04 R/S sq RTN')
    expect(run('3 R/S', c).x).toBe(81)
    expect(run('2 GSB 04', c).x).toBe(4)
    expect(c.running).toBe(false)
  })

  it('starts where GTO . nn points and survives a reload', () => {
    const c = program('1 + 2 *')
    expect(run('5 GTO . 03 R/S', c).x).toBe(10)
    const d = Calculator33.fromJSON(JSON.parse(JSON.stringify(c)))
    expect(d.program).toEqual(c.program)
  })
})

describe('statistics', () => {
  it('fits a line through the points', () => {
    const c = run('5 ENTER 1 S+ 7 ENTER 2 S+ 9 ENTER 3 S+')
    expect(c.memory.slice(2)).toEqual([3, 6, 14, 21, 155, 46])
    expect(run('LR', c).x).toBe(3)
    expect(c.y).toBe(2)
    expect(run('10 yhat', c).x).toBe(23)
    expect(run('r', c).x).toBe(1)
  })
})
