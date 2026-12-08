// Worked examples ported from SN16CTests/CalculatorTests.swift (manual page references as there).
import { describe, expect, it } from 'vitest'
import { Calculator, Key, lcdText } from './calculator'
import { DecimalFloat } from './decimal'

const DIGITS: Record<string, Key> = {
  '0': 'd0', '1': 'd1', '2': 'd2', '3': 'd3', '4': 'd4', '5': 'd5', '6': 'd6', '7': 'd7',
  '8': 'd8', '9': 'd9', A: 'a', B: 'b', C: 'c', D: 'd', E: 'e', F: 'f',
}

const text = (c: Calculator) => lcdText(c.lcd)
const press = (c: Calculator, ...keys: Key[]) => keys.forEach((k) => c.press(k))
const type = (c: Calculator, s: string) => [...s].forEach((ch) => c.press(DIGITS[ch]!))
const typeFloat = (c: Calculator, s: string) => [...s].forEach((ch) => (ch === '.' ? c.press('dot') : type(c, ch)))
/** Presses the keys and leaves the last one down. */
const hold = (c: Calculator, ...keys: Key[]) => {
  keys.slice(0, -1).forEach((k) => c.press(k))
  c.keyDown(keys[keys.length - 1]!)
}
const floatCalculator = (decimals: Key = 'd4') => {
  const c = new Calculator()
  press(c, 'shiftF', 'rcl', decimals)
  return c
}

