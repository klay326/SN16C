// Port of KA41Tests/Calculator41Tests.swift. Expected values here are worked out by hand or from
// well-known constants; none is checked against real hardware or the handbook yet.

import { describe, expect, it } from 'vitest'
import { Calculator41, r10 } from './calculator'
import { BY_ID, idForPlain, KEYS } from './layout'
import { calc, keys } from './testkit'
import { Err41, instr, label, lcdCells, lcdText, MODEL_INFO, reg, reg41, st } from './types'

const kind = (f: () => void): string | undefined => {
  try {
    f()
  } catch (e) {
    return e instanceof Err41 ? e.kind : 'other'
  }
  return undefined
}

describe('stack and arithmetic', () => {
  it('testAddAndDisplay', () => {
    const c = calc()
    keys(c, '2', 'ENTER↑', '3', '+')
    expect(c.x).toBe(5)
    expect(c.displayText).toBe('5.0000')
  })

  it('testDivideAndLastX', () => {
    const c = calc()
    keys(c, '1', 'ENTER↑', '3', '÷')
    expect(c.displayText).toBe('0.3333')
    keys(c, 'LASTX')
    expect(c.x).toBe(3)
    expect(c.y).toBe(r10(1 / 3))
  })

  it('testStackLiftAndRoll', () => {
    const c = calc()
    keys(c, '1', 'ENTER↑', '2', 'ENTER↑', '3', 'ENTER↑', '4')
    expect([c.x, c.y, c.z, c.t]).toEqual([4, 3, 2, 1])
    keys(c, 'RDN')
    expect([c.x, c.y, c.z, c.t]).toEqual([3, 2, 1, 4])
    keys(c, 'X<>Y')
    expect([c.x, c.y]).toEqual([2, 3])
  })

  it('testEnterDisablesLiftAndClxToo', () => {
    const c = calc()
    keys(c, '5', 'ENTER↑', '7')
    expect([c.x, c.y]).toEqual([7, 5])
    keys(c, 'ENTER↑', '9')
    expect([c.x, c.y, c.z]).toEqual([9, 7, 5])
  })

  it('testChsAndEex', () => {
    const c = calc()
    keys(c, '1', '2', 'CHS')
    expect(c.x).toBe(-12)
    keys(c, 'ENTER↑', '1.5', 'EEX', '3')
    expect(c.x).toBe(1500)
    keys(c, 'CHS')
    expect(c.x).toBe(1.5e-3)
  })

  it('testBackspaceWhileTyping', () => {
    const c = calc()
    keys(c, '1', '2', '3', '←')
    expect(c.x).toBe(12)
    keys(c, '←', '←')
    expect(c.x).toBe(0)
  })

  it('testPercentKeepsY', () => {
    const c = calc()
    keys(c, '200', 'ENTER↑', '15', '%')
    expect(c.x).toBe(30)
    expect(c.y).toBe(200)
    keys(c, 'RDN')
    keys(c, '100', 'ENTER↑', '125', '%CH')
    expect(c.x).toBe(25)
  })

  it('testPowerRootsAndLogs', () => {
    const c = calc()
    keys(c, '2', 'ENTER↑', '10', 'Y^X')
    expect(c.x).toBe(1024)
    keys(c, 'SQRT')
    expect(c.x).toBe(32)
    keys(c, 'LOG')
    expect(c.x).toBe(r10(Math.log10(32)))
    keys(c, '1', 'E^X')
    expect(c.x).toBe(2.718281828)
  })

  it('testFactorialAndMod', () => {
    const c = calc()
    c.x = 10
    c.execute('FACT')
    expect(c.x).toBe(3628800)
    c.y = 17; c.x = 5
    c.execute('MOD')
    expect(c.x).toBe(2)
    c.y = -7; c.x = 3
    c.execute('MOD')
    expect(c.x).toBe(2)
  })

  it('testErrorsShowMessages', () => {
    const c = calc()
    keys(c, '1', 'ENTER↑', '0', '÷')
    expect(c.displayText).toBe('DATA ERROR')
    keys(c, '←')
    expect(c.message).toBeNull()
    keys(c, '1', 'CHS', 'SQRT')
    expect(c.displayText).toBe('DATA ERROR')
  })

  it('testRangeError', () => {
    const c = calc()
    keys(c, '1', 'EEX', '9', '9', 'ENTER↑', '10', '×')
    expect(c.displayText).toBe('OUT OF RANGE')
  })
})

