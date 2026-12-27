// Behaviour and examples from the HP-32SII Owner's Manual.
import { describe, expect, it } from 'vitest'
import { Calculator32SII, LETTERS, type Key32SII } from './calculator'

/** Key names; f: and g: press a shift first; numbers are keyed digit by digit; =A is letter A. */
function press(script: string, c = new Calculator32SII()): Calculator32SII {
  for (let word of script.split(' ').filter(Boolean)) {
    if (word.startsWith('=')) {
      c.pressKey(Object.keys(LETTERS).find((k) => LETTERS[k as keyof typeof LETTERS] === word.slice(1)) as Key32SII)
      continue
    }
    const shift = /^([fg]):(.+)$/.exec(word)
    if (shift) {
      c.pressKey(shift[1] === 'f' ? 'lshift' : 'rshift')
      word = shift[2]!
    }
    if (/^[\d.]+$/.test(word)) for (const ch of word) c.pressKey((ch === '.' ? 'dot' : `d${ch}`) as Key32SII)
    else c.pressKey(word as Key32SII)
  }
  for (let i = 0; c.running && i < 10_000; i++) c.step()
  return c
}

describe('HP-32SII fractions', () => {
  it('enters and shows fractions', () => {
    const c = press('2.3.8 enter')
    expect(c.x).toBe(2.375)
    expect(press('f:dot', c).text).toBe('2 3/8')
    expect(press('.5.8 enter', c).x).toBe(0.625)
  })

  it('shows 2.77 in the three formats of the manual', () => {
    const c = press('2.77 enter f:dot')
    expect(c.text).toBe('2 77/100')
    press('16 g:dot', c)
    press('2.77 enter', c)
    expect(c.text).toBe('2 10/13')
    press('g:mul sqrt 8', c)
    expect(c.text).toBe('2 3/4')
    press('g:mul sqrt 9', c)
    expect(c.text).toBe('2 12/16')
    expect(c.annunciators).toContain('▲')
  })
})

describe('HP-32SII keys', () => {
  it('converts units', () => {
    expect(press('100 g:d2').x).toBe(212)
    expect(press('1 f:d1').x).toBeCloseTo(0.45359237, 10)
    expect(press('1 g:sub').x).toBeCloseTo(0.264172052358, 10)
  })

  it('takes roots, rolls up and exchanges with a variable', () => {
    expect(press('125 enter 3 f:pow').x).toBe(5)
    expect(press('1 enter 2 enter 3 enter 4 g:rdn').x).toBe(1)
    const c = press('7 sto =A 3 g:swap =A')
    expect([c.x, c.vars.A]).toEqual([7, 3])
  })

  it('counts permutations from the PROB menu', () => {
    expect(press('28 enter 4 g:exp exp').x).toBe(491400)
  })
})

describe('HP-32SII equations', () => {
  // V = π × R² × H
  const cylinder = () => press('g:sto rcl =V g:back g:sin mul rcl =R pow 2 mul rcl =H enter')

  it('keeps an equation list', () => {
    const c = cylinder()
    expect(c.text).toBe('V=π×R^2×H')
    expect(press('c', c).text).toBe('0.0000')
  })

  it('prompts for variables and stores an assignment', () => {
    const c = press('enter', cylinder())
    expect(c.text).toBe('R?0.0000')
    press('2.5 rs 8 rs', c)
    expect(c.vars.V).toBeCloseTo(157.0796, 3)
  })

  it('solves for an unknown', () => {
    const c = press('g:d7 =H', cylinder())
    press('100 rs 2 rs', c)
    expect(c.vars.H).toBeCloseTo(100 / (Math.PI * 4), 8)
    expect(c.text.startsWith('H=')).toBe(true)
  })

  it('integrates an equation', () => {
    const c = press('0 enter 3 g:sto rcl =X pow 2 enter g:d8 =X')
    expect(c.x).toBeCloseTo(9, 6)
  })

  it('runs an equation as a program line and reloads', () => {
    const c = press('g:rs')
    expect(c.programMode).toBe(false)
    press('f:rs f:add =A g:sto rcl =A mul 2 enter g:add c', c)
    expect(c.program).toEqual(['LBL A', 'EQN A × 2', 'RTN'])
    const d = Calculator32SII.restore(JSON.parse(JSON.stringify(c)))
    press('21 sto =A xeq =A', d)
    expect(d.x).toBe(42)
  })
})
