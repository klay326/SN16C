// Port of SN16CTests/Calculator12CTests.swift. Expected values come from closed-form arithmetic
// worked independently of the engine, not from a real calculator.
import { describe, expect, it } from 'vitest'
import { dateFromDays, days, weekday } from './calendar'
import { blankLcd, Calculator12C } from './calculator'
import { digitKey, type Key12 } from './layout'
import { round10 } from './number'

const NAMES: Record<string, Key12> = {
  n: 'n', i: 'i', PV: 'pv', PMT: 'pmt', FV: 'fv', CHS: 'chs', EEX: 'eex',
  yx: 'yx', '1/x': 'recip', '%T': 'pctT', 'D%': 'deltaPct', '%': 'pct',
  ENTER: 'enter', SST: 'sst', CLX: 'clx', 'x<>y': 'swap', R: 'rollDown',
  f: 'shiftF', g: 'shiftG', STO: 'sto', RCL: 'rcl', 'S+': 'sigma',
  '+': 'add', '-': 'subtract', '*': 'multiply', '/': 'divide', ON: 'on',
}

/** Presses keys written as a script: numbers are keyed digit by digit, other words are key names. */
function run(script: string, c: Calculator12C): void {
  for (const word of script.split(' ').filter((w) => w !== '')) {
    const key = NAMES[word]
    if (key) c.press(key)
    else for (const ch of word) c.press(ch === '.' ? 'dot' : digitKey(Number(ch)))
  }
}

function calc(script: string): Calculator12C {
  const c = new Calculator12C()
  run(script, c)
  return c
}

function close(a: number, b: number, tolerance = 1e-9): boolean {
  return Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(b))
}

describe('numbers and display', () => {
  it('rounds to ten digits', () => {
    expect(round10(0.1 + 0.2)).toBe(0.3)
    expect(round10(1 / 3)).toBe(0.3333333333)
    expect(round10(2 / 3)).toBe(0.6666666667)
    expect(round10(1e-120)).toBe(0)
  })

  it('fixes decimals with commas', () => {
    const c = calc('1234567.891 ENTER')
    expect(c.displayText).toBe('1,234,567.89')
    run('f 0', c)
    expect(c.displayText).toBe('1,234,568.')
    run('f 3', c)
    expect(c.displayText).toBe('1,234,567.891')
    run('f 9', c) // too many digits for FIX 9: shown in scientific notation
    expect(c.displayText.endsWith('06')).toBe(true)
  })

  it('rounds half up in decimal', () => {
    expect(calc('2.675 ENTER').displayText).toBe('2.68')
    expect(calc('2.675 CHS ENTER').displayText).toBe('-2.68')
    expect(calc('0.001 ENTER').displayText).toBe('1.000000-03')
  })

  it('shows keyed digits', () => {
    expect(calc('1234.5').displayText).toBe('1,234.5')
    expect(calc('0').displayText).toBe('0')
    expect(calc('.5').displayText).toBe('0.5')
    expect(calc('12 CHS').displayText).toBe('-12')
    expect(calc('1 EEX 3 ENTER').x).toBe(1000)
    expect(calc('2.5 EEX 2 CHS ENTER').x).toBe(0.025)
  })

  it('uses scientific notation for large numbers', () => {
    expect(calc('1 EEX 12 ENTER').displayText).toBe('1.000000 12')
    expect(calc('1 EEX 5 CHS ENTER').displayText).toBe('1.000000-05')
  })
})

