// Behaviour and examples from the HP-32S Owner's Manual.
import { describe, expect, it } from 'vitest'
import { Calculator32, KEYS, LETTERS, type Key32 } from './calculator'

/** Words are key names (a leading ^ presses shift first); numbers are keyed digit by digit; =A is letter A. */
function press(script: string, c = new Calculator32()): Calculator32 {
  for (let word of script.split(' ').filter(Boolean)) {
    if (word.startsWith('=')) {
      c.press(KEYS.find((k) => LETTERS[k] === word.slice(1))!)
      continue
    }
    if (word.startsWith('^')) {
      c.press('shift')
      word = word.slice(1)
    }
    if (/^[\d.]+$/.test(word)) for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key32)
    else c.press(word as Key32)
  }
  for (let i = 0; c.running && i < 10_000; i++) c.step()
  return c
}
/** Menu choices are the top-row keys in order. */
const [m1, m2, m3] = ['sqrt', 'exp', 'ln']

describe('HP-32S arithmetic and display', () => {
  it('works in RPN and formats with separators', () => {
    expect(press('1.25 enter 6 add').text).toBe('7.2500')
    expect(press('1200 enter 1000 mul').text).toBe('1,200,000.0000')
    expect(press(`^d3 ${m3} `, press('25')).text).toBe('1.5511E25')
  })

  it('selects display formats', () => {
    const c = press(`^e ${m2} 2`, press('1234567'))
    expect(c.text).toBe('1.23E6')
    expect(press(`^e ${m3} 2`, c).text).toBe('1.23E6')
    expect(press('^e pow', c).text).toBe('1,234,567')
  })

  it('reports errors and clears them', () => {
    const c = press('1 enter 0 div')
    expect(c.text).toBe('DIVIDE BY 0')
    expect(press('c', c).text).toBe('0.0000')
  })

  it('converts between bases', () => {
    const c = press(`^div ${m2}`, press('48879'))
    expect(c.text).toBe('BEEF')
    press(`^div ${m1}`, c)
    expect(c.x).toBe(48879)
  })

  it('does complex arithmetic', () => {
    // (1 + 2i) x (3 + 4i) = -5 + 10i
    const c = press('2 enter 1 enter 4 enter 3 ^sto mul')
    expect([c.x, c.y]).toEqual([-5, 10])
  })

  it('keeps statistics', () => {
    const c = press('4.63 enter 0 sum 4.78 enter 20 sum 6.61 enter 40 sum 7.21 enter 60 sum 7.78 enter 80 sum')
    expect(press(`^d2 ${m3} recip`, c).x).toBeCloseTo(4.456, 3)
  })

  it('stores in letter variables', () => {
    const c = press('15 sto =A 3 sto add =A rcl =A')
    expect(c.x).toBe(18)
    expect(press('^add =A', c).text).toBe('A=18.0000')
  })
})

describe('HP-32S programs', () => {
  const area = () => press(`^rs ^d4 ${m1} =A ^sqrt ^rcl mul ^d4 ${m2} c`)

  it('records and runs a labelled program', () => {
    const c = area()
    expect(c.program).toEqual(['LBL A', 'x^2', 'π', '×', 'RTN'])
    expect(press('5 xeq =A', c).text).toBe('78.5398')
  })

  it('shows lines and survives a reload', () => {
    const c = area()
    press('^xeq dot dot ^rs down down', c)
    expect(c.text).toBe('A02 x^2')
    const d = Calculator32.fromJSON(JSON.parse(JSON.stringify(c)))
    expect(press('c 2 xeq =A', d).x).toBeCloseTo(4 * Math.PI, 8)
  })

  it('counts with DSE', () => {
    const c = press(`^rs ^d4 ${m1} =B 1 sto add =C ^d5 ${m1} =D ^xeq =B rcl =C ^d4 ${m2} c`)
    press('5 sto =D 0 sto =C xeq =B', c)
    expect(c.x).toBe(5)
  })

  it('stops for INPUT and carries on', () => {
    const c = press(`^rs ^d4 ${m1} =R ^d0 =R ^sqrt ^rcl mul ^d4 ${m2} c xeq =R`)
    expect(c.text).toBe('R?0.0000')
    press('3 rs', c)
    expect(c.x).toBeCloseTo(9 * Math.PI, 8)
  })

  it('solves and integrates', () => {
    // f(X) = X squared minus 2
    const c = press(`^rs ^d4 ${m1} =F rcl =X ^sqrt 2 sub ^d4 ${m2} c ^d1 ${m1} =F`)
    press(`1 sto =X 2 ^d1 ${m2} =X`, c)
    expect(c.vars.X).toBeCloseTo(Math.SQRT2, 9)
    expect(c.text).toBe('X=1.4142')
    press(`0 enter 3 ^d1 ${m3} =X`, c)
    expect(c.x).toBeCloseTo(3, 6)
  })
})
