import { describe, expect, it } from 'vitest'
import { Calculator17, KEYS, type Key17 } from './calculator'

/** Words: numbers are keyed, [LABEL] presses a menu key, other words are keys. */
function run(words: string, c = new Calculator17()): Calculator17 {
  for (const word of words.match(/\[[^\]]+\]|\{[^}]*\}|\S+/g) ?? []) {
    if (word.startsWith('[')) {
      const label = word.slice(1, -1)
      const index = c.labels().indexOf(label)
      if (index < 0) throw new Error(`no ${label} in ${c.menu}: ${c.labels()}`)
      c.menuKey(index)
    } else if (word.startsWith('{')) for (const ch of word.slice(1, -1)) c.type(ch)
    else if (/^-?\d+(\.\d+)?$/.test(word)) {
      for (const ch of word.replace('-', '')) c.press((ch === '.' ? 'dot' : `d${ch}`) as Key17)
      if (word.startsWith('-')) c.press('chs')
    } else c.press(word as Key17)
  }
  return c
}
const shown = (c: Calculator17) => c.lines(1)[0]

describe('arithmetic and business menus', () => {
  it('does RPN', () => {
    expect(shown(run('12 enter 3 add 2 mul'))).toBe('30.00')
    expect(shown(run('200 enter 27 pct'))).toBe('54.00')
  })
  it('percent change and markup, as in the manual', () => {
    const c = run('[BUS] [%CHG] 90000 [OLD] 95000 [NEW] [%CH]')
    expect(shown(c)).toBe('%CH=5.56')
    expect(shown(run('12 [%CH] [NEW]', c))).toBe('NEW=100,800.00')
    expect(shown(run('[BUS] [MU%C] 4.60 [PRICE] 4.10 [COST] [M%C]'))).toBe('M%C=12.20')
    expect(shown(run('12 exit', run('[BUS]')))).toBe('12.00')
  })
  it('solves a car loan', () => {
    const c = run('[FIN] [TVM] 36 [N] 10.5 [I%YR] 7250 [PV] 1500 [PV] 0 [FV]')
    run('7250 [PV] [PMT]', c)
    expect(shown(c)).toBe('PMT=-235.64')
  })
  it('amortizes', () => {
    const c = run('[FIN] [TVM] 360 [N] 10 [I%YR] 65000 [PV] 0 [FV] [PMT] [OTHER] [AMRT] 12 [#P] [INT]')
    expect(shown(c)).toBe('INT=-6,483.76')
    expect(shown(run('[BAL]', c))).toBe('BAL=64,638.72')
  })
  it('converts interest rates', () => {
    expect(shown(run('[FIN] [ICNV] [PER] 4 [P] 6.7 [NOM%] [EFF%]'))).toBe('EFF%=6.87')
    expect(shown(run('[FIN] [ICNV] [CONT] 6.65 [NOM%] [EFF%]'))).toBe('EFF%=6.88')
  })
  it('evaluates cash flows', () => {
    const c = run('[FIN] [CFLO] -40000 input 4700 input 1 input 7000 input 1 input 7500 input 1 input 8000 input 2 input 10000 input 1 input')
    expect(c.lines(1)[0]).toBe('FLOW(6)=?')
    run('[CALC] [IRR%]', c)
    const rate = c.x
    run('10 [I%] [NPV]', c)
    expect(rate).toBeGreaterThan(0)
    expect(c.x).toBeLessThan(0)
  })
  it('depreciates', () => {
    const c = run('[FIN] [DEPRC] 10000 [BASIS] 500 [SALV] 5 [LIFE] [MORE] 2 [YR#] [SL]')
    expect(shown(c)).toBe('SL=1,900.00')
  })
  it('prices a bond at par', () => {
    const c = run('[FIN] [BOND] 6.042025 [SETT] 6.042030 [MAT] 7 [CPN%] [MORE] 7 [YLD%] [PRICE]')
    expect(shown(c)).toBe('PRICE=100.00')
    expect(shown(run('[YLD%]', run('100 [PRICE]', c)))).toBe('YLD%=7.00')
  })
  it('keeps lists and statistics', () => {
    const c = run('[SUM] 2 input 4 input 9 input [CALC] [TOTAL]')
    expect(shown(c)).toBe('TOTAL=15.00')
    expect(shown(run('[MEDN]', c))).toBe('MEDN=4.00')
  })
  it('counts days', () => {
    expect(shown(run('[TIME] [CALC] 1.012025 [DATE1] 12.312025 [DATE2] [DAYS]'))).toBe('DAYS=364.00')
  })
  it('solves typed equations', () => {
    const c = run('[SOLVE] [NEW] {SALES=UNITS×PRICE} input [CALC]')
    expect(c.labels().slice(0, 3)).toEqual(['SALES', 'UNITS', 'PRICE'])
    run('1000 [SALES] 4 [PRICE] [UNITS]', c)
    expect(shown(c)).toBe('UNITS=250.00')
    const loan = run('[SOLVE] [NEW] {0=PV+PMT×USPV(I:N)+FV×SPPV(I:N)} input [CALC] 36 [N] 1 [I] 1000 [PV] 0 [FV] [PMT]')
    expect(shown(loan)).toBe('PMT=-33.21')
    expect(shown(run('[I]', run('-40 [PMT]', loan)))).toMatch(/^I=2\./)
  })
  it('survives saving and random keys', () => {
    const keys = Object.keys(KEYS) as Key17[]
    let seed = 7
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let r = 0; r < 600; r++) {
      const c = new Calculator17()
      for (let step = 0; step < 300; step++) {
        const pick = random(keys.length + 30)
        if (pick < keys.length) c.press(keys[pick]!)
        else if (pick < keys.length + 24) c.menuKey(random(6))
        else if (pick < keys.length + 27) c.type('AN=1('[random(5)]!)
        else c.press('shift')
        c.lines(1)
        c.lines(3)
        c.labels()
        c.annunciators()
      }
      Calculator17.restore(JSON.parse(JSON.stringify(c))).lines(3)
    }
  }, 60000)
})