describe('stack', () => {
  it('has four levels and lifts', () => {
    const c = calc('1 ENTER 2 ENTER 3 ENTER 4')
    expect([c.liveX, c.y, c.z, c.t]).toEqual([4, 3, 2, 1])
    const d = calc('1 ENTER 2 ENTER 3 ENTER 4 ENTER 5')
    expect([d.liveX, d.y, d.z, d.t]).toEqual([5, 4, 3, 2]) // 1 fell off the top
  })

  it('arithmetic drops the stack and duplicates T', () => {
    const c = calc('1 ENTER 2 ENTER 3 ENTER 4 + ')
    expect([c.x, c.y, c.z, c.t]).toEqual([7, 2, 1, 1])
    expect(calc('10 ENTER 4 -').x).toBe(6)
    expect(calc('10 ENTER 4 /').x).toBe(2.5)
    expect(calc('6 ENTER 7 *').x).toBe(42)
    expect(calc('5 ENTER 6 +').x).toBe(11)
  })

  it('chains calculations', () => {
    expect(calc('3 ENTER 4 + 5 ENTER 6 + *').x).toBe(77)
    expect(calc('0.1 ENTER 0.2 +').displayText).toBe('0.30')
  })

  it('swaps, rolls and recalls last X', () => {
    const c = calc('1 ENTER 2 ENTER 3 ENTER 4 x<>y')
    expect([c.x, c.y]).toEqual([3, 4])
    const r = calc('1 ENTER 2 ENTER 3 ENTER 4 R')
    expect([r.x, r.y, r.z, r.t]).toEqual([3, 2, 1, 4])
    const l = calc('7 ENTER 3 -')
    expect(l.lastX).toBe(3)
    run('g ENTER', l) // LSTx
    expect(l.x).toBe(3)
    expect(l.y).toBe(4)
  })

  it('clear X disables lift', () => {
    expect(calc('5 ENTER 6 CLX 7 +').x).toBe(12)
  })

  it('changes sign', () => {
    expect(calc('5 ENTER CHS').x).toBe(-5)
    expect(calc('5 CHS CHS ENTER').x).toBe(5)
  })
})

describe('math functions', () => {
  it('computes powers, roots, logs and factorials', () => {
    expect(calc('2 ENTER 10 yx').x).toBe(1024)
    expect(calc('4 1/x').x).toBe(0.25)
    expect(calc('16 g yx').x).toBe(4)
    expect(calc('1 g 1/x').x).toBe(2.718281828)
    expect(close(calc('2.718281828 g %T').x, 1, 1e-9)).toBe(true)
    expect(calc('5 g 3').x).toBe(120)
    expect(calc('0 g 3').x).toBe(1)
    expect(calc('12.75 CHS g %').x).toBe(-12)
    expect(close(calc('12.75 CHS g D%').x, -0.75)).toBe(true)
    expect(calc('12.75 g D%').x).toBe(0.75)
  })

  it('handles round and power edge cases', () => {
    expect(calc('2.675 f PMT').x).toBe(2.68)
    expect(calc('2 CHS ENTER 0.5 yx').error).toBe(0)
    expect(calc('0 ENTER 0 yx').error).toBe(0)
    expect(calc('2 ENTER 3 CHS yx').x).toBe(0.125)
  })

  it('clears errors on any key', () => {
    const c = calc('1 ENTER 0 /')
    expect(c.displayText).toBe('Error 0')
    c.press('d5') // clears the error and does nothing else
    expect(c.error).toBeNull()
    expect(c.displayText).toBe('0.00') // X is left as it was
    expect(calc('0 1/x').error).toBe(0)
    expect(calc('1 CHS g yx').error).toBe(0)
    expect(calc('0 g %T').error).toBe(0)
    expect(calc('1 EEX 99 ENTER 10 *').error).toBe(0)
    expect(calc('70 g 3').error).toBe(0)
  })
})

describe('percent', () => {
  it('keeps Y', () => {
    const c = calc('200 ENTER 15 %')
    expect(c.x).toBe(30)
    expect(c.y).toBe(200)
    expect(c.lastX).toBe(15)
    expect(calc('200 ENTER 15 % +').x).toBe(230)
    expect(calc('200 ENTER 15 % -').x).toBe(170)
  })

  it('percent difference and percent of total', () => {
    const c = calc('40 ENTER 50 D%')
    expect(c.x).toBe(25)
    expect(c.y).toBe(40)
    expect(calc('50 ENTER 40 D%').x).toBe(-20)
    expect(calc('50 ENTER 20 %T').x).toBe(40)
    expect(calc('0 ENTER 5 D%').error).toBe(0)
  })
})

describe('storage', () => {
  it('stores and recalls', () => {
    const c = calc('42 STO 5')
    run('CLX RCL 5', c)
    expect(c.x).toBe(42)
    run('7 STO . 3 CLX RCL . 3', c)
    expect(c.x).toBe(7)
    expect(c.registers[13]).toBe(7)
    run('RCL 5 RCL 5', c)
    expect(c.x === 42 && c.y === 42).toBe(true)
  })

  it('does storage arithmetic', () => {
    const c = calc('10 STO 1 5 STO + 1 3 STO * 1 2 STO / 1 4 STO - 1')
    expect(c.registers[1]).toBe(18.5) // ((10 + 5) × 3 ÷ 2) − 4
    run('RCL 1', c)
    expect(c.x).toBe(18.5)
    expect(calc('0 STO / 1').error).toBe(0)
  })

  it('recall lifts the stack', () => {
    const c = calc('9 STO 0 1 ENTER 2 RCL 0')
    expect([c.x, c.y, c.z]).toEqual([9, 2, 1])
  })
})

