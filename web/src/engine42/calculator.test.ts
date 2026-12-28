import { describe, expect, it } from 'vitest'
import { Calculator42, KEYS, type Key42 } from './calculator'
import { listing } from './program'

const SHORT: Record<string, Key42> = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '.': 'dot', ENTER: 'enter', E: 'eex', CHS: 'chs' }
/** Keys in words: digits, a key name, [KEYNAME] for any function, {TEXT} typed as characters. */
function run(words: string, c = new Calculator42()): Calculator42 {
  for (const word of words.match(/\{[^}]*\}|\S+/g) ?? []) {
    if (/^\d+(\.\d+)?$/.test(word)) for (const ch of word) c.press(ch === '.' ? 'dot' : (`d${ch}` as Key42))
    else if (word.startsWith('{')) for (const ch of word.slice(1, -1)) c.type(ch)
    else if (SHORT[word]) c.press(SHORT[word]!)
    else if (word in KEYS) c.press(word as Key42)
    else c.select(word)
    for (let k = 0; c.running && !c.keyWait && k < 100; k++) c.resume()
  }
  return c
}
const x = (c: Calculator42) => {
  c.finishEntry()
  return c.format(c.x)
}

describe('stack and functions', () => {
  it('does RPN arithmetic in FIX 4 with separators', () => {
    expect(x(run('2 ENTER 3 + 4 *'))).toBe('20.0000')
    expect(x(run('1234567 ENTER 1 *'))).toBe('1,234,567.0000')
    expect(x(run('30 sin'))).toBe('0.5000')
  })
  it('shows y and x', () => {
    expect(run('2 ENTER 3').display()).toEqual(['y: 2.0000', 'x: 3_'])
  })
  it('keeps X on an error', () => {
    const c = run('5 ENTER 0 /')
    expect(c.message).toBe('Divide by 0')
    expect(x(c)).toBe('0.0000')
  })
  it('gives complex results and builds complex numbers', () => {
    expect(x(run('4 CHS sqrt'))).toContain('i2.0000')
    expect(x(run('3 ENTER 4 COMPLEX ABS'))).toBe('5.0000')
    expect(run('4 CHS REALR sqrt').message).toBe('Invalid Data')
  })
  it('stores in registers and variables with arithmetic', () => {
    expect(x(run('7 sto 0 5 3 sto + 0 5 rcl 0 5'))).toBe('10.0000')
    expect(x(run('42 sto enter {AB} enter 0 rcl enter {AB} enter'))).toBe('42.0000')
  })
  it('converts bases', () => {
    expect(x(run('255 HEXM'))).toBe('FF')
    expect(x(run('1 CHS OCTM'))).toBe('777777777777')
  })
  it('fits a line', () => {
    const c = run('3 ENTER 1 Σ+ 5 ENTER 2 Σ+ 7 ENTER 3 Σ+ SLOPE')
    expect(x(c)).toBe('2.0000')
    expect(x(run('10 FCSTY', c))).toBe('21.0000')
  })
})

describe('matrices', () => {
  const matrix = (c: Calculator42, name: string, values: number[][]) => c.vars.set(name, { t: 'arr', v: values })
  it('solves simultaneous equations', () => {
    const c = new Calculator42()
    run('SIMQ', c)
    c.press('d0'); c.press('d2')
    matrix(c, 'MATA', [[2, 1], [1, 3]])
    matrix(c, 'MATB', [[5], [10]])
    run('SIMQX', c)
    expect((c.x as { v: number[][] }).v).toEqual([[1], [3]])
  })
  it('edits elements', () => {
    const c = run('2 ENTER 2 NEWMA EDIT 1 → 2 → 3 → 4 EDITEXIT')
    expect((c.x as { v: number[][] }).v).toEqual([[1, 2], [3, 4]])
    expect(x(run('DET', c))).toBe('-2.0000')
  })
})

describe('programs', () => {
  const program = 'shift rs LBL enter {AREA} enter x2 PI * RTN exit'
  const x2 = program.replace('x2', 'X↑2')
  it('records and runs a program', () => {
    const c = run(x2)
    expect(c.program.map(listing)).toEqual(['LBL "AREA"', 'X↑2', 'PI', '×', 'RTN', 'END'])
    expect(x(run('2 XEQ enter {AREA} enter', c))).toBe('12.5664')
  })
  it('loops with DSE and tests', () => {
    const c = run('shift rs LBL 01 RCL+ 00 DSE 00 GTO 01 RCL 01 RTN exit'.replace('LBL 01', 'LBL d0 d1').replace('RCL+ 00', 'rcl + d0 d0').replace('DSE 00', 'DSE d0 d0').replace('GTO 01', 'GTO d0 d1').replace('RCL 01', ''))
    run('5 sto 0 0 0 XEQ d0 d1', c)
    expect(x(c)).toBe('15.0000')
  })
  it('solves and integrates', () => {
    const c = run('shift rs LBL enter {SQ} enter MVAR enter {N} enter rcl enter {N} enter X↑2 4 - RTN exit')
    run('PGMSL enter {SQ} enter 1 sto enter {N} enter SOLVE enter {N} enter', c)
    expect(x(c)).toBe('2.0000')
    run('PGMIN enter {SQ} enter 0 sto enter {LLIM} enter 3 sto enter {ULIM} enter ∫ enter {N} enter', c)
    expect(x(c)).toBe('-3.0000')
  })
})
