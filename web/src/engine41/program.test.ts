// Port of KA41Tests/Calculator41ProgramTests.swift.

import { describe, expect, it } from 'vitest'
import { Calculator41 } from './calculator'
import { idForPlain } from './layout'
import { keys } from './testkit'
import { instr, label, reg, Err41 } from './types'

const cv = () => new Calculator41('cv41')

function run(lines: ReturnType<typeof instr>[], from: string | null = null): Calculator41 {
  const c = cv()
  c.program = lines
  if (from !== null) {
    c.returns = []
    c.pc = c.findLabel(from)! + 1
  }
  c.running = true
  c.runToEnd()
  return c
}

const errKind = (f: () => void) => {
  try { f() } catch (e) { return e instanceof Err41 ? e.kind : 'other' }
  return undefined
}

describe('keystroke programming', () => {
  it('testKeyedProgramComputesPowerOfTwo', () => {
    const c = cv()
    keys(c, 'prgm')
    keys(c, 'LBL', 'alpha', '@P', '@O', '@W', 'alpha')
    keys(c, '1.010', 'STO', '00', '1', 'STO', '01')
    keys(c, 'LBL', '01', '2', 'STO', '×', '01', 'ISG', '00', 'GTO', '01', 'RCL', '01', 'RTN')
    keys(c, 'prgm')
    expect(c.program.length).toBe(12)
    expect(c.program[0]).toEqual(instr('LBL', label('POW')))
    expect(c.program[1]).toEqual(instr('#', null, '1.010'))
    expect(c.program[7]).toEqual(instr('ST*', reg(1)))
    keys(c, 'XEQ', 'alpha', '@P', '@O', '@W', 'alpha')
    expect(c.running).toBe(true)
    c.runToEnd()
    expect(c.running).toBe(false)
    expect(c.x).toBe(1024)
  })

  it('testProgramListingInPrgmMode', () => {
    const c = cv()
    keys(c, 'prgm')
    expect(c.displayText.startsWith('00 REG')).toBe(true)
    keys(c, '7', 'ENTER↑', 'FIX', '2', 'STO', '·', '12')
    expect(c.displayText).toBe('04 STO IND 12')
    keys(c, 'BST')
    expect(c.displayText).toBe('03 FIX 2')
    keys(c, 'BST')
    expect(c.displayText).toBe('02 ENTER↑')
    keys(c, 'SST')
    expect(c.displayText).toBe('03 FIX 2')
    keys(c, '←') // deletes the line shown
    expect(c.program.length).toBe(3)
    expect(c.displayText).toBe('02 ENTER↑')
  })

  it('testNumberLineIsTypedUntilAnotherKey', () => {
    const c = cv()
    keys(c, 'prgm', '1', '2', '·', '5')
    expect(c.displayText).toBe('12.5_')
    expect(c.program).toEqual([])
    keys(c, 'ENTER↑')
    expect(c.program).toEqual([instr('#', null, '12.5'), instr('ENTER↑')])
  })

  it('testAlphaTextLine', () => {
    const c = cv()
    keys(c, 'prgm', 'alpha', '@H', '@I', 'alpha')
    expect(c.program).toEqual([instr('"', null, 'HI')])
    expect(c.alphaMode).toBe(false)
    expect(c.displayText).toBe('01 "HI')
  })

  it('testGotoLineNumber', () => {
    const c = cv()
    c.program = [instr('#', null, '1'), instr('#', null, '2'), instr('#', null, '3'), instr('RTN')]
    keys(c, 'GTO', '·', '0', '0', '2')
    expect(c.pc).toBe(2)
    keys(c, 'GTO', '·', '·')
    expect(c.pc).toBe(4)
  })

  it('testMissingLabelIsNonexistent', () => {
    const c = cv()
    keys(c, 'XEQ', '07')
    expect(c.displayText).toBe('NONEXISTENT')
    expect(c.running).toBe(false)
  })
})