describe('time value of money', () => {
  it('payment of a mortgage', () => {
    const c = calc('360 n 8.5 g i') // 12÷ is on the i key's g legend
    expect(close(c.i, 0.7083333333)).toBe(true)
    const d = calc('360 n 8.5 g i 100000 PV')
    run('PMT', d)
    expect(d.displayText).toBe('-768.91')
    expect(close(d.x, -768.9134836, 1e-9)).toBe(true)
    run('100000 CHS PV PMT', d)
    expect(close(d.x, 768.9134836, 1e-9)).toBe(true)
  })

  it('future value of savings', () => {
    const c = calc('120 n 5 g i 100 CHS PMT')
    run('FV', c)
    expect(close(c.x, 15528.22794, 1e-9)).toBe(true)
    expect(c.displayText).toBe('15,528.23')
  })

  it('n rounds up', () => {
    const c = calc('1000 CHS PV 2000 FV 1 i')
    run('n', c)
    expect(c.x).toBe(70) // 69.66 periods rounds up to 70
  })

  it('present value and interest rate', () => {
    const c = calc('10 n 6 i 100 PMT')
    run('PV', c)
    // PV of ten 100 payments at 6%: 100 × (1 − 1.06⁻¹⁰) / 0.06 = 736.0087
    expect(close(c.x, -736.0087051, 1e-9)).toBe(true)
    const d = calc('360 n 100000 PV 768.91 CHS PMT')
    run('i', d)
    expect(close(d.x, 0.7083, 1e-3)).toBe(true)
    // Zero interest.
    const z = calc('12 n 0 i 1200 CHS PV')
    run('PMT', z)
    expect(z.x).toBe(100)
  })

  it('begin mode', () => {
    const end = calc('12 n 1 i 1000 PV')
    run('PMT', end)
    const begin = calc('g 7 12 n 1 i 1000 PV')
    run('PMT', begin)
    expect(begin.begin).toBe(true)
    expect(close(begin.x, end.x / 1.01, 1e-9)).toBe(true)
    run('g 8', begin)
    expect(begin.begin).toBe(false)
  })

  it('no solution', () => {
    expect(calc('0 n 5 i 100 PV PMT').error).toBe(5)
    expect(calc('10 n 100 PV 100 PMT i').error).toBe(5) // all payments in one direction
  })

  it('12× and 12÷', () => {
    const c = calc('30 g n')
    expect(c.n).toBe(360)
    expect(c.x).toBe(360)
    run('9 g i', c)
    expect(c.i).toBe(0.75)
  })

  it('clears financial registers', () => {
    const c = calc('360 n 5 i 100 PV')
    run('f x<>y', c)
    expect(c.n === 0 && c.i === 0 && c.pv === 0).toBe(true)
  })
})

describe('cash flows', () => {
  it('net present value and IRR', () => {
    const c = calc('1000 CHS g PV 300 g PMT 400 g PMT 500 g PMT 10 i')
    run('f PV', c)
    expect(close(c.x, -21.0368144, 1e-8)).toBe(true)
    run('f FV', c)
    expect(close(c.x, 8.896339469, 1e-8)).toBe(true)
  })

  it('repeated cash flows', () => {
    // 100 at the end of each of 3 periods, 5%.
    const c = calc('0 g PV 100 g PMT 3 g FV 5 i')
    run('f PV', c)
    expect(close(c.x, 272.3248, 1e-6)).toBe(true)
    expect(calc('100 g PMT f FV').error).toBe(7) // no negative flow: no IRR
  })
})

