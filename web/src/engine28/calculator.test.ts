// Examples and behaviour from the HP-28S Owner's Manual.
import { describe, expect, it } from 'vitest'
import { Calculator28 } from './calculator'
import { parse, UNITS } from './units'

const settle = (c: Calculator28) => {
  for (let i = 0; i < 1000 && c.task; i++) c.resume()
}

/** Types a command line and presses ENTER. */
function enter(line: string, c = new Calculator28()): Calculator28 {
  c.type(line)
  c.press('enter')
  return c
}
const top = (c: Calculator28) => (c.stack.length ? c.format(c.stack[c.stack.length - 1]!) : '')
const show = (line: string) => top(enter(line))
const all = (c: Calculator28) => c.stack.map((o) => c.format(o))

describe('stack and keys', () => {
  it('works the opening example', () => {
    const c = new Calculator28()
    for (const k of ['d1', 'd5', 'enter', 'd2', 'd3', 'add', 'd3', 'd0']) c.press(k)
    c.openMenu('TRIG')
    c.press('enter')
    c.menuKey(0)
    c.press('mul')
    expect(top(c)).toBe('19')
  })
  it('shows numbers in each format', () => {
    expect(show('2 3 /')).toBe('.666666666667')
    expect(show('2 FIX 59 3 /')).toBe('19.67')
    expect(show('2 SCI 59 3 /')).toBe('1.97E1')
    expect(show('2 ENG 59000 3 /')).toBe('19.7E3')
  })
  it('keeps the arguments on an error', () => {
    const c = enter('1 0 /')
    expect(c.message).toEqual(['/ Error:', 'Infinite Result'])
    expect(all(c)).toEqual(['1', '0'])
  })
  it('has percent, LAST and UNDO', () => {
    expect(show('60 75 %CH')).toBe('25')
    const c = enter('3 4 +')
    c.press('shift')
    c.press('d9')
    expect(all(c)).toEqual(['7', '3', '4'])
    c.press('shift')
    c.press('d8')
    expect(all(c)).toEqual(['7'])
  })
  it('rolls and picks', () => {
    expect(all(enter('1 2 3 ROT'))).toEqual(['2', '3', '1'])
    expect(all(enter('1 2 3 3 ROLL'))).toEqual(['2', '3', '1'])
    expect(all(enter('1 2 3 3 PICK'))).toEqual(['1', '2', '3', '1'])
  })
})

describe('objects', () => {
  it('has complex numbers', () => {
    expect(show('(1,2) (3,4) *')).toBe('(-5,10)')
    expect(show('-4 √')).toBe('(0,2)')
  })
  it('has binary integers', () => {
    expect(top(enter('# FF # 1 +', enter('HEX')))).toBe('# 100h')
    expect(show('# 12 # 10 AND BIN')).toBe('# 1000b')
  })
  it('has vectors and matrices', () => {
    expect(show('[1 2 3] [4 5 6] CROSS')).toBe('[ -3 6 -3 ]')
    expect(show('[[2 0][0 4]] INV')).toBe('[[ .5 0 ] [ 0 .25 ]]')
    expect(show('[[1 2][3 4]] DET')).toBe('-2')
    expect(show('[5 11] [[1 2][3 4]] /')).toBe('[ 1 2 ]')
  })
  it('has lists and strings', () => {
    expect(show('{ 1 2 } 3 +')).toBe('{ 1 2 3 }')
    expect(show('"AB" "CD" + 2 3 SUB')).toBe('"BC"')
  })
})

