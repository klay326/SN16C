// Examples and behaviour from the HP-28S Owner's Manual.
import { describe, expect, it } from 'vitest'
import { Calculator28 } from './calculator'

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
  it('stops a loop that never ends', () => {
    expect(enter('DO UNTIL 0 END').message).toEqual(['Program Too Long'])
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