describe('statistics', () => {
  it('summation and mean', () => {
    const c = calc('2 ENTER 1 S+')
    expect(c.x).toBe(1) // count
    run('4 ENTER 2 S+ 5 ENTER 3 S+ 9 ENTER 4 S+', c)
    expect(c.x).toBe(4)
    expect(c.registers[2]).toBe(10) // Σx
    expect(c.registers[4]).toBe(20) // Σy
    expect(c.registers[6]).toBe(61) // Σxy = 2 + 8 + 15 + 36
    run('g 0', c) // x̄ in X, ȳ in Y
    expect(c.x === 2.5 && c.y === 5).toBe(true)
    run('g .', c) // sample standard deviations
    expect(close(c.x, 1.2909944487, 1e-9)).toBe(true)
    expect(close(c.y, 2.943920289, 1e-9)).toBe(true)
  })

  it('linear estimate', () => {
    // Points (1,2) (2,4) (3,6): y = 2x, r = 1.
    const c = calc('2 ENTER 1 S+ 4 ENTER 2 S+ 6 ENTER 3 S+')
    run('5 g 2', c)
    expect(close(c.x, 10, 1e-9)).toBe(true)
    expect(close(c.y, 1, 1e-9)).toBe(true)
  })

  it('summation removal', () => {
    const c = calc('2 ENTER 1 S+ 4 ENTER 2 S+')
    run('4 ENTER 2 g S+', c)
    expect(c.registers[1]).toBe(1)
    run('f SST', c) // CLEAR Σ
    expect(c.registers.slice(1, 7).every((v) => v === 0)).toBe(true)
    expect(calc('g 0').error).toBe(2)
  })
})

describe('amortization and depreciation', () => {
  it('amortizes the first payment', () => {
    const c = calc('360 n 8.5 g i 100000 PV PMT')
    run('1 f n', c)
    expect(c.displayText).toBe('-708.33')
    run('x<>y', c)
    expect(c.displayText).toBe('-60.58')
    run('RCL PV', c)
    expect(c.displayText).toBe('99,939.42')
  })

  it('amortizes several payments', () => {
    const c = calc('360 n 8.5 g i 100000 PV PMT')
    run('12 f n', c)
    // The interest of a year is the sum of twelve rounded monthly amounts.
    expect(c.x < -8000 && c.x > -8500).toBe(true)
    expect(close(c.x + c.y, 12 * -768.91, 1e-6)).toBe(true)
    expect(c.z).toBe(12)
  })

  it('depreciates', () => {
    // Cost 10,000, salvage 1,000, life 5 years, year 2.
    const sl = calc('5 n 10000 PV 1000 FV 2')
    run('f %T', sl)
    expect(sl.x === 1800 && sl.y === 5400).toBe(true)
    const soyd = calc('5 n 10000 PV 1000 FV 2')
    run('f D%', soyd)
    expect(soyd.x === 2400 && soyd.y === 3600).toBe(true)
    const db = calc('5 n 200 i 10000 PV 1000 FV 2')
    run('f %', db)
    expect(db.x === 2400 && db.y === 2600).toBe(true)
  })
})

describe('dates, bonds, simple interest', () => {
  it('days between dates', () => {
    const c = calc('1.012000 ENTER 1.012001 g EEX')
    expect(c.x).toBe(366) // 2000 was a leap year
    expect(c.y).toBe(360) // on a 30/360 basis
    expect(calc('12.312000 ENTER 1.012001 g EEX').x).toBe(1)
    expect(calc('2.302000 ENTER 3.012000 g EEX').error).toBe(8) // no such date
  })

  it('date arithmetic and weekday', () => {
    const c = calc('11.252004 ENTER 90 g CHS')
    expect(close(c.x, 2.232005)).toBe(true)
    expect(c.dateWeekday).toBe(3) // Wednesday
    expect(c.displayText.endsWith('3')).toBe(true)
    const d = calc('g 4 25.112004 ENTER 90 g CHS') // day first
    expect(close(d.x, 23.022005)).toBe(true)
    expect(d.dayFirst).toBe(true)
    const m = calc('g 4 g 5')
    expect(m.dayFirst).toBe(false)
    m.press('d1')
    expect(m.dateWeekday).toBeNull()
  })

  it('calendar round trip', () => {
    for (let n = -100_000; n <= 700_000; n += 9_973) expect(days(dateFromDays(n))).toBe(n)
    expect(weekday(days({ year: 2004, month: 12, day: 25 }))).toBe(6)
  })

  it('bond price and yield', () => {
    const par = calc('5 i 5 PMT 1.012020 ENTER 1.012025 f yx')
    expect(close(par.x, 100, 1e-8)).toBe(true)
    expect(par.y).toBe(0)
    const discount = calc('6 i 5 PMT 1.012020 ENTER 1.012025 f yx')
    expect(close(discount.x, 95.73489858, 1e-8)).toBe(true)
    const ytm = calc('95.73489858 PV 5 PMT 1.012020 ENTER 1.012025 f 1/x')
    expect(close(ytm.x, 6, 1e-6)).toBe(true)
  })

  it('simple interest', () => {
    const c = calc('60 n 7 i 450 CHS PV f i')
    expect(close(c.x, 5.25)).toBe(true)
    expect(c.y).toBe(450)
    expect(close(c.z, 5.178082192)).toBe(true)
  })
})

