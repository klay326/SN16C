// Behaviour and examples from the HP-34C Owner's Handbook.
import { describe, expect, it } from 'vitest'
import { Calculator34, type Key34 } from './calculator'

const f = (k: Key34): Key34[] => ['f', k]
const g = (k: Key34): Key34[] => ['g', k]
const h = (k: Key34): Key34[] => ['h', k]
const NAMES: Record<string, Key34[]> = {
  '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], STO: ['sto'], RCL: ['rcl'], GTO: ['gto'], GSB: ['gsb'],
  A: ['a'], B: ['b'], '.': ['dot'], 'R/S': ['rs'], LBL: h('gsb'), RTN: h('b'), sq: g('d3'), sqrt: f('d3'), pi: h('dot'), I: f('sto'), '(i)': f('rcl'),
  SOLVE: f('dot'), INT: f('d0'), ISG: g('rcl'), DSE: g('sto'), SF: h('add'), 'F?': h('div'), 'x!': h('d1'), DEL: h('gto'), RAD: g('b'), sin: f('d7'),
}

function run(script: string, c = new Calculator34()): Calculator34 {
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = NAMES[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key34)
  }
  for (let n = 0; c.running && n < 100_000; n++) c.step()
  return c
}

function program(script: string): Calculator34 {
  const c = new Calculator34()
  c.programMode = true
  run(script, c)
  c.programMode = false
  c.pc = 0
  return c
}

describe('programs', () => {
  it('shows key codes and deletes lines', () => {
    const c = new Calculator34()
    c.programMode = true
    expect(run('LBL A', c).displayText).toBe('001- 25,13,11')
    expect(run('sq', c).displayText).toBe('002- 15,3')
    expect(run('pi', c).displayText).toBe('003- 25,73')
    expect(run('*', c).displayText).toBe('004- 61')
    expect(run('DEL', c).displayText).toBe('003- 25,73')
  })

  it('runs a labelled routine from its key', () => {
    const c = program('LBL A sq pi * RTN')
    expect(run('3 A', c).displayText).toBe('28.2743')
  })

  it('counts with DSE and ISG on the I register', () => {
    expect(run('5 STO I GSB 1', program('LBL 1 1 STO + 1 DSE GTO 1 RCL 1 RTN')).x).toBe(5)
    expect(run('.00301 STO I GSB 1', program('LBL 1 1 STO + 1 ISG GTO 1 RCL 1 RTN')).x).toBe(4)
  })

  it('reaches registers through (i) and tests flags', () => {
    const c = run('15 STO I 42 STO (i)')
    expect(c.memory[15]).toBe(42)
    const p = program('LBL A F? 1 GTO 2 1 RTN LBL 2 2 RTN')
    expect(run('A', p).x).toBe(1)
    expect(run('SF 1 A', p).x).toBe(2)
  })

  it('stops at six levels of subroutine', () => {
    expect(run('GSB 1', program('LBL 1 GSB 1')).displayText).toBe('Error 8')
  })

  it('takes the factorial of a fraction and survives a reload', () => {
    expect(run('.5 x!').displayText).toBe('0.8862')
    const c = program('LBL A sq RTN')
    const d = Calculator34.fromJSON(JSON.parse(JSON.stringify(c)))
    expect(run('4 A', d).x).toBe(16)
  })
})

describe('SOLVE and integration', () => {
  it('finds where the ridget lands', () => {
    // h(t) = 5000(1 - e^(-t/20)) - 200t, from the handbook: the root is 9.2843 seconds.
    const c = new Calculator34()
    c.programMode = true
    const keys: Key34[] = ['h', 'gsb', 'a', 'enter', 'd2', 'd0', 'div', 'chs', 'g', 'd1', 'chs', 'd1', 'add', 'd5', 'd0', 'd0', 'd0', 'mul', 'swap', 'd2', 'd0', 'd0', 'mul', 'sub', 'h', 'b']
    keys.forEach((k) => c.press(k))
    c.programMode = false
    run('5 ENTER 6 SOLVE A', c)
    expect(c.displayText).toBe('9.2843')
    expect(c.z).toBeCloseTo(0, 6)
  })

  it('reports no root', () => {
    expect(run('0 ENTER 1 SOLVE A', program('LBL A sq 1 + RTN')).displayText).toBe('Error 6')
  })

  it('integrates the Bessel function', () => {
    // The integral of cos(sin x) from 0 to pi is pi times J0(1).
    const c = new Calculator34()
    c.programMode = true
    ;(['h', 'gsb', 'd1', 'f', 'd7', 'f', 'd8', 'h', 'b'] as Key34[]).forEach((k) => c.press(k))
    c.programMode = false
    run('RAD 0 ENTER pi INT 1', c)
    expect(c.x).toBeCloseTo(Math.PI * 0.7651976866, 4)
  })
})
