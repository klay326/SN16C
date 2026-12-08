// Port of SN16CTests/CalculatorSciTests.swift (all three test structs).
// Expected values are worked from the mathematical definitions, not read off a real calculator.
import { describe, expect, it } from 'vitest'
import { blankLcd, CalculatorSci } from './calculator'
import { digitAction, idFor } from './layout'
import type { SciAction, SciVariant } from './types'

const num = (s: string): SciAction[] => [...s].map((ch) => (ch === '.' ? 'dot' : digitAction(Number(ch))))

const NAMES: Record<string, SciAction> = {
  ENTER: 'enter', CLX: 'clx', CHS: 'chs', EEX: 'eex', swap: 'swap', R: 'rollDown',
  '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', yx: 'pow', sqrt: 'sqrt', sq: 'square',
  exp: 'exp', tenX: 'tenX', recip: 'recip', ln: 'ln', log: 'log',
  sin: 'sin', cos: 'cos', tan: 'tan', asin: 'asin', acos: 'acos', atan: 'atan',
  hyp: 'hyp', ahyp: 'ahyp', pi: 'pi', abs: 'abs', int: 'intg', frac: 'frac',
  rnd: 'rnd', fact: 'fact', perm: 'perm', comb: 'comb', pct: 'pct', dpct: 'deltaPct',
  rect: 'toRect', polar: 'toPolar', hms: 'toHMS', hours: 'fromHMS',
  deg: 'deg', rad: 'rad', grd: 'grd', fix: 'fix', sci: 'sci', eng: 'eng',
  sto: 'sto', rcl: 'rcl', 'S+': 'sigmaPlus', 'S-': 'sigmaMinus', mean: 'mean',
  sdev: 'stdev', lr: 'regression', clS: 'clearSigma', lstx: 'lastX', rup: 'rollUp',
  ON: 'on',
}

/** Runs a script: words are numbers or action names. */
function calc(script: string, variant: SciVariant = 'c11'): CalculatorSci {
  const c = new CalculatorSci(variant)
  for (const w of script.split(' ').filter((s) => s !== '')) {
    const a = NAMES[w]
    if (a) c.perform(a)
    else num(w).forEach((d) => c.perform(d))
  }
  return c
}

const close = (a: number, b: number, tol = 1e-9): boolean => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b))