describe('prefix and power', () => {
  it('prefix keys and annunciators', () => {
    const c = new Calculator12C()
    c.press('shiftF')
    expect(c.lcd.f && !c.lcd.g).toBe(true)
    c.press('shiftG')
    expect(!c.lcd.f && c.lcd.g).toBe(true)
    c.press('d5') // g 5 is not assigned: ignored, and the prefix is cleared
    expect(c.lcd.g).toBe(false)
  })

  it('ON key blanks the display', () => {
    const c = calc('5 ENTER')
    c.press('on')
    expect(c.lcd).toEqual(blankLcd())
    c.press('on')
    expect(c.x).toBe(5)
  })

  it('state round-trips through JSON', () => {
    const c = calc('360 n 8.5 g i 100000 PV PMT 42 STO 3 0 g PV 5 g PMT')
    const back = Calculator12C.fromJSON(JSON.parse(JSON.stringify(c)) as Record<string, unknown>)
    expect(back.toJSON()).toEqual(c.toJSON())
  })
})

// Examples and rules from the HP 12C user's guide.
describe("user's guide behaviour", () => {
  it('stores a calculated value in a financial register', () => {
    expect(calc('100000 ENTER 2 / PV').pv).toBe(50000)
    expect(calc('30 ENTER 12 * n').n).toBe(360)
    const c = calc('8.5 ENTER 12 / i 360 n 100000 PV PMT')
    expect(c.displayText).toBe('-768.91')
    run('RCL PV FV', c) // a recalled value is stored, not computed
    expect(c.fv).toBe(100000)
  })

  it('weighted mean', () => {
    expect(calc('1.16 ENTER 15 S+ 1.24 ENTER 7 S+ 1.2 ENTER 10 S+ 1.18 ENTER 17 S+ g 6').displayText).toBe('1.19')
  })

  it('simple interest leaves the principal in Y', () => {
    const c = calc('60 n 7 i 450 CHS PV f i')
    expect(c.displayText).toBe('5.25')
    run('+', c)
    expect(c.displayText).toBe('455.25')
    const d = calc('60 n 7 i 450 CHS PV f i R x<>y')
    expect(d.displayText).toBe('5.18')
    run('+', d)
    expect(d.displayText).toBe('455.18')
  })

  it('prices a treasury bond on actual days', () => {
    const c = calc('8.25 i 6.75 PMT 4.282004 ENTER 6.042018 f yx')
    expect(c.displayText).toBe('87.62')
    run('+', c)
    expect(c.displayText).toBe('90.31')
  })

  it('odd period', () => {
    const c = calc('STO EEX 16 ENTER 30 / 36 + n 15 g i 4500 PV PMT')
    expect(c.compoundOdd).toBe(true)
    expect(c.displayText).toBe('-157.03')
  })

  it('keeps the financial registers up to date', () => {
    expect(calc('360 n 8.5 g i 100000 PV PMT 0 n 12 f n RCL n').x).toBe(12)
    expect(calc('100 CHS g PV 121 g PMT 10 i f PV').pv).toBe(10)
    expect(calc('100 CHS g PV 110 g PMT f FV').i).toBe(10)
    const c = calc('100 CHS g PV 500 g PMT 1000 CHS g PV 1100 g PMT 10 i f PV')
    expect([c.x, c.n]).toEqual([0, 1])
  })

  it('rounds n down when the fraction is under 0.005', () => {
    expect(calc('8.5 g i 100000 PV 768.91348 CHS PMT n').x).toBe(360)
    expect(calc('8.5 g i 100000 PV 768.91 CHS PMT n').x).toBe(361)
  })

  it('estimates x from y', () => {
    expect(calc('2 ENTER 1 S+ 4 ENTER 2 S+ 10 g 1').x).toBe(5)
  })
})