describe('trigonometry', () => {
  it('testTrigInDegrees', () => {
    const c = calc()
    keys(c, '30', 'SIN')
    expect(c.x).toBe(0.5)
    keys(c, '60', 'COS')
    expect(c.x).toBe(0.5)
    keys(c, '1', 'ATAN')
    expect(c.x).toBe(45)
    keys(c, '1', 'ASIN')
    expect(c.x).toBe(90)
  })

  it('testTrigInRadiansAndGrads', () => {
    const c = calc()
    c.execute('RAD')
    c.x = r10(Math.PI / 2)
    c.execute('SIN')
    expect(c.x).toBe(1)
    c.execute('GRAD')
    c.x = 100
    c.execute('SIN')
    expect(c.x).toBe(1)
    expect(c.lcd.grad).toBe(true)
  })

  it('testTan90IsAnError', () => {
    const c = calc()
    c.x = 90
    expect(() => c.execute('TAN')).toThrow()
  })

  it('testPolarRectangular', () => {
    const c = calc()
    c.y = 45; c.x = 10 // angle 45, radius 10
    c.execute('P-R')
    expect(c.x).toBe(7.071067812)
    expect(c.y).toBe(7.071067812)
    c.execute('R-P')
    expect(c.x).toBe(10)
    expect(c.y).toBe(45)
  })

  it('testHoursMinutesSeconds', () => {
    const c = calc()
    c.x = 1.5
    c.execute('HMS')
    expect(c.x).toBe(1.3)
    c.execute('HR')
    expect(c.x).toBe(1.5)
    c.y = 1.45; c.x = 0.30 // 1h45m + 0h30m
    c.execute('HMS+')
    expect(c.x).toBe(2.15)
  })
})

describe('display formats', () => {
  const f = Calculator41.format
  it('testFixFormat', () => {
    expect(f(1234567.891, 'fix', 2)).toBe('1,234,567.89')
    expect(f(0.00001, 'fix', 4)).toBe('0.0000')
    expect(f(-0.5, 'fix', 4)).toBe('-0.5000')
    expect(f(9.99999, 'fix', 2)).toBe('10.00')
    expect(f(0, 'fix', 2)).toBe('0.00')
    expect(f(0.5, 'fix', 0)).toBe('1.')
    expect(f(0.99996, 'fix', 4)).toBe('1.0000')
    expect(f(-0.00001, 'fix', 4)).toBe('0.0000')
    expect(f(1234.5, 'fix', 4, false)).toBe('1234.5000')
  })

  it('testFixFallsBackToScientific', () => {
    expect(f(1.23456789e12, 'fix', 4)).toBe('1.2346 12')
  })

  it('testSciAndEngFormats', () => {
    expect(f(12345, 'sci', 4)).toBe('1.2345 04')
    expect(f(0.000123456, 'sci', 3)).toBe('1.235-04')
    expect(f(12345, 'eng', 2)).toBe('12.3 03')
    expect(f(0.000123456, 'eng', 3)).toBe('123.5-06')
    expect(f(-5, 'sci', 2)).toBe('-5.00 00')
    expect(f(99999, 'sci', 2)).toBe('1.00 05')
  })

  it('testFormatKeysChangeDisplay', () => {
    const c = calc()
    keys(c, 'FIX', '2', '3.14159')
    expect(c.displayText).toBe('3.14159_')
    keys(c, 'ENTER↑')
    expect(c.displayText).toBe('3.14')
    keys(c, 'SCI', '3')
    expect(c.displayText).toBe('3.142 00')
    keys(c, 'ENG', '1')
    expect(c.displayText).toBe('3.1 00')
  })

  it('testRoundUsesDisplay', () => {
    const c = calc()
    c.execute('FIX', reg(2))
    c.x = 2.345678
    c.execute('RND')
    expect(c.x).toBe(2.35)
  })

  it('testEntryShowsCursorAndExponent', () => {
    const c = calc()
    keys(c, '1', '2', '·', '5')
    expect(c.displayText).toBe('12.5_')
    keys(c, 'EEX', '3', 'CHS')
    expect(c.displayText).toBe('12.5-03_')
  })

  it('exact decimal ties round half to even like printf (r10)', () => {
    expect(r10(12345678905)).toBe(12345678900)
    expect(r10(12345678915)).toBe(12345678920)
  })
})