describe('complex arrays and distributions', () => {
  it('does arithmetic on complex matrices', () => {
    expect(show('[[(0,1) 0][0 2]] INV')).toBe('[[ (0,-1) (0,0) ] [ (0,0) (.5,0) ]]')
    expect(show('[[(0,1) 0][0 2]] DET')).toBe('(0,2)')
    expect(show('[(1,2) 3] 2 *')).toBe('[ (2,4) (6,0) ]')
    expect(show('[1 2] [3 4] R→C CONJ')).toBe('[ (1,-3) (2,-4) ]')
    expect(all(enter('[(1,2)] C→R'))).toEqual(['[ 1 ]', '[ 2 ]'])
  })
  it('steps through elements and redimensions', () => {
    expect(all(enter('[1 2] 2 GETI'))).toEqual(['[ 1 2 ]', '1', '2'])
    expect(show('[1 2 3 4] {2 3} RDM')).toBe('[[ 1 2 3 ] [ 4 0 0 ]]')
    expect(show('[5 11] [[1 2][3 4]] [1 2] RSD')).toBe('[ 0 0 ]')
  })
  it('gives upper-tail probabilities', () => {
    expect(Number(show('0 1 1.96 UTPN'))).toBeCloseTo(0.0249978951, 8)
    expect(Number(show('2 5.991464547 UTPC'))).toBeCloseTo(0.05, 8)
    expect(Number(show('10 2.228138852 UTPT'))).toBeCloseTo(0.025, 8)
    expect(Number(show('2 10 4.102821015 UTPF'))).toBeCloseTo(0.05, 8)
  })
})

describe('variables and algebra', () => {
  it('stores, recalls and purges', () => {
    const c = enter("133 'VOL' STO 151 'VOL' STO VOL")
    expect(top(c)).toBe('151')
    enter("'VOL' PURGE VOL", c)
    expect(top(c)).toBe("'VOL'")
  })
  it('keeps expressions symbolic until their names have values', () => {
    const c = enter("'R1' 'R2' INV +")
    expect(top(c)).toBe("'R1+INV(R2)'")
    enter("8 'R1' STO 4 'R2' STO EVAL", c)
    expect(top(c)).toBe('8.25')
  })
  it('makes directories', () => {
    const c = enter("1 'A' STO 'D' CRDIR D 2 'B' STO A B +")
    expect(top(c)).toBe('3')
    expect(c.path).toEqual(['D'])
    enter('HOME', c)
    expect(c.path).toEqual([])
  })
  it('differentiates and collects', () => {
    expect(show("RAD 'SIN(X)^2' 'X' ∂ .5 'X' STO EVAL")).toBe('.841470984807')
    expect(show("'3*X^2+5*X' 'X' ∂ 2 'X' STO EVAL")).toBe('17')
    expect(show("'2*X+Y+3*X' COLCT")).toBe("'5*X+Y'")
    expect(show("'A*(B+C)' EXPAN")).toBe("'A*B+A*C'")
  })
})

describe('symbolic tools', () => {
  it('collects like factors and terms', () => {
    expect(show("'1+2+LOG(10)' COLCT")).toBe("'3+LOG(10)'")
    expect(show("'X*X^2+2*X^3' COLCT")).toBe("'3*X^3'")
    expect(show("'A*B-B*A' COLCT")).toBe('0')
  })
  it('isolates and solves quadratics', () => {
    expect(show("'A*(X+3)-B=C' 'X' ISOL")).toBe("'(C+B)/A-3'")
    expect(show("34 SF 'X^2=9' 'X' ISOL →NUM")).toBe('3')
    expect(show("'X^2=9' 'X' ISOL")).toBe("'s1*√(9)'")
    expect(show("'X^2-5*X+6' 'X' QUAD 1 's1' STO EVAL")).toBe('3')
  })
  it('makes Taylor series', () => {
    expect(show("RAD 'SIN(X)' 'X' 3 TAYLR")).toBe("'X-.166666666667*X^3'")
    expect(show("'EXP(X)' 'X' 2 TAYLR 1 'X' STO EVAL")).toBe('2.5')
  })
  it('takes expressions apart', () => {
    expect(show("'(A+B)*C' 2 EXGET")).toBe("'A+B'")
    expect(show("'(A+B)*C' 2 OBGET")).toBe('{ + }')
    expect(show("'A*B' 3 { C } OBSUB")).toBe("'A*C'")
    expect(show("'(A+B)*C' 2 'E^F' EXSUB")).toBe("'E^F*C'")
    expect(show("'Y+1' 'Z' STO 'X*2' 'Y' STO 'Z' 'X' SHOW")).toBe("'X*2+1'")
  })
  it('edits with FORM', () => {
    const c = enter("'A*B+A*C' FORM")
    const pick = (label: string) => {
      for (let i = 0; i < 6; i++) {
        const at = c.labels().findIndex((e) => e.label === label)
        if (at >= 0) return c.menuKey(at)
        c.press('next')
      }
      throw new Error(`no ${label}`)
    }
    for (let i = 0; i < 3; i++) pick('[→]')
    pick('←M')
    c.press('on')
    expect(top(c)).toBe("'A*(B+C)'")
  })
})

