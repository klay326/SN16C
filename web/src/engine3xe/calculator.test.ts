// Worked examples from the HP-31E and HP-32E Owner's Handbooks.
import { describe, expect, it } from 'vitest'
import { CalculatorE, type KeyE, type Model } from './calculator'

function run(model: Model, script: string, c = new CalculatorE(model)): CalculatorE {
  const e32 = model === '32E'
  const names: Record<string, KeyE[]> = {
    '+': ['add'], '-': ['sub'], '*': ['mul'], '/': ['div'], ENTER: ['enter'], CHS: ['chs'], STO: ['sto'], RCL: ['rcl'], f: ['f'], g: ['g'], 'S+': ['k25'],
    in: e32 ? ['f', 'sub'] : ['f', 'd1'], toC: e32 ? ['g', 'add'] : ['f', 'dot'], toKg: e32 ? ['g', 'mul'] : ['f', 'pct'],
    Q: ['f', 'k21'], Qinv: ['g', 'k21'], LR: ['f', 'sto'], yhat: ['f', 'k22'], xhat: ['g', 'k22'], r: ['g', 'sto'], mean: ['f', 'rcl'],
    fact: ['g', 'k25'], '%S': ['f', 'pct'], CLEAR: ['f', 'chs'], x2y: ['k21'], '.': ['dot'],
  }
  for (const word of script.split(' ').filter(Boolean)) {
    const keys = names[word]
    if (keys) keys.forEach((k) => c.press(k))
    else for (const ch of word) c.press((ch === '.' ? 'dot' : `d${ch}`) as KeyE)
  }
  return c
}

describe('31E', () => {
  it('converts as the handbook does', () => {
    expect(run('31E', '98.6 toC').displayText).toBe('37.0000')
    expect(run('31E', '7 toKg').displayText).toBe('3.1751')
    expect(run('31E', '843 in').displayText).toBe('33.1890')
  })

  it('has four registers with arithmetic', () => {
    const c = run('31E', '5 STO 3 2 STO * 3 RCL 3')
    expect(c.x).toBe(10)
    expect(run('31E', 'RCL 4', c).displayText).toBe('Error 2')
  })

  it('shows the whole mantissa', () => {
    const c = run('31E', '2')
    ;(['k11', 'f', 'enter'] as KeyE[]).forEach((k) => c.press(k))
    expect(c.displayText).toBe('1414213562')
  })
})

describe('32E', () => {
  it('fits the fuel demand line and estimates from it', () => {
    const data = [[696, 1945], [994, 1950], [1330, 1955], [1512, 1960], [1750, 1965], [2162, 1970], [2243, 1971], [2382, 1972], [2484, 1973]]
    const c = run('32E', data.map(([y, x]) => `${y} ENTER ${x} S+`).join(' '))
    expect(c.x).toBe(9)
    expect(run('32E', 'LR', c).displayText).toBe('-118290.6295')
    expect(c.y).toBeCloseTo(61.1612, 4)
    expect(run('32E', 'r', c).displayText).toBe('0.9931')
    expect(run('32E', '1980 yhat', c).displayText).toBe('2808.6264')
    expect(run('32E', '3500 xhat', c).displayText).toBe('1991.3041')
  })

  it('works the normal distribution both ways', () => {
    expect(run('32E', '40 ENTER 35 - 12 / Q').displayText).toBe('0.6615')
    expect(run('32E', '.9 Qinv').displayText).toBe('1.2816')
    expect(run('32E', '.1 Qinv').x).toBeCloseTo(-1.281551566, 8)
  })

  it('finds permutations and percent of sum', () => {
    expect(run('32E', '8 fact').displayText).toBe('40320.0000')
    const c = run('32E', 'CLEAR 5.4 S+ 172.8 S+ 866.7 S+')
    expect(run('32E', '1 S+', new CalculatorE('32E')).x).toBe(1)
    expect(run('32E', '5.4 %S', c).displayText).toBe('0.5168')
  })

  it('keeps fifteen registers and survives a reload', () => {
    const c = run('32E', '7 STO . 5 3 STO 8')
    const d = CalculatorE.fromJSON('32E', JSON.parse(JSON.stringify(c)))
    expect(d.memory[14]).toBe(7)
    expect(d.memory[8]).toBe(3)
  })
})
