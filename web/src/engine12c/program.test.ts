// Port of SN16CTests/Calculator12CProgramTests.swift.
import { describe, expect, it } from 'vitest'
import { Calculator12C } from './calculator'
import { digitKey, type Key12 } from './layout'

const NAMES: Record<string, Key12> = {
  f: 'shiftF', g: 'shiftG', RS: 'rs', SST: 'sst', R: 'rollDown', ENTER: 'enter',
  STO: 'sto', RCL: 'rcl', '+': 'add', '*': 'multiply', '-': 'subtract', swap: 'swap',
  CLX: 'clx', '/': 'divide', n: 'n', i: 'i', PV: 'pv', PMT: 'pmt', FV: 'fv',
}

/** Presses keys; words are key names, numbers are digit keys. */
function keys(script: string, c: Calculator12C): void {
  for (const w of script.split(' ').filter((s) => s !== '')) {
    const k = NAMES[w]
    if (k) c.press(k)
    else for (const ch of w) c.press(ch === '.' ? 'dot' : digitKey(Number(ch)))
  }
}

function runToEnd(c: Calculator12C): void {
  let guard = 0
  while (c.running && guard < 100_000) {
    c.step()
    guard += 1
  }
}

describe('12C programming', () => {
  it('records lines in program mode', () => {
    const c = new Calculator12C()
    keys('f RS 2 * f RS', c) // P/R, two lines, P/R
    expect(c.program).toEqual([{ prefix: 'none', key: 'd2' }, { prefix: 'none', key: 'multiply' }])
    expect(c.programMode).toBe(false)
    expect(c.x).toBe(0) // nothing was executed while recording
  })

  it('runs a simple program', () => {
    const c = new Calculator12C()
    keys('f RS 2 * f RS g R 0 0 5 RS', c) // double X; GTO 00; 5; R/S
    runToEnd(c)
    expect(c.x).toBe(10)
    expect(c.pc).toBe(0)
    expect(c.running).toBe(false)
  })

  it('loop sums one to ten', () => {
    const c = new Calculator12C()
    // 0 STO 0; 1 STO 1; loop: RCL 1 STO+ 0; RCL 1 1 + STO 1; 10 ENTER RCL 1; x≤y; GTO 06; RCL 0
    keys('f RS 0 STO 0 1 STO 1 RCL 1 STO + 0 RCL 1 1 + STO 1 1 0 ENTER RCL 1 g swap g R 0 6 RCL 0 f RS', c)
    expect(c.program.length).toBe(28)
    keys('g R 0 0 RS', c) // GTO 00, run
    runToEnd(c)
    expect(!c.running && c.error === null).toBe(true)
    expect(c.x).toBe(55)
  })

  it('any key stops a running program', () => {
    const c = new Calculator12C()
    keys('f RS g R 0 0 f RS', c) // a program that is just GTO 00: loops forever
    keys('RS', c)
    expect(c.running).toBe(true)
    for (let k = 0; k < 50; k++) c.step()
    c.press('d1')
    expect(c.running).toBe(false)
  })

  it('single step and back step', () => {
    const c = new Calculator12C()
    keys('f RS 3 ENTER 4 * f RS g R 0 0', c)
    keys('SST', c) // runs line 1: 3
    expect(c.pc).toBe(1)
    keys('SST SST SST', c) // ENTER, 4, ×
    expect(c.x).toBe(12)
    keys('g SST', c)
    expect(c.pc).toBe(3)
  })

  it('program mode shows line and code', () => {
    const c = new Calculator12C()
    keys('f RS 7', c)
    expect(c.lcd.prgm).toBe(true)
    expect(c.displayText.startsWith('001-')).toBe(true)
    keys('f PV', c) // f NPV: two codes on the line
    expect(c.displayText.includes('42')).toBe(true)
  })

  it('runs a TVM program', () => {
    const c = new Calculator12C()
    keys('f RS 3 6 0 n 0 . 7 5 i 1 0 0 0 0 0 PV PMT f RS g R 0 0', c)
    keys('RS', c)
    runToEnd(c)
    expect(Math.abs(c.x - -((100_000 * 0.0075) / (1 - Math.pow(1.0075, -360))))).toBeLessThan(1e-4)
  })

  it('program errors stop the run', () => {
    const c = new Calculator12C()
    keys('f RS 1 ENTER 0 / 9 f RS g R 0 0', c)
    keys('RS', c)
    runToEnd(c)
    expect(c.error).toBe(0)
    expect(c.running).toBe(false)
  })

  it('program persists', () => {
    const c = new Calculator12C()
    keys('f RS 2 * f RS', c)
    const back = Calculator12C.fromJSON(JSON.parse(JSON.stringify(c)) as Record<string, unknown>)
    expect(back.toJSON()).toEqual(c.toJSON())
  })
})