describe('units, catalogs and printer', () => {
  it('converts units', () => {
    expect(all(enter("15 '°C' '°F' CONVERT"))).toEqual(['59', "'°F'"])
    expect(all(enter('40 "in" "mm" CONVERT DROP'))).toEqual(['1016'])
    expect(Number(show('1 "mph" "ft/s" CONVERT DROP'))).toBeCloseTo(1.46666666667, 9)
    expect(enter('1 "m" "s" CONVERT').message).toEqual(['CONVERT Error:', 'Inconsistent Units'])
    expect(show("{ 3 \"ft\" } 'YARD' STO 2 \"YARD\" \"ft\" CONVERT DROP")).toBe('6')
  })
  it('has every unit in the table parse', () => {
    for (const u of UNITS) expect(() => parse(null, u.name), u.name).not.toThrow()
  })
  it('opens the catalogs', () => {
    const c = new Calculator28()
    c.press('shift')
    c.press('L:Q')
    c.press('L:S')
    expect(c.app?.rows?.(c)[0]).toBe('SAME')
    c.menuKey(4)
    expect(c.line).toBe('SAME')
  })
  it('prints', () => {
    const c = enter('2 3 PRST')
    expect(c.paper).toEqual(['2: 2', '1: 3'])
    enter('33 SF "AB" PR1 DROP "CD" PR1 CR', c)
    expect(c.paper.slice(-1)).toEqual(['ABCD'])
  })
})

describe('plotting', () => {
  const lit = (c: Calculator28, col: number, row: number) => c.pixels![row * 137 + col]
  it('plots the current equation and digitizes it', () => {
    const c = enter("RAD 'SIN(X)' STEQ")
    c.press('shift')
    c.press('solv')
    c.menuKey(5)
    expect(c.pixels).not.toBeNull()
    expect(c.labels().map((e) => e.label)).toEqual(['INS', 'DEL', '▲', '▼', '◄', '►'])
    expect(lit(c, 0, 16)).toBe(1) // the x axis
    expect(lit(c, 84, 6)).toBe(1) // the crest near π/2
    c.menuKey(0)
    expect(top(c)).toBe('(0,0)')
    c.press('on')
    expect(c.pixels).toBeNull()
  })
  it('changes the window and plots data', () => {
    expect(show('(1,1) CENTR PPAR')).toBe('{ (-5.8,-.55) (7.8,2.55)  1 (0,0) }')
    const c = enter('[[1 1][2 4][3 9]] STOΣ SCLΣ DRWΣ')
    expect(lit(c, 0, 31)).toBe(1)
    expect(lit(c, 136, 0)).toBe(1)
    expect(Array.from(enter('DRWΣ LCD→ CLLCD →LCD', c).pixels!)).toContain(1)
  })
})