describe('integer mode', () => {
  it('powers on in hex, 16 bits, 2s complement', () => {
    const c = new Calculator()
    expect(text(c)).toBe('0 h')
    hold(c, 'shiftF', 'dot')
    expect(text(c)).toBe('2-16-0000')
  })

  it('RPN arithmetic', () => {
    const c = new Calculator()
    c.press('dec')
    type(c, '12'); c.press('enter'); type(c, '30'); c.press('add')
    expect(text(c)).toBe('42 d')
    type(c, '5'); c.press('subtract')
    expect(text(c)).toBe('37 d')
    c.press('hex')
    expect(text(c)).toBe('25 h')
  })

  it('word size change (manual p. 32)', () => {
    const c = new Calculator()
    c.press('dec'); type(c, '32767'); c.press('enter'); type(c, '8')
    press(c, 'shiftF', 'sto')
    expect(text(c)).toBe('-1 d')
    type(c, '16'); press(c, 'shiftF', 'sto')
    expect(text(c)).toBe('255 d')
  })

  it('windows and scrolling (manual p. 34)', () => {
    const c = new Calculator()
    c.press('bin'); type(c, '11111111'); c.press('enter')
    expect(text(c)).toBe('11111111 b')
    type(c, '1'); c.press('add')
    expect(text(c)).toBe('00000000 .b')
    press(c, 'shiftG', 'rcl')
    expect(text(c)).toBe('10000000 b.')
    press(c, 'shiftF', 'enter', 'd1')
    expect(text(c)).toBe('1 b.')
    press(c, 'shiftF', 'enter', 'd0')
    expect(text(c)).toBe('00000000 .b')
  })

  it('carry and out of range', () => {
    const c = new Calculator()
    type(c, '7FFF'); c.press('enter'); type(c, '1'); c.press('add')
    expect(c.x).toBe(0x8000n)
    expect(c.flags[5]).toBe(true)
    expect(c.flags[4]).toBe(false)
    type(c, 'FFFF'); c.press('enter'); type(c, '1'); c.press('add')
    expect(c.x).toBe(0n)
    expect(c.flags[4]).toBe(true)
    expect(c.flags[5]).toBe(false)
  })

  it("1's complement subtraction", () => {
    const c = new Calculator()
    press(c, 'shiftF', 'd1', 'dec')
    type(c, '3'); c.press('enter'); type(c, '5'); c.press('subtract')
    expect(text(c)).toBe('-2 d')
    expect(c.x).toBe(0xfffdn)
  })

  it('division sets carry on remainder; divide by zero is Error 0', () => {
    const c = new Calculator()
    c.press('dec'); type(c, '7'); press(c, 'chs', 'enter'); type(c, '2'); c.press('divide')
    expect(text(c)).toBe('-3 d')
    expect(c.flags[4]).toBe(true)
    type(c, '0'); c.press('divide')
    expect(text(c)).toBe('Error 0')
    c.press('enter')
    expect(text(c)).toBe('0 d')
  })

  it('shifts and rotates', () => {
    const c = new Calculator()
    type(c, '8001')
    press(c, 'shiftF', 'a')
    expect(c.x).toBe(0x0002n); expect(c.flags[4]).toBe(true)
    press(c, 'shiftG', 'd')
    expect(c.x).toBe(0x8001n); expect(c.flags[4]).toBe(false)
    press(c, 'shiftG', 'b')
    expect(c.x).toBe(0xc000n)
    press(c, 'shiftF', 'c')
    expect(c.x).toBe(0x8001n)
  })

  it('masks and bits', () => {
    const c = new Calculator()
    type(c, '4'); press(c, 'shiftF', 'd7'); expect(c.x).toBe(0xf000n)
    type(c, '4'); press(c, 'shiftF', 'd8'); expect(c.x).toBe(0x000fn)
    press(c, 'shiftF', 'add'); expect(c.x).toBe(0xf00fn)
    press(c, 'shiftG', 'd7'); expect(c.x).toBe(8n)
    type(c, '0'); press(c, 'shiftF', 'd4'); expect(c.x).toBe(9n)
    press(c, 'shiftF', 'subtract'); expect(c.x).toBe(0xfff6n)
  })

  it('left justify', () => {
    const c = new Calculator()
    type(c, '1F'); press(c, 'shiftG', 'a')
    expect(c.x).toBe(11n)
    expect(c.y).toBe(0xf800n)
  })

  it('store and recall, including I and (i)', () => {
    const c = new Calculator()
    type(c, 'AB'); press(c, 'sto', 'd5'); press(c, 'sto', 'dot', 'f')
    press(c, 'shiftG', 'bsp'); press(c, 'rcl', 'd5')
    expect(c.x).toBe(0xabn)
    expect(c.register(31)).toBe(0xabn)
    type(c, '5'); press(c, 'sto', 'sst'); press(c, 'rcl', 'rs')
    expect(c.x).toBe(0xabn)
  })

  it('double multiply and divide', () => {
    const c = new Calculator()
    type(c, 'FFFF'); press(c, 'shiftF', 'd3'); c.press('enter')
    type(c, 'FFFF'); press(c, 'shiftG', 'multiply')
    expect(c.x).toBe(0xfffen)
    expect(c.y).toBe(1n)
    type(c, 'FFFF'); press(c, 'shiftG', 'divide')
    expect(c.x).toBe(0xffffn)
  })

  it('leading zeros flag', () => {
    const c = new Calculator()
    type(c, '1F'); press(c, 'shiftG', 'd4', 'd3')
    expect(text(c)).toBe('001F h')
    press(c, 'shiftG', 'd5', 'd3')
    expect(text(c)).toBe('1F h')
  })

  it('square root sets carry when inexact', () => {
    const c = new Calculator()
    c.press('dec'); type(c, '17'); press(c, 'shiftG', 'oct')
    expect(text(c)).toBe('4 d')
    expect(c.flags[4]).toBe(true)
  })

  it('state round-trips through JSON', () => {
    const c = new Calculator()
    type(c, 'BEEF'); c.press('enter')
    const copy = Calculator.fromJSON(JSON.parse(JSON.stringify(c)))
    expect(copy.toJSON()).toEqual(c.toJSON())
    expect(copy.x).toBe(0xbeefn)
    expect(text(copy)).toBe(text(c))
  })

  it('BEEFCAFE in hex at 32 bits', () => {
    const c = new Calculator()
    type(c, '20'); press(c, 'shiftF', 'sto'); c.press('hex')
    type(c, 'BEEFCAFE')
    expect(text(c)).toBe('bEEFCAFE h') // seven-segment b is lowercase
  })
})