describe('scientific engine', () => {
  it('stack and arithmetic', () => {
    const c = calc('1 ENTER 2 ENTER 3 ENTER 4')
    expect([c.liveX, c.y, c.z, c.t]).toEqual([4, 3, 2, 1])
    expect(calc('3 ENTER 4 + 5 ENTER 6 + *').x).toBe(77)
    expect(calc('10 ENTER 4 /').x).toBe(2.5)
    expect(calc('7 ENTER 3 - lstx').x).toBe(3)
    const r = calc('1 ENTER 2 ENTER 3 ENTER 4 rup')
    expect([r.x, r.y, r.z, r.t]).toEqual([1, 4, 3, 2])
    expect(calc('1 ENTER 0 /').error).toBe(0)
  })

  it('display modes', () => {
    expect(calc('pi').displayText).toBe('3.1416')
    expect(calc('pi', 'c10').displayText).toBe('3.14')
    expect(calc('fix 0 2.6 ENTER').displayText).toBe('3.')
    expect(calc('sci 3 12345.678 ENTER').displayText).toBe('1.235 04')
    expect(calc('eng 2 12345.678 ENTER').displayText).toBe('12.3 03')
    expect(calc('sci 2 0.00123 ENTER').displayText).toBe('1.23-03')
    expect(calc('fix 9 123456 ENTER').displayText.endsWith('05')).toBe(true) // too wide for FIX
    expect(calc('12 CHS').displayText).toBe('-12')
    expect(calc('1 EEX 3 ENTER').x).toBe(1000)
  })

  it('trig in degrees', () => {
    expect(calc('30 sin').x).toBe(0.5)
    expect(calc('60 cos').x).toBe(0.5)
    expect(calc('45 tan').x).toBe(1)
    expect(calc('90 sin').x).toBe(1)
    expect(calc('90 cos').x).toBe(0)
    expect(calc('180 sin').x).toBe(0)
    expect(calc('270 sin').x).toBe(-1)
    expect(calc('90 tan').error).toBe(0)
    expect(calc('0.5 asin').x).toBe(30)
    expect(calc('1 atan').x).toBe(45)
    expect(calc('0 acos').x).toBe(90)
    expect(calc('2 asin').error).toBe(0)
  })

  it('trig in other modes', () => {
    expect(close(calc('rad pi 2 / sin').x, 1)).toBe(true) // 3.141592654 / 2 is close enough to π/2
    expect(calc('grd 100 sin').x).toBe(1)
    expect(calc('grd 50 tan').x).toBe(1)
    expect(calc('rad 1 atan 4 *').x).toBe(3.141592654)
  })

  it('hyperbolic', () => {
    expect(close(calc('1 hyp sin').x, 1.175201194)).toBe(true)
    expect(close(calc('1.175201194 ahyp sin').x, 1, 1e-8)).toBe(true)
    expect(close(calc('1 hyp cos').x, 1.543080635)).toBe(true)
    expect(close(calc('1 hyp sin', 'c10').x, 0.01745240644)).toBe(true) // 10C has no HYP: plain sin of 1°
  })

  it('powers and logs', () => {
    expect(calc('2 ENTER 10 yx').x).toBe(1024)
    expect(calc('16 sqrt').x).toBe(4)
    expect(calc('3 sq').x).toBe(9)
    expect(calc('1 exp').x).toBe(2.718281828)
    expect(calc('2 tenX').x).toBe(100)
    expect(calc('1000 log').x).toBe(3)
    expect(close(calc('10 ln').x, 2.302585093)).toBe(true)
    expect(calc('4 recip').x).toBe(0.25)
    expect(calc('0 ln').error).toBe(0)
    expect(calc('1 CHS sqrt').error).toBe(0)
    expect(calc('5 fact').x).toBe(120)
    expect(close(calc('0.5 fact').x, 0.8862269255)).toBe(true)
  })

  it('rounding and parts', () => {
    expect(calc('12.75 CHS int').x).toBe(-12)
    expect(calc('12.75 CHS frac').x).toBe(-0.75)
    expect(calc('12.75 CHS abs').x).toBe(12.75)
    expect(calc('fix 2 2.675 rnd').x).toBe(2.68)
  })

  it('percent', () => {
    const c = calc('200 ENTER 15 pct')
    expect(c.x === 30 && c.y === 200).toBe(true)
    expect(calc('40 ENTER 50 dpct').x).toBe(25)
  })

  it('combinations and permutations', () => {
    expect(calc('5 ENTER 2 comb').x).toBe(10)
    expect(calc('5 ENTER 2 perm').x).toBe(20)
    expect(calc('2 ENTER 5 comb').error).toBe(0)
  })

  it('polar and rectangular', () => {
    const p = calc('4 ENTER 3 polar') // y = 4, x = 3
    expect(p.x).toBe(5)
    expect(close(p.y, 53.13010235)).toBe(true)
    const r = calc('53.13010235 ENTER 5 rect')
    expect(close(r.x, 3, 1e-8)).toBe(true)
    expect(close(r.y, 4, 1e-8)).toBe(true)
    expect(calc('90 ENTER 2 rect').y).toBe(2)
  })

  it('hours and HMS', () => {
    expect(calc('3.5 hms').x).toBe(3.3)
    expect(calc('1.5 hms').x).toBe(1.3)
    expect(close(calc('2.3045 hours').x, 2.5125)).toBe(true)
    expect(calc('0.75 hms').x).toBe(0.45)
  })

  it('storage registers', () => {
    let c = calc('42 sto 5 CLX rcl 5')
    expect(c.x).toBe(42)
    c = calc('10 sto 1 5 sto + 1 3 sto * 1 rcl 1')
    expect(c.x).toBe(45)
    c = calc('2 sto 2 20 rcl / 2')
    expect(c.x).toBe(10)
    c.perform('sto'); c.perform('dot'); c.perform('d4')
    expect(c.registers[14]).toBe(10)
    expect(calc('1 sto 3 0 sto / 3').error).toBe(0)
  })

  it('statistics', () => {
    const c = calc('2 ENTER 1 S+ 4 ENTER 2 S+ 5 ENTER 3 S+ 9 ENTER 4 S+')
    expect(c.x).toBe(4)
    c.perform('mean')
    expect(c.x === 2.5 && c.y === 5).toBe(true)
    c.perform('stdev')
    expect(close(c.x, 1.2909944487)).toBe(true)
    expect(close(c.y, 2.943920289)).toBe(true)
    const l = calc('2 ENTER 1 S+ 4 ENTER 2 S+ 6 ENTER 3 S+ 5 lr')
    expect(close(l.x, 10) && close(l.y, 1)).toBe(true)
    expect(calc('mean').error).toBe(2)
  })

  it('variants differ in what they allow', () => {
    const c = new CalculatorSci('c10')
    const noHyp = c.perform('hyp')
    const noComb = c.perform('comb')
    expect(!noHyp && !noComb).toBe(true)
    const d = new CalculatorSci('c15')
    expect(d.perform('hyp')).toBe(true)
  })

  it('prefix and power', () => {
    const c = new CalculatorSci('c11')
    c.perform('shiftG')
    expect(c.lcd.g).toBe(true)
    c.perform('on')
    expect(c.lcd).toEqual(blankLcd())
    c.perform('on')
    expect(c.isOn).toBe(true)
  })

  it('state round-trips through JSON', () => {
    const c = calc('pi sto 3 sci 4 5 ENTER 6 S+')
    const back = CalculatorSci.fromJSON('c11', JSON.parse(JSON.stringify(c)) as Record<string, unknown>)
    expect(back.toJSON()).toEqual(c.toJSON())
  })
})