describe('programs', () => {
  it('stores and runs one by name', () => {
    expect(show("« DUP * » 'SQUARE' STO 7 SQUARE")).toBe('49')
  })
  it('has loops and choices', () => {
    expect(all(enter('1 5 FOR x x SQ 2 STEP'))).toEqual(['1', '9', '25'])
    expect(show('0 1 100 FOR n n + NEXT')).toBe('5050')
    expect(show('1 DO 2 * UNTIL DUP 100 > END')).toBe('128')
    expect(show('10 WHILE DUP 3 > REPEAT 1 - END')).toBe('3')
    expect(show('« IF 0 > THEN "P" ELSE "N" END » \'S\' STO -2 S')).toBe('"N"')
    expect(show('IFERR 1 0 / THEN "BAD" END')).toBe('"BAD"')
  })
  it('has local variables', () => {
    expect(all(enter("9 4 « → x y « x y + x y - » » EVAL"))).toEqual(['13', '5'])
    expect(show("« → x 'INV(TAN(x))' » 'COT' STO 45 COT")).toBe('1')
  })
  it('runs a long loop in slices and stops it on ON', () => {
    const c = enter('DO UNTIL 0 END')
    expect(c.task).not.toBeNull()
    c.resume()
    c.press('on')
    expect(c.task).toBeNull()
    const d = enter('0 1 100000 FOR n n + NEXT')
    settle(d)
    expect(top(d)).toBe('5000050000')
  })
  it('halts, steps and continues', () => {
    const c = enter('« 1 HALT 2 3 + » EVAL')
    expect(all(c)).toEqual(['1'])
    expect(c.annunciators).toContain('○')
    enter('SST', c)
    expect(c.message).toEqual(['SST: 2'])
    expect(all(c)).toEqual(['1', '2'])
    enter('CONT', c)
    expect(all(c)).toEqual(['1', '5'])
    expect(c.halted).toHaveLength(0)
    expect(all(enter('CONT', enter('« → x « HALT x » » \'F\' STO 9 F')))).toEqual(['9'])
  })
  it('waits and reads keys', () => {
    const c = enter('« 2 WAIT KEY » EVAL')
    expect(c.waiting).toBe(2)
    c.press('L:A')
    settle(c)
    expect(all(c)).toEqual(['"A"', '1'])
  })
  it('reports errors by number and keeps flags', () => {
    expect(show('IFERR 1 0 / THEN ERRM END')).toBe('"Infinite Result"')
    expect(show('59 CF 1 0 /')).toBe('9.99999999999E307')
    expect(enter('31 CF 1 2 + LAST').message).toEqual(['LAST Error:', 'LAST Disabled'])
    expect(show('RCLF 2 FIX STOF 2 3 /')).toBe('.666666666667')
  })
  it('keeps constants symbolic until asked for a number', () => {
    expect(show('π 2 *')).toBe("'π*2'")
    expect(show('π 2 * →NUM')).toBe('6.28318530718')
    expect(show('35 CF 36 CF π')).toBe('3.14159265359')
  })
})

describe('solver, integrals and statistics', () => {
  it('finds a root from the menu', () => {
    const c = enter("'X^2=2' STEQ SOLVR")
    expect(c.labels().map((e) => e.label)).toEqual(['X', 'LEFT=', 'RT='])
    c.press('shift')
    c.menuKey(0)
    expect(top(c)).toBe('1.41421356237')
  })
  it('solves for one variable after storing the others', () => {
    const c = enter("'P=2*(L+W)' STEQ SOLVR")
    c.type('20')
    c.menuKey(0)
    c.type('4')
    c.menuKey(1)
    c.press('shift')
    c.menuKey(2)
    expect(top(c)).toBe('6')
  })
  it('integrates', () => {
    const c = enter("'X^2' { X 0 3 } .00001 ∫ DROP")
    expect(c.stack[0]).toEqual({ t: 'real', v: 9 })
  })
  it('keeps statistics', () => {
    const c = enter('CLΣ [1 2] Σ+ [2 4] Σ+ [3 6] Σ+ MEAN')
    expect(top(c)).toBe('[ 2 4 ]')
    enter('LR', c)
    expect(all(c).slice(-2)).toEqual(['0', '2'])
  })
})

describe('command line', () => {
  it('writes function names inside quotes and command names in programs', () => {
    const c = new Calculator28()
    c.press('quote')
    c.openMenu('TRIG')
    c.menuKey(0)
    c.press('L:X')
    c.press('enter')
    expect(top(c)).toBe("'SIN(X)'")
    c.press('L:«')
    c.openMenu('STACK')
    c.menuKey(0)
    c.press('mul')
    expect(c.line).toBe('«DUP * ')
  })
  it('keeps a line that will not parse, and survives a reload', () => {
    const c = enter("'1+'")
    expect(c.message).toEqual(['Syntax Error'])
    expect(c.line).toBe("'1+'")
    const d = Calculator28.restore(JSON.parse(JSON.stringify(enter("5 'A' STO [1 2]"))))
    expect(all(d)).toEqual(['[ 1 2 ]'])
    expect(top(enter('A', d))).toBe('5')
  })
})