describe('registers, flags, statistics', () => {
  it('testStoRclAndRegisterArithmetic', () => {
    const c = calc()
    keys(c, '42', 'STO', '05', '←', '←', 'RCL', '05')
    expect(c.x).toBe(42)
    keys(c, '8', 'STO', '+', '05')
    expect(c.regs[5]!.n).toBe(50)
    keys(c, '2', 'STO', '÷', '05')
    expect(c.regs[5]!.n).toBe(25)
    keys(c, 'RCL', '99')
    expect(c.displayText).toBe('NONEXISTENT')
  })

  it('testIndirectAndStackRegisters', () => {
    const c = calc()
    keys(c, '7', 'STO', '10')
    keys(c, '3', 'STO', '11') // R11 = 3
    keys(c, 'RCL', '·', '11') // RCL IND 11 → R03
    expect(c.x).toBe(0)
    keys(c, '9', 'STO', '03', 'RCL', '·', '11')
    expect(c.x).toBe(9)
    keys(c, '5', 'ENTER↑', '6', 'STO', '·', '·', '@Y')
    expect(c.y).toBe(6)
  })

  it('testSizeAndNoRoom', () => {
    const c = calc('c41')
    c.execute('SIZE', reg(30))
    expect(c.regs.length).toBe(30)
    expect(kind(() => c.execute('SIZE', reg(100)))).toBe('noRoom')
    const cv = calc('cv41')
    expect(() => cv.execute('SIZE', reg(300))).not.toThrow()
  })

  it('testFlags', () => {
    const c = calc()
    keys(c, 'SF', '03')
    expect(c.flags[3]).toBe(true)
    expect(c.lcd.flags[3]).toBe(true)
    keys(c, 'FS?', '03')
    expect(c.displayText).toBe('YES')
    keys(c, '←', 'CF', '03', 'FS?', '03')
    expect(c.displayText).toBe('NO')
  })

  it('testStatistics', () => {
    const c = calc()
    // Points (x, y): (1,2) (2,4) (3,5) (4,4) (5,5)
    for (const [px, py] of [[1, 2], [2, 4], [3, 5], [4, 4], [5, 5]] as const) {
      c.y = py; c.x = px
      c.execute('Σ+')
    }
    expect(c.x).toBe(5) // n
    c.execute('MEAN')
    expect(c.x).toBe(3)
    expect(c.y).toBe(4)
    c.execute('SDEV')
    expect(c.x).toBe(1.58113883) // sqrt(2.5)
    expect(c.y).toBe(1.224744871) // sqrt(1.5)
    c.y = 5; c.x = 5
    c.execute('Σ-')
    expect(c.regs[11 + 5]!.n).toBe(4)
  })

  it('testIsgAndDse', () => {
    const c = calc()
    c.regs[1] = reg41(1.003) // counter 1, final 3
    const skips: boolean[] = []
    for (let i = 0; i < 3; i++) {
      c.execute('ISG', reg(1))
      skips.push(c.testResult === false)
    }
    expect(skips).toEqual([false, false, true])
    expect(c.regs[1]!.n).toBe(4.003)
    c.regs[2] = reg41(3.001)
    c.execute('DSE', reg(2))
    c.execute('DSE', reg(2))
    c.execute('DSE', reg(2))
    expect(c.testResult).toBe(false) // 0 <= 1: skip
  })

  it('testTests', () => {
    const c = calc()
    keys(c, '5', 'ENTER↑', '5', 'X=Y?')
    expect(c.displayText).toBe('YES')
    keys(c, '←', '6', 'X≤Y?')
    expect(c.displayText).toBe('NO')
  })
})

