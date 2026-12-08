// Port of KA41Tests/Calculator41ExtraTests.swift: Time module, CATALOG and ASN.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Calculator41 } from './calculator'
import { idForPlain } from './layout'
import { clock41 } from './modules'
import { keys } from './testkit'
import { instr, label } from './types'

beforeEach(() => {
  const fixed = new Date(2026, 11, 8, 21, 5, 30) // local time, like the Swift test
  clock41.now = () => fixed
})
afterEach(() => {
  clock41.now = () => new Date()
})

const cx = () => new Calculator41('cx41')
const cv = () => new Calculator41('cv41')

describe('Time module', () => {
  it('testTimeAndDate', () => {
    const c = cx()
    c.execute('TIME')
    expect(c.x).toBe(21.053)
    c.execute('DATE')
    expect(c.x).toBe(12.082026)
    c.execute('DMY')
    c.execute('DATE')
    expect(c.x).toBe(8.122026)
    c.execute('MDY')
    expect(c.flags[31]).toBe(false)
  })

  it('testDayOfWeekAndDateArithmetic', () => {
    const c = cx()
    c.x = 12.082026
    c.execute('DOW')
    expect(c.x).toBe(2) // Tuesday
    c.y = 12.312026; c.x = 1
    c.execute('DATE+')
    expect(c.x).toBe(1.012027)
    c.y = 1.012026; c.x = 1.012027
    c.execute('DDAYS')
    expect(c.x).toBe(365)
    c.y = 3.012024; c.x = 3.012025 // across a leap day
    c.execute('DDAYS')
    expect(c.x).toBe(365)
    c.x = 2.302026
    expect(() => c.execute('DOW')).toThrow() // no 30 February
  })

  it('testAlphaDateAndTime', () => {
    const c = cx()
    c.x = 12.082026
    c.execute('ADATE')
    expect(c.alpha).toBe('12/08/2026')
    c.alpha = ''
    c.x = 21.053
    c.execute('ATIME')
    expect(c.alpha).toBe('9:05:30 PM')
    c.alpha = ''
    c.execute('ATIME24')
    expect(c.alpha).toBe('21:05:30')
  })

  it('testTimeIsBuiltIntoTheCXOnly', () => {
    const c = cv()
    expect(() => c.execute('TIME')).toThrow()
    c.modules.push('Time')
    expect(() => c.execute('TIME')).not.toThrow()
  })
})

describe('CATALOG', () => {
  it('testCatalogOneListsLabelsAndRunsOne', () => {
    const c = cv()
    c.program = [
      instr('LBL', label('ONE')), instr('#', null, '1'), instr('RTN'), instr('END'),
      instr('LBL', label('TWO')), instr('#', null, '2'), instr('RTN'), instr('END'),
      instr('LBL', label('05')),
    ]
    keys(c, 'CATALOG', '1')
    expect(c.displayText).toBe('"ONE')
    keys(c, 'SST')
    expect(c.displayText).toBe('"TWO')
    keys(c, 'R/S')
    expect(c.catalog).toBeNull()
    c.runToEnd()
    expect(c.x).toBe(2)
    keys(c, 'CATALOG', '1', 'SST', 'SST')
    expect(c.displayText).toBe('END OF CAT')
  })

  it('testCatalogTwoAndThreeAndExit', () => {
    const c = cx()
    keys(c, 'CATALOG', '2')
    expect(c.displayText).toBe('ADATE')
    keys(c, '←')
    expect(c.catalog).toBeNull()
    keys(c, 'CATALOG', '3')
    expect(c.catalogItems(3)).toContain('SQRT')
    keys(c, '←', 'CATALOG', '4')
    expect(c.displayText).toBe('NONEXISTENT')
  })

  it('testCatalogRunsAFunction', () => {
    const c = cx()
    c.alpha = 'XYZ'
    keys(c, 'CATALOG', '2', 'R/S') // first entry is ADATE: needs a valid date in X
    expect(c.catalog).toBeNull()
  })
})

describe('ASN', () => {
  it('testAsnAssignsAFunctionToAKeyInUserMode', () => {
    const c = cv()
    keys(c, 'ASN', 'alpha', '@S', '@Q', '@R', '@T', 'alpha')
    expect(c.displayText).toBe('ASN SQRT')
    c.pressKey('7-4') // R/S key
    expect(c.assignments['7-4']).toBe('SQRT')
    expect(c.assigning).toBeNull()
    keys(c, '16', 'user')
    c.pressKey('7-4')
    expect(c.x).toBe(4)
  })

  it('testAsnToShiftedPositionAndLabelTarget', () => {
    const c = cv()
    c.program = [instr('LBL', label('SUM')), instr('#', null, '99'), instr('RTN')]
    keys(c, 'ASN', 'alpha', '@S', '@U', '@M', 'alpha')
    c.pressKey(idForPlain('SHIFT')!)
    c.pressKey('7-2') // shifted 0 key
    expect(c.assignments['s7-2']).toBe('SUM')
    keys(c, 'user')
    c.pressKey(idForPlain('SHIFT')!)
    c.pressKey('7-2')
    c.runToEnd()
    expect(c.x).toBe(99)
  })

  it('testAsnIsNotProgrammable', () => {
    const c = cv()
    c.prgm = true
    keys(c, 'ASN', 'alpha', '@A', 'alpha')
    expect(c.program).toEqual([])
    expect(c.assigning).toBeNull()
  })
})