describe('execution', () => {
  it('testSumOfOneToTenWithIsg', () => {
    const c = run(
      [
        instr('LBL', label('A')),
        instr('#', null, '1.010'), instr('STO', reg(0)),
        instr('#', null, '0'), instr('STO', reg(1)),
        instr('LBL', label('01')),
        instr('RCL', reg(0)), instr('INT'), instr('ST+', reg(1)),
        instr('ISG', reg(0)), instr('GTO', label('01')),
        instr('RCL', reg(1)), instr('RTN'),
      ],
      'A',
    )
    expect(c.x).toBe(55)
    expect(c.running).toBe(false)
    expect(c.pc).toBe(0)
  })

  it('testSubroutineReturns', () => {
    const c = run(
      [
        instr('LBL', label('01')), instr('#', null, '3'), instr('XEQ', label('02')),
        instr('#', null, '1'), instr('+'), instr('STOP'),
        instr('LBL', label('02')), instr('X^2'), instr('RTN'),
      ],
      '01',
    )
    expect(c.x).toBe(10)
    expect(c.running).toBe(false)
    expect(c.returns).toEqual([])
  })

  it('testFalseTestSkipsNextLine', () => {
    const c = run(
      [
        instr('LBL', label('A')), instr('#', null, '5'), instr('ENTER↑'), instr('#', null, '5'),
        instr('X≠Y?'), instr('#', null, '111'), instr('#', null, '222'), instr('STOP'),
      ],
      'A',
    )
    expect(c.x).toBe(222)
    expect(c.y).toBe(5)
  })

  it('testFlagTestInProgram', () => {
    const c = run([
      instr('SF', reg(5)), instr('FS?C', reg(5)), instr('#', null, '1'),
      instr('FS?', reg(5)), instr('#', null, '2'), instr('#', null, '3'), instr('STOP'),
    ])
    // FS?C is true (runs "1"), flag is now clear so FS? is false (skips "2"); "3" runs.
    expect([c.x, c.y]).toEqual([3, 1])
    expect(c.flags[5]).toBe(false)
  })

  it('testErrorStopsProgramAndShowsMessage', () => {
    const c = run([instr('#', null, '1'), instr('#', null, '0'), instr('÷'), instr('#', null, '9')])
    expect(c.running).toBe(false)
    expect(c.displayText).toBe('DATA ERROR')
    expect(c.x).toBe(0)
  })

  it('testFlag25IgnoresTheError', () => {
    const c = cv()
    c.flags[25] = true
    c.program = [instr('#', null, '1'), instr('#', null, '0'), instr('÷'), instr('#', null, '7')]
    c.running = true
    c.runToEnd()
    expect(c.x).toBe(7)
    expect(c.flags[25]).toBe(false)
  })

  it('testRunStopResumes', () => {
    const c = cv()
    c.program = [instr('#', null, '1'), instr('STOP'), instr('#', null, '2'), instr('RTN')]
    c.runStop()
    c.runToEnd()
    expect(c.x).toBe(1)
    expect(c.pc).toBe(2)
    c.runStop()
    c.runToEnd()
    expect(c.x).toBe(2)
    expect(c.y).toBe(1)
  })

  it('testAnyKeyStopsARunningProgram', () => {
    const c = cv()
    c.program = [instr('LBL', label('01')), instr('GTO', label('01'))]
    c.running = true
    for (let i = 0; i < 50; i++) c.step()
    expect(c.running).toBe(true)
    c.pressKey(idForPlain('5')!)
    expect(c.running).toBe(false)
    expect(c.entry).toBeNull()
  })

  it('testAvewAndPromptShowAlpha', () => {
    const c = run([instr('"', null, 'ENTER N'), instr('PROMPT'), instr('#', null, '5')])
    expect(c.displayText).toBe('ENTER N')
    expect(c.running).toBe(false)
    expect(c.x).toBe(0)
    const d = cv()
    d.program = [instr('"', null, 'HELLO'), instr('AVIEW')]
    d.running = true
    d.runToEnd()
    expect(d.displayText).toBe('HELLO')
  })

  it('testPseRaisesPausing', () => {
    const c = cv()
    c.program = [instr('PSE'), instr('#', null, '4')]
    c.running = true
    c.executeNext()
    expect(c.pausing).toBe(true)
  })
})

describe('labels and memory', () => {
  it('testLocalLabelsStayInTheirProgram', () => {
    const c = cv()
    c.program = [
      instr('LBL', label('01')), instr('RTN'), instr('END'),
      instr('LBL', label('01')), instr('RTN'), instr('END'),
    ]
    c.pc = 1
    expect(c.findLabel('01')).toBe(0)
    c.pc = 5
    expect(c.findLabel('01')).toBe(3)
  })

  it('testGlobalLabelsAreFoundAnywhere', () => {
    const c = cv()
    c.program = [instr('LBL', label('ONE')), instr('END'), instr('LBL', label('TWO')), instr('END')]
    c.pc = 1
    expect(c.findLabel('TWO')).toBe(2)
  })

  it('testClpAndDel', () => {
    const c = cv()
    c.program = [
      instr('LBL', label('AA')), instr('#', null, '1'), instr('END'),
      instr('LBL', label('BB')), instr('#', null, '2'), instr('END'),
    ]
    c.perform(instr('CLP', label('AA')))
    expect(c.program.length).toBe(3)
    expect(c.program[0]).toEqual(instr('LBL', label('BB')))
    c.pc = 1
    c.perform(instr('DEL', reg(1)))
    expect(c.program).toEqual([instr('LBL', label('BB')), instr('END')])
  })

  it('testProgramTakesRegisters', () => {
    const c = new Calculator41('c41')
    c.program = Array.from({ length: 70 }, () => instr('+')) // 70 bytes = 10 registers
    expect(c.programRegisters).toBe(10)
    expect(errKind(() => c.execute('SIZE', reg(60)))).toBe('noRoom')
    expect(() => c.execute('SIZE', reg(54))).not.toThrow()
  })

  it('testProgramMemoryFullRefusesInsert', () => {
    const c = new Calculator41('c41')
    c.regs = Array.from({ length: 63 }, () => ({ n: 0, s: null })) // one register left: seven bytes
    c.prgm = true
    for (let i = 0; i < 7; i++) c.pressKey(idForPlain('+')!)
    expect(c.program.length).toBe(7)
    c.pressKey(idForPlain('+')!)
    expect(c.program.length).toBe(7)
    expect(c.message).toBe('NO ROOM')
  })
})

describe('USER mode', () => {
  it('testUserModeKeysRunLocalLabels', () => {
    const c = cv()
    c.program = [instr('LBL', label('A')), instr('#', null, '42'), instr('RTN')]
    keys(c, 'user')
    expect(c.lcd.user).toBe(true)
    c.pressKey('0-0') // key A
    expect(c.running).toBe(true)
    c.runToEnd()
    expect(c.x).toBe(42)
    c.x = 4
    c.pressKey('0-1') // no LBL B: the key's own function, 1/x
    expect(c.x).toBe(0.25)
  })

  it('testShiftedUserKeyRunsLowercaseLabel', () => {
    const c = cv()
    c.program = [instr('LBL', label('a')), instr('#', null, '8'), instr('RTN')]
    keys(c, 'user')
    c.pressKey(idForPlain('SHIFT')!)
    c.pressKey('0-0')
    c.runToEnd()
    expect(c.x).toBe(8)
  })
})