describe('alpha', () => {
  it('testAlphaTypingAndRegisters', () => {
    const c = calc()
    keys(c, 'alpha', '@H', '@I')
    expect(c.alpha).toBe('HI')
    expect(c.displayText).toBe('HI_')
    keys(c, 'alpha')
    expect(c.alphaMode).toBe(false)
  })

  it('testAstoArclThroughFunctions', () => {
    const c = calc()
    c.alpha = 'ABCDEFGHI'
    c.execute('ASTO', reg(4))
    expect(c.regs[4]!.s).toBe('ABCDEF')
    c.execute('CLA')
    c.execute('ARCL', reg(4))
    expect(c.alpha).toBe('ABCDEF')
    c.x = 2.5
    c.execute('ARCL', st('X'))
    expect(c.alpha).toBe('ABCDEF2.5000')
    expect(kind(() => c.execute('RCL', reg(4)))).toBe('alphaData')
  })

  it('testShiftedStoRclInAlphaGiveAstoArcl', () => {
    const c = calc()
    c.alpha = 'XYZ'
    c.alphaMode = true
    keys(c, 'LBL', '07') // shifted STO in ALPHA mode is ASTO
    expect(c.regs[7]!.s).toBe('XYZ')
    c.alpha = ''
    keys(c, 'GTO', '07')
    expect(c.alpha).toBe('XYZ')
  })
})

describe('layout', () => {
  it('testLayoutHas35UniqueKeys', () => {
    expect(KEYS.length).toBe(35)
    expect(new Set(KEYS.map((k) => k.id)).size).toBe(35)
    expect(KEYS.filter((k) => k.col < 0 || k.col > 4 || k.row > 7).length).toBe(0)
    expect(BY_ID.size).toBe(35)
  })

  it('testEveryKeyFunctionIsKnown', () => {
    const c = calc()
    const special = new Set(['SHIFT', 'ENTER↑', 'ASN', 'CATALOG', 'CHS', 'EEX', '←', 'R/S', 'SST', 'BST', '·', 'RTN'])
    for (const key of KEYS) {
      for (const name of [key.plain, key.shifted]) {
        if (name === null) continue
        const isDigit = [...name].length === 1 && /\d/.test(name)
        expect(isDigit || special.has(name) || c.knows(name), `${name} on ${key.id} is not a function`).toBe(true)
      }
    }
    expect(idForPlain('SHIFT')).toBe('2-0')
  })
})

describe('display cells', () => {
  it('testCellsAttachPunctuation', () => {
    const cells = lcdCells('1,234.5000')
    expect(cells.length).toBe(8)
    expect(cells[0]!.tail).toBe(',')
    expect(cells[3]!.tail).toBe('.')
    expect(lcdCells('DATA ERROR').length).toBe(10)
    expect(lcdText(lcdCells('1,234.5000'))).toBe('1,234.5000')
  })

  it('testLongMessageIsCutToTwelve', () => {
    expect(lcdCells('THIS IS A VERY LONG LINE').length).toBe(12)
  })
})

describe('modules', () => {
  it('testMathModuleNeedsPluggingIn', () => {
    const c = calc()
    c.x = 1
    expect(kind(() => c.execute('SINH'))).toBe('nonexistent')
    c.modules.push('Math')
    c.execute('SINH')
    expect(c.x).toBe(1.175201194)
    c.execute('ASINH')
    expect(c.x).toBe(1)
  })

  it('testExtendedFunctionsAreBuiltIntoTheCXOnly', () => {
    const cx = calc('cx41')
    cx.alpha = 'ABC'
    cx.execute('ALENG')
    expect(cx.x).toBe(3)
    cx.execute('ATOX')
    expect(cx.x).toBe(65)
    expect(cx.alpha).toBe('BC')
    const cv = calc('cv41')
    expect(() => cv.execute('ALENG')).toThrow()
  })

  it('testModelsHaveRightMemory', () => {
    expect(MODEL_INFO.c41.totalRegisters).toBe(64)
    expect(MODEL_INFO.cv41.totalRegisters).toBe(319)
    expect(MODEL_INFO.cx41.totalRegisters).toBe(319)
    expect(calc('cx41').modules).toEqual(['Extended Functions', 'Time'])
  })

  it('testStateSurvivesEncoding', () => {
    const c = calc()
    keys(c, '5', 'ENTER↑', '6', 'STO', '03')
    c.program = [instr('LBL', label('A')), instr('#', null, '1.5'), instr('RTN')]
    const back = Calculator41.fromJSON(JSON.parse(JSON.stringify(c)))
    expect(back).toEqual(c)
  })
})