describe('scientific programming', () => {
  const id = (a: SciAction): string => idFor(a)!

  /** Words: numbers, action names, "PR" (f P/R), "RS", "GTO", "GSB", "RTN", "TEST". */
  function keys(script: string, c: CalculatorSci): void {
    const names: Record<string, SciAction> = {
      ENTER: 'enter', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', sto: 'sto', rcl: 'rcl',
      f: 'shiftF', g: 'shiftG', sqrt: 'sqrt', swap: 'swap', sin: 'sin', CLX: 'clx',
    }
    for (const w of script.split(' ').filter((s) => s !== '')) {
      switch (w) {
        case 'PR': c.pressKey(id('shiftF')); c.pressKey('2-0'); break
        case 'RS': c.pressKey('2-0'); break
        case 'sq': c.pressKey(id('shiftG')); c.pressKey('0-0'); break // x²
        case 'GTO': c.pressKey('1-1'); break
        case 'GSB': c.pressKey('2-1'); break
        case 'RTN': c.pressKey(id('shiftG')); c.pressKey('2-1'); break
        case 'TEST': c.pressKey(id('shiftG')); c.pressKey('2-3'); break
        default: {
          const a = names[w]
          if (a) c.pressKey(id(a))
          else for (const ch of w) c.pressKey(id(ch === '.' ? 'dot' : digitAction(Number(ch))))
        }
      }
    }
  }

  function runToEnd(c: CalculatorSci): void {
    let n = 0
    while (c.running && n < 100_000) {
      c.step()
      n += 1
    }
  }

  it('records and runs', () => {
    const c = new CalculatorSci('c11')
    keys('PR 2 * PR GTO 0 0 5 RS', c)
    expect(c.program.length).toBe(2)
    runToEnd(c)
    expect(c.x).toBe(10)
  })

  it('loop with TEST sums one to ten', () => {
    const c = new CalculatorSci('c15')
    // 0 STO 0; 1 STO 1; loop: RCL 1 STO+ 0; RCL 1 1 + STO 1; 10 ENTER RCL 1; TEST x≤y; GTO 06; RCL 0
    keys('PR 0 sto 0 1 sto 1 rcl 1 sto + 0 rcl 1 1 + sto 1 1 0 ENTER rcl 1 TEST . 0 GTO 0 6 rcl 0 PR', c)
    keys('GTO 0 0 RS', c)
    runToEnd(c)
    expect(c.error).toBeNull()
    expect(c.x).toBe(55)
  })

  it('subroutine returns', () => {
    const c = new CalculatorSci('c11')
    // main: 3 GSB 05 ... ; sub at line 5: sq RTN
    keys('PR 3 GSB 0 5 RS sq RTN PR', c) // lines: 3 | GSB 0 5 (3 lines) | R/S | sq | RTN
    expect(c.program.length).toBe(7)
    keys('GTO 0 0 RS', c)
    runToEnd(c)
    expect(c.x).toBe(9)
  })

  it('program mode display and clear', () => {
    const c = new CalculatorSci('c10')
    keys('PR 7', c)
    expect(c.lcd.prgm).toBe(true)
    expect(c.displayText.startsWith('001-')).toBe(true)
    keys('f', c)
    c.pressKey('2-2') // f CL PRGM
    expect(c.program.length).toBe(0)
  })

  it('any key stops', () => {
    const c = new CalculatorSci('c11')
    keys('PR GTO 0 0 PR RS', c)
    expect(c.running).toBe(true)
    for (let k = 0; k < 20; k++) c.step()
    c.pressKey(id('d1'))
    expect(c.running).toBe(false)
  })
})

