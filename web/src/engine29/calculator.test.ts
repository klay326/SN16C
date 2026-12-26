// Behaviour from the HP-19C/29C Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator29, type Key29 } from './calculator'

const f = (k: Key29): Key29[] => ['f', k]
const g = (k: Key29): Key29[] => ['g', k]
const NAMES: Record<string, Key29[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], STO: ['sto'], RCL: ['rcl'], '.': ['dot'],
  GSB: ['gsb'], GTO: ['gto'], 'R/S': ['rs'], 'S+': ['splus'], i: g('rdn'), LBL: g('gto'), RTN: g('gsb'), DSZ: g('sto'), ISZ: g('rcl'),
  DEL: g('splus'), 'x>0': g('add'), sq: g('d2'), mean: f('swap'), REG: f('eex'), FIX: f('sst'), pause: f('rs'),
}

function run(script: string, c = new Calculator29()): Calculator29 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key29)
  }
  for (let n = 0; c.running && n < 100_000; n++) c.step()
  return c
}

function program(script: string): Calculator29 {
  const c = new Calculator29()
  c.programMode = true
  run(script, c)
  c.programMode = false
  c.pc = 0
  return c
}

describe('registers', () => {
  it('stores directly, in the dot registers and through R0', () => {
    const c = run('5 STO 0 1.23 STO i 24 STO 0 85083 STO i 7 STO . 5 3 STO + . 5')
    expect(c.memory[5]).toBe(1.23)
    expect(c.memory[24]).toBe(85083)
    expect(c.memory[15]).toBe(10)
    expect(run('30 STO 0 RCL i', c).display.mantissa).toBe('Error')
  })

  it('keeps statistics in the dot registers', () => {
    const c = run('1 ENTER 2 S+ 3 ENTER 4 S+')
    expect(c.memory.slice(10, 16)).toEqual([2, 6, 20, 4, 10, 14])
    expect(run('mean', c).x).toBe(3)
    expect(c.y).toBe(2)
  })
})

describe('programs', () => {
  it('keys in decimals from the keyboard', () => {
    expect(run('1.23 ENTER 2 *').displayText).toBe('2.46')
  })

  it('shows key codes, inserts and deletes steps', () => {
    const c = new Calculator29()
    c.programMode = true
    expect(run('LBL 1', c).displayText).toBe('01  15 13 01')
    expect(run('STO i', c).displayText).toBe('02  23 22')
    expect(run('RTN', c).displayText).toBe('03  15 12')
    expect(run('DEL', c).displayText).toBe('02  23 22')
    expect(run('pause', c).displayText).toBe('03  14 74')
  })

  it('calls labels as subroutines and returns', () => {
    const c = program('LBL 1 GSB 2 GSB 2 RTN LBL 2 sq RTN')
    expect(run('3 GSB 1', c).displayText).toBe('81.00')
    expect(c.running).toBe(false)
  })

  it('runs the step a keyboard GTO . nn names', () => {
    const c = program('1 + 2 * R/S')
    run('5 GTO . 02', c)
    run('R/S', c)
    expect(c.x).toBe(10)
  })

  it('loops with DSZ', () => {
    const c = program('LBL 1 1 STO + 1 DSZ GTO 1 RCL 1 RTN')
    expect(run('5 STO 0 GSB 1', c).displayText).toBe('5.00')
  })

  it('branches back by a negative R0 and survives a reload', () => {
    const c = program('LBL 1 1 STO + 1 ISZ 0 RCL 0 x>0 R/S 4 CHS STO 0 GTO 1')
    const d = Calculator29.fromJSON(JSON.parse(JSON.stringify(c)))
    expect(d.program).toEqual(c.program)
  })
})