describe('floating point mode', () => {
  it('converts from integer (manual p. 57)', () => {
    const c = new Calculator()
    press(c, 'shiftF', 'd2'); type(c, '0'); press(c, 'shiftF', 'sto')
    type(c, '25E47'); c.press('enter'); type(c, '0'); press(c, 'shiftF', 'rcl', 'd2')
    expect(text(c)).toBe('155,207.00')
    expect(c.wordSize).toBe(56)
    expect(c.y).toBe(0n)
    hold(c, 'shiftF', 'dot')
    expect(text(c)).toBe('2-56-0000')
  })

  it('converts to integer (manual p. 59)', () => {
    const c = floatCalculator()
    typeFloat(c, '1.284'); expect(text(c)).toBe('1.284')
    press(c, 'shiftF', 'chs'); expect(text(c)).toBe('1.284    00')
    typeFloat(c, '17'); c.press('chs'); expect(text(c)).toBe('1.284   -17')
    c.press('dec'); expect(text(c)).toBe('-88 d')
    c.press('swap'); expect(text(c)).toBe('73787526 .d')
    press(c, 'shiftF', 'enter', 'd1'); expect(text(c)).toBe('39 d.')
  })

  it('round trip of one (manual p. 60)', () => {
    const c = new Calculator()
    type(c, '1'); c.press('enter'); type(c, '0'); press(c, 'shiftF', 'rcl', 'd4')
    expect(text(c)).toBe('1.0000')
    c.press('hex'); expect(text(c)).toBe('FFFFFFE1 .h')
    c.press('swap'); expect(text(c)).toBe('80000000 h')
  })

  it('arithmetic is decimal', () => {
    const c = floatCalculator('d9')
    typeFloat(c, '.1'); c.press('enter'); typeFloat(c, '.2'); c.press('add')
    expect(text(c)).toBe('0.300000000')
    expect(DecimalFloat.fromWord(c.x)).toEqual(new DecimalFloat(false, 3_000_000_000, -1))
    typeFloat(c, '2'); c.press('enter'); typeFloat(c, '3'); c.press('divide')
    expect(text(c)).toBe('0.666666667')
    press(c, 'shiftG', 'bin')
    expect(text(c)).toBe('1.500000000')
  })

  it('square root and mantissa (manual p. 58)', () => {
    const c = floatCalculator('d3')
    typeFloat(c, '45'); press(c, 'shiftG', 'oct')
    expect(text(c)).toBe('6.708')
    hold(c, 'shiftF', 'bsp')
    expect(text(c)).toBe('6708203932')
  })

  it('display formats', () => {
    const c = floatCalculator('d2')
    typeFloat(c, '1234567.891'); c.press('enter')
    expect(text(c)).toBe('1,234,567.89')
    c.press('chs'); expect(text(c)).toBe('-1,234,567.89')
    press(c, 'shiftF', 'rcl', 'dot'); expect(text(c)).toBe('-1.234567 06')
    press(c, 'shiftF', 'rcl', 'd0'); expect(text(c)).toBe('-1,234,568.')
    typeFloat(c, '.0001'); c.press('enter'); press(c, 'shiftF', 'rcl', 'd2')
    expect(text(c)).toBe('0.0001')
  })

  it('overflow and errors', () => {
    const c = floatCalculator()
    press(c, 'shiftF', 'chs'); typeFloat(c, '60'); c.press('enter'); c.press('multiply')
    expect(DecimalFloat.fromWord(c.x)).toEqual(new DecimalFloat(false, 9_999_999_999, 99))
    expect(c.flags[5]).toBe(true)
    typeFloat(c, '0'); c.press('divide')
    expect(text(c)).toBe('Error 0')
    c.press('enter')
    typeFloat(c, '4'); c.press('chs'); press(c, 'shiftG', 'oct')
    expect(text(c)).toBe('Error 0')
  })

  it('registers reject integer contents', () => {
    const c = new Calculator()
    type(c, 'ABCD'); press(c, 'sto', 'd0'); press(c, 'shiftF', 'rcl', 'd4'); press(c, 'rcl', 'd0')
    expect(text(c)).toBe('Error 6')
    c.press('enter')
    typeFloat(c, '2.5'); press(c, 'sto', 'd2'); press(c, 'shiftG', 'bsp'); press(c, 'rcl', 'd2')
    expect(text(c)).toBe('2.5000')
  })

  it('disables bit operations', () => {
    const c = floatCalculator()
    typeFloat(c, '3')
    const hexDigit = c.press('a')
    c.press('shiftF')
    const shiftLeft = c.press('a')
    c.press('shiftG')
    const bitCount = c.press('d7')
    expect(hexDigit || shiftLeft || bitCount).toBe(false)
    expect(text(c)).toBe('3')
  })
})

