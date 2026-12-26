// Worked examples from the HP-35 Operating Manual.
import { describe, expect, it } from 'vitest'
import { Calculator35, type Key35 } from './calculator'

const NAMES: Record<string, Key35> = {
  '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', 'x^y': 'pow', 'x<>y': 'swap', R: 'roll',
  '1/x': 'recip', sqrt: 'sqrt', log: 'log', ln: 'ln', 'e^x': 'exp', sin: 'sin', cos: 'cos',
  tan: 'tan', arc: 'arc', ENTER: 'enter', CHS: 'chs', EEX: 'eex', CLX: 'clx', CLR: 'clr',
  STO: 'sto', RCL: 'rcl', PI: 'pi',
}

function run(script: string, c = new Calculator35()): Calculator35 {
  for (const word of script.split(' ').filter(Boolean)) {
    const key = NAMES[word]
    if (key) c.press(key)
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key35)
  }
  return c
}

const shows = (script: string) => run(script).displayText

describe('arithmetic and the stack', () => {
  it('chains, sums of products and products of sums', () => {
    expect(shows('2 ENTER 3 + 4 / 5 + 6 *')).toBe('37.5')
    expect(shows('12 ENTER 1.58 * 8 ENTER 2.67 * + 16 ENTER .54 * +')).toBe('48.96')
    expect(shows('7 ENTER 3 + 5 ENTER 11 + * 13 ENTER 17 + *')).toBe('4800.')
    expect(shows('3 ENTER 4 * 5 ENTER 6 * +')).toBe('42.')
  })

  it('doubles and squares after ENTER', () => {
    expect(shows('3 ENTER +')).toBe('6.')
    expect(shows('3 ENTER *')).toBe('9.')
  })

  it('rolls down, swaps and drops with T copied', () => {
    const c = run('1 ENTER 2 ENTER 3 ENTER 4')
    expect([c.x, c.y, c.z, c.t]).toEqual([4, 3, 2, 1])
    run('R R R R', c)
    expect(c.x).toBe(4)
    run('+', c)
    expect([c.x, c.y, c.z, c.t]).toEqual([7, 2, 1, 1])
  })

  it('keeps a constant in memory', () => {
    const c = run('1 ENTER 3 + 5 + 7 + 9 + STO')
    expect(c.displayText).toBe('25.')
    expect(run('7 RCL /', c).displayText).toBe('.28')
    expect(run('9 RCL /', c).displayText).toBe('.36')
  })
})

describe('functions', () => {
  it('square root, reciprocal and hypotenuse', () => {
    expect(shows('49 sqrt')).toBe('7.')
    expect(shows('25 1/x')).toBe('.04')
    expect(shows('3 ENTER * 4 ENTER * + sqrt')).toBe('5.')
    expect(shows('3 ENTER * PI *')).toBe('28.27433389')
  })

  it('powers take the displayed number as the base', () => {
    expect(shows('17 ENTER 1.05 x^y')).toBe('2.292018318') // the manual's firmware shows …319, within its stated tolerance
  })

  it('logarithms and the altimeter example', () => {
    expect(shows('5 ln')).toBe('1.609437912')
    expect(shows('25000 ENTER 30 ENTER 9.4 / ln *')).toBe('29012.1923') // manual: 29012.19233
  })

  it('trigonometry in degrees', () => {
    expect(shows('30.5 sin')).toBe('.507538363') // manual: .5075383628
    expect(shows('.3 arc sin')).toBe('17.45760312')
    expect(shows('.7 CHS arc cos')).toBe('134.427004')
    expect(shows('10.2 arc tan')).toBe('84.40066066') // manual: 84.40066068
    expect(shows('90 cos')).toBe('0.')
  })

  it('converts degrees, minutes and seconds', () => {
    expect(shows('35 ENTER 17 ENTER 60 / + 47 ENTER 60 ENTER * / +')).toBe('35.29638889')
  })
})

describe('entry and display', () => {
  it('uses scientific notation outside .01 to 10,000,000,000', () => {
    expect(shows('987654 ENTER *')).toBe('9.754604237 11')
    expect(shows('987654 ENTER * 1/x')).toBe('1.025156916 -12')
  })

  it('enters powers of ten', () => {
    expect(shows('15.6 EEX 12')).toBe('15.6 12')
    expect(shows('EEX 6')).toBe('1. 06')
    expect(shows('9.109 EEX CHS 31 ENTER')).toBe('9.109 -31')
  })

  it('takes CHS before or after the number', () => {
    expect(shows('CLX CHS 3 ENTER CHS 4 *')).toBe('12.')
    expect(shows('3 CHS ENTER 4 CHS * 5 CHS * 6 CHS *')).toBe('360.')
  })

  it('blinks on an improper calculation until CLx', () => {
    const c = run('5 ENTER 0 /')
    expect(c.display.blinking).toBe(true)
    run('7', c)
    expect(c.display.blinking).toBe(true)
    run('CLX', c)
    expect(c.display.blinking).toBe(false)
  })

  it('clamps overflow and drops underflow', () => {
    expect(shows('EEX 99 ENTER *')).toBe('9.999999999 99')
    expect(shows('EEX CHS 99 ENTER *')).toBe('0.')
  })
})