describe('15C extras: complex numbers, matrices, SOLVE and integration', () => {
  const id = (a: SciAction): string => idFor(a)!

  function press(words: string, c: CalculatorSci): void {
    const names: Record<string, SciAction> = {
      ENTER: 'enter', CHS: 'chs', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', sqrt: 'sqrt',
      swap: 'swap', sto: 'sto', rcl: 'rcl',
      CMPLX: 'eex', REIM: 'swap', TOC: 'enter',
      MATRIX: 'chs', DIM: 'sin', RESULT: 'cos', recip: 'recip',
      A: 'sqrt', B: 'exp', C: 'tenX',
    }
    const shifted = new Set(['CMPLX', 'REIM', 'TOC', 'MATRIX', 'DIM', 'RESULT'])
    for (const s of words.split(' ').filter((w) => w !== '')) {
      switch (s) {
        case 'PR': c.pressKey(id('shiftF')); c.pressKey('2-0'); break
        case 'RS': c.pressKey('2-0'); break
        case 'RTN': c.pressKey(id('shiftG')); c.pressKey('2-1'); break
        case 'sq': c.pressKey(id('shiftG')); c.pressKey(id('sqrt')); break
        case 'abs': c.pressKey(id('shiftG')); c.pressKey(id('chs')); break
        case 'SOLVE': c.pressKey(id('shiftF')); c.pressKey(id('div')); break
        case 'INTEG': c.pressKey(id('shiftF')); c.pressKey(id('mul')); break
        default: {
          const a = names[s]
          if (a) {
            if (shifted.has(s)) c.pressKey(id('shiftF'))
            c.pressKey(id(a))
          } else {
            for (const ch of s) c.pressKey(id(ch === '.' ? 'dot' : digitAction(Number(ch))))
          }
        }
      }
    }
  }

  const close8 = (a: number, b: number, tol = 1e-8): boolean => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b))

  it('complex multiply', () => {
    const c = new CalculatorSci('c15')
    // (3+4i)(1-2i) = 11 - 2i
    press('CMPLX 3 ENTER 4 TOC', c) // Re in Y, Im in X -> 3+4i
    press('1 ENTER 2 CHS TOC *', c)
    expect(close8(c.x, 11)).toBe(true)
    expect(close8(c.sx.im, -2)).toBe(true)
  })

  it('complex abs and sqrt', () => {
    const c = new CalculatorSci('c15')
    press('CMPLX 3 ENTER 4 TOC abs', c)
    expect(close8(c.x, 5)).toBe(true)
    const d = new CalculatorSci('c15')
    press('CMPLX 4 CHS ENTER 0 TOC sqrt', d)
    expect(close8(d.x, 0, 1e-9)).toBe(true)
    expect(close8(d.sx.im, 2)).toBe(true)
  })

  it('matrix determinant and inverse', () => {
    const c = new CalculatorSci('c15')
    press('2 ENTER 2 DIM A', c)
    press('1 sto A 2 sto A 3 sto A 4 sto A', c)
    expect(c.matrices[0]!.data).toEqual([1, 2, 3, 4])
    press('MATRIX 1 rcl CHS A', c)
    expect(c.sx.matrix).toBe(0)
    // determinant of [[1,2],[3,4]] is -2
    press('MATRIX 9', c)
    expect(close8(c.x, -2)).toBe(true)
    // inverse is [[-2,1],[1.5,-0.5]], put in the RESULT matrix
    const d = new CalculatorSci('c15')
    press('2 ENTER 2 DIM A 1 sto A 2 sto A 3 sto A 4 sto A RESULT B MATRIX 1 rcl CHS A recip', d)
    const inv = d.matrices[1]!.data
    const want = [-2, 1, 1.5, -0.5]
    expect(inv.length === 4 && inv.every((v, i) => close8(v, want[i]!))).toBe(true)
  })

  it('SOLVE finds a root', () => {
    const c = new CalculatorSci('c15')
    press('PR sq 2 - RTN PR', c) // f(x) = x² − 2
    press('1 ENTER 2 SOLVE 0 0', c)
    expect(c.error).toBeNull()
    expect(close8(c.x, Math.SQRT2, 1e-9)).toBe(true)
  })

  it('integrates a parabola', () => {
    const c = new CalculatorSci('c15')
    press('PR sq RTN PR', c) // f(x) = x²
    press('0 ENTER 3 INTEG 0 0', c)
    expect(c.error).toBeNull()
    expect(close8(c.x, 9, 1e-9)).toBe(true)
  })

  it('10C and 11C lack the extras', () => {
    const c = new CalculatorSci('c11')
    press('CMPLX', c)
    expect(c.complexMode).toBe(false)
  })
})