function loadConcatenationProgram(c: Calculator) {
  press(c, 'shiftG', 'rs'); press(c, 'shiftF', 'rollDown'); press(c, 'shiftG', 'gto', 'a')
  press(c, 'hex', 'd2', 'd0'); press(c, 'shiftF', 'sto'); press(c, 'shiftG', 'enter')
  press(c, 'shiftF', 'b'); press(c, 'shiftF', 'e'); press(c, 'shiftF', 'add'); press(c, 'shiftG', 'gsb')
}

describe('programming', () => {
  it('entry and run (manual pp. 73–75)', () => {
    const c = new Calculator()
    press(c, 'shiftG', 'rs')
    expect(text(c)).toBe('000-'); expect(c.lcd.prgm).toBe(true)
    press(c, 'shiftG', 'gto', 'a'); expect(text(c)).toBe('001-43,22, A')
    c.press('hex'); expect(text(c)).toBe('002-    23')
    c.press('d2'); expect(text(c)).toBe('003-     2')
    press(c, 'shiftG', 'rs')
    loadConcatenationProgram(c)
    expect(text(c)).toBe('010- 43 21')
    press(c, 'sst', 'sst', 'sst', 'sst', 'sst', 'sst'); expect(text(c)).toBe('005- 42 44')
    press(c, 'sst', 'sst'); expect(text(c)).toBe('007-  42 b')
    press(c, 'shiftG', 'rs'); expect(c.lcd.prgm).toBe(false)
    type(c, 'FFFE'); c.press('enter'); type(c, 'DDDC'); press(c, 'gsb', 'a')
    expect(text(c)).toBe('Running')
    c.run()
    expect(text(c)).toBe('dddCFFFE h')
    expect(c.wordSize).toBe(32); expect(c.pc).toBe(0)
  })

  it('editing and single step (manual pp. 84–85)', () => {
    const c = new Calculator()
    loadConcatenationProgram(c)
    press(c, 'gto', 'dot', 'd0', 'd0', 'd4'); expect(text(c)).toBe('004-     0')
    press(c, 'bsp', 'bsp'); expect(text(c)).toBe('002-    23')
    c.press('d8'); expect(text(c)).toBe('003-     8')
    expect(c.program.length).toBe(9)
    press(c, 'shiftG', 'rs')
    type(c, '4'); press(c, 'shiftF', 'sto'); type(c, '7'); c.press('enter'); type(c, '6')
    press(c, 'gto', 'a'); expect(c.pc).toBe(1)
    for (let i = 0; i < 7; i++) c.press('sst')
    expect(text(c)).toBe('60 h')
    c.press('sst'); expect(text(c)).toBe('67 h'); expect(c.wordSize).toBe(8)
    c.press('sst'); expect(c.pc).toBe(0)
  })

  it('checksum loop (manual pp. 91–93)', () => {
    const c = new Calculator()
    press(c, 'shiftG', 'rs'); press(c, 'shiftG', 'gto', 'd'); press(c, 'shiftF', 'd3', 'd4')
    press(c, 'shiftF', 'sto'); press(c, 'hex', 'a', 'sto', 'sst'); press(c, 'd0', 'enter')
    press(c, 'shiftG', 'gto', 'd0'); press(c, 'rcl', 'rs'); expect(text(c)).toBe('011- 45 31')
    press(c, 'shiftG', 'd7', 'add', 'swap', 'd0'); press(c, 'shiftG', 'c', 'add', 'swap')
    press(c, 'shiftG', 'hex'); press(c, 'gto', 'd0'); expect(text(c)).toBe('020-  22 0')
    press(c, 'shiftG', 'gsb'); press(c, 'shiftG', 'rs')
    press(c, 'shiftF', 'd3', 'd4'); press(c, 'shiftF', 'sto')
    const values: [Key, Key][] = [
      ['a', 'd1'], ['d7', 'd2'], ['b', 'd3'], ['d1', 'd4'], ['d3', 'd5'],
      ['d', 'd6'], ['a', 'd7'], ['d2', 'd8'], ['d', 'd9'], ['d6', 'a'],
    ]
    for (const [v, r] of values) press(c, v, 'sto', r)
    press(c, 'gsb', 'd'); c.run()
    expect(c.error).toBeNull()
    expect(text(c)).toBe('6 h')
    c.press('swap'); expect(text(c)).toBe('1 h')
  })

  it('conditionals and subroutines', () => {
    const c = new Calculator()
    c.press('dec'); press(c, 'shiftG', 'rs')
    press(c, 'shiftG', 'gto', 'd1'); press(c, 'gsb', 'd2'); press(c, 'd1', 'subtract')
    press(c, 'shiftG', 'dot'); press(c, 'gto', 'd1'); press(c, 'rcl', 'd0'); press(c, 'shiftG', 'gsb')
    press(c, 'shiftG', 'gto', 'd2'); press(c, 'rcl', 'd0', 'd1', 'add', 'sto', 'd0')
    press(c, 'shiftG', 'rollDown'); press(c, 'rollDown', 'rollDown'); press(c, 'shiftG', 'gsb'); press(c, 'shiftG', 'rs')
    type(c, '5'); press(c, 'gsb', 'd1'); c.run()
    expect(c.error).toBeNull(); expect(c.register(0)).toBe(5n); expect(text(c)).toBe('5 d')
    press(c, 'gsb', 'f'); expect(text(c)).toBe('Error 4'); c.press('enter')
  })

  it('subroutine depth and stop', () => {
    const c = new Calculator()
    press(c, 'shiftG', 'rs'); press(c, 'shiftG', 'gto', 'd1'); press(c, 'gsb', 'd1')
    press(c, 'shiftG', 'gto', 'd2'); press(c, 'd7', 'rs', 'd8'); press(c, 'shiftG', 'rs')
    press(c, 'gsb', 'd1'); c.run(); expect(text(c)).toBe('Error 5'); c.press('enter')
    press(c, 'gsb', 'd2'); c.run(); expect(text(c)).toBe('7 h')
    c.press('rs'); c.run(); expect(text(c)).toBe('8 h')
  })

  it('memory allocation', () => {
    const c = new Calculator()
    hold(c, 'shiftF', 'd0'); expect(text(c)).toBe('P-0  r-101')
    press(c, 'shiftG', 'rs', 'd1')
    hold(c, 'shiftF', 'd0'); expect(text(c)).toBe('P-6  r-098')
  })

  it('program lines and status in program mode', () => {
    const c = new Calculator()
    press(c, 'shiftG', 'rs'); press(c, 'sto', 'dot', 'd5'); expect(text(c)).toBe('001-  44 .5')
    press(c, 'shiftF', 'rcl', 'dot'); expect(text(c)).toBe('002-42,45,48')
    hold(c, 'shiftF', 'dot'); expect(text(c)).toBe('2-16-0000')
    expect(c.program.length).toBe(2)
  })

  it('held keys show lines and act on release', () => {
    const c = new Calculator()
    press(c, 'shiftG', 'rs', 'shiftG', 'gto', 'a', 'd1', 'add', 'shiftG', 'gsb', 'shiftG', 'rs')
    press(c, 'd5', 'enter')
    hold(c, 'gsb', 'a')
    expect(text(c)).toBe('001-43,22, A'); expect(c.lcd.prgm).toBe(true); expect(c.running).toBe(false)
    c.keyUp(); expect(c.running).toBe(true)
    c.run(1000); expect(text(c)).toBe('6 h')
    press(c, 'gto', 'a'); hold(c, 'sst'); expect(text(c)).toBe('001-43,22, A')
    c.keyUp(); expect(text(c)).toBe('6 h')
    hold(c, 'sst'); expect(text(c)).toBe('002-     1')
    c.keyUp(); expect(text(c)).toBe('1 h')
    hold(c, 'shiftF', 'dot'); expect(text(c)).toBe('2-16-0000')
    c.keyUp(); expect(text(c)).toBe('1 h')
  })
})

describe('behaviour confirmed against the firmware', () => {
  it('digit entry keeps a position for every key', () => {
    const c = new Calculator()
    press(c, 'd0', 'd0', 'd7'); expect(text(c)).toBe('007 h')
    c.press('enter'); expect(text(c)).toBe('7 h')
    c.press('dec'); type(c, '65535'); expect(text(c)).toBe('-00001 d')
    c.press('d9'); expect(text(c)).toBe('-00001 d')
  })

  it('minus sign shows on numbers wider than the display', () => {
    const c = new Calculator()
    press(c, 'd2', 'd0', 'shiftF', 'sto', 'dec'); type(c, '2147483647'); c.press('chs')
    expect(text(c)).toBe('-47483647 .d')
  })

  it('change sign saves LSTx', () => {
    const c = new Calculator()
    type(c, '8'); press(c, 'chs', 'shiftG', 'enter')
    expect(text(c)).toBe('8 h')
  })

  it('multiply overflow keeps low bits and sign', () => {
    const c = new Calculator()
    press(c, 'd2', 'd0', 'shiftF', 'sto'); type(c, '80000000'); c.press('enter'); type(c, '8'); c.press('multiply')
    expect(text(c)).toBe('80000000 h'); expect(c.flags[5]).toBe(true)
  })

  it("1's complement keeps negative zero", () => {
    const c = new Calculator()
    press(c, 'shiftF', 'd1', 'd5', 'shiftF', 'sto'); type(c, '1F'); c.press('enter'); type(c, 'F'); c.press('multiply')
    expect(text(c)).toBe('1F h'); expect(c.flags[5]).toBe(false)
    press(c, 'shiftG', 'oct'); expect(text(c)).toBe('1F h')
    type(c, '1'); c.press('divide'); expect(text(c)).toBe('1F h')
  })

  it('double remainder fails when the quotient exceeds 64 bits', () => {
    const c = new Calculator()
    press(c, 'shiftF', 'd3', 'd0', 'shiftF', 'sto'); type(c, '1'); c.press('enter')
    type(c, 'FFFFFFFFFFFFFFFF'); c.press('enter'); type(c, '2'); press(c, 'shiftG', 'd9')
    expect(text(c)).toBe('Error 0')
  })

  it('float entry shows what was keyed', () => {
    const c = floatCalculator()
    typeFloat(c, '1234'); expect(text(c)).toBe('1,234')
    c.press('dot'); expect(text(c)).toBe('1,234.'); c.press('enter')
    typeFloat(c, '09'); expect(text(c)).toBe('09'); c.press('enter'); expect(text(c)).toBe('9.0000')
    typeFloat(c, '0'); c.press('chs'); typeFloat(c, '5'); c.press('enter'); expect(text(c)).toBe('5.0000')
  })

  it('float display of small and cut-off numbers', () => {
    const c = floatCalculator('d2')
    typeFloat(c, '.0045'); c.press('enter'); expect(text(c)).toBe('0.005')
    typeFloat(c, '4.28'); press(c, 'shiftF', 'chs'); typeFloat(c, '18'); press(c, 'chs', 'enter')
    expect(text(c)).toBe('4.280000-18')
    press(c, 'shiftF', 'rcl', 'dot'); typeFloat(c, '1.9999999'); c.press('enter')
    expect(text(c)).toBe('1.999999 00')
  })

  it('float entry ends when keyed out of range', () => {
    const c = floatCalculator()
    typeFloat(c, '95'); press(c, 'shiftF', 'chs'); typeFloat(c, '99')
    expect(text(c)).toBe('9.999999 99')
    typeFloat(c, '7'); expect(text(c)).toBe('7')
    c.press('swap'); expect(text(c)).toBe('9.999999 99')
  })

  it('WINDOW still takes its digit in float mode', () => {
    const c = floatCalculator()
    press(c, 'shiftF', 'enter', 'd1'); expect(text(c)).toBe('0.0000')
    typeFloat(c, '5'); expect(text(c)).toBe('5')
  })

  it('first digit too big for a tiny word', () => {
    const c = new Calculator()
    press(c, 'shiftF', 'd3', 'd1', 'shiftF', 'sto', 'oct'); c.press('d4')
    expect(text(c)).toBe('0 o'); c.press('d1'); expect(text(c)).toBe('1 o')
  })

  it('functions end digit entry but inactive ones do not', () => {
    const c = new Calculator()
    type(c, '5'); press(c, 'shiftF', 'dec'); type(c, '1'); expect(text(c)).toBe('1 h')
    c.press('swap'); expect(text(c)).toBe('5 h')
    const f = floatCalculator()
    typeFloat(f, '3'); press(f, 'shiftF', 'a'); typeFloat(f, '5'); expect(text(f)).toBe('35')
  })

  it('scrolling runs past the number and survives storing', () => {
    const c = new Calculator()
    type(c, '5'); c.press('enter'); press(c, 'shiftG', 'rcl'); expect(text(c)).toBe('h.')
    press(c, 'sto', 'd1'); expect(text(c)).toBe('h.')
    press(c, 'shiftF', 'enter', 'd8'); expect(text(c)).toBe('Error 1')
    c.press('shiftF'); expect(text(c)).toBe('h.')
    press(c, 'shiftF', 'd2'); expect(text(c)).toBe('5 h')
  })

  it('the Index register is wider than the word', () => {
    const c = new Calculator()
    press(c, 'd8', 'shiftF', 'sto'); type(c, 'F9'); press(c, 'sto', 'sst')
    press(c, 'd1', 'd0', 'shiftF', 'sto'); press(c, 'rcl', 'sst'); expect(text(c)).toBe('FFF9 h')
    type(c, 'AB'); press(c, 'sto', 'd3'); type(c, 'FFFD'); press(c, 'sto', 'sst', 'rcl', 'rs')
    expect(text(c)).toBe('Ab h')
  })

  it('registers share memory across word sizes', () => {
    const c = new Calculator()
    press(c, 'd8', 'shiftF', 'sto'); type(c, '12'); press(c, 'sto', 'd0'); type(c, '34'); press(c, 'sto', 'd1')
    press(c, 'd4', 'shiftF', 'sto'); press(c, 'rcl', 'd0'); expect(text(c)).toBe('2 h')
    press(c, 'rcl', 'd1'); expect(text(c)).toBe('1 h')
    press(c, 'd0', 'shiftF', 'sto', 'd1', 'd0', 'shiftF', 'sto'); press(c, 'rcl', 'd0')
    expect(text(c)).toBe('3412 h')
  })

  it('messages sit one position in', () => {
    const c = new Calculator()
    press(c, 'd0', 'divide'); expect(text(c)).toBe('Error 0')
    expect(c.lcd.cells[1]!.char).toBe(' '); expect(c.lcd.cells[2]!.char).toBe('E')
  })

  it('ON with point swaps the point and the comma', () => {
    const c = new Calculator()
    press(c, 'shiftF', 'rcl', 'd2'); type(c, '1234'); press(c, 'dot', 'd5', 'enter')
    expect(text(c)).toBe('1,234.50')
    c.keyDown('on'); c.keyDown('dot'); c.keyUp(); c.keyUp(); expect(text(c)).toBe('')
    c.keyDown('on'); c.keyDown('dot'); c.keyUp(); c.keyUp(); expect(text(c)).toBe('1.234,50')
    press(c, 'shiftG', 'rs', 'sto', 'dot', 'd1'); expect(text(c)).toBe('001-  44 ,1')
    press(c, 'shiftG', 'gto', 'd1'); expect(text(c)).toBe('002-43.22. 1')
    press(c, 'shiftG', 'rs', 'bin'); type(c, '101010101'); expect(text(c)).toBe('01010101 .b')
    const saved = Calculator.fromJSON(JSON.parse(JSON.stringify(c)))
    expect(saved.marksSwapped).toBe(true)
    saved.press('on'); saved.keyDown('on'); saved.keyDown('dot'); saved.keyUp(); saved.keyUp()
    press(saved, 'shiftF', 'rcl', 'd2')
    expect(saved.marksSwapped).toBeNull()
  })
})
