import { expect, it } from 'vitest'
import { Calculator42, KEYS, type Arg, type Key42 } from './calculator'
import { FUNCTIONS } from './functions'
import type { Obj } from './value'

const values: Obj[] = [
  { t: 'real', v: 0 }, { t: 'real', v: 2 }, { t: 'real', v: -3.5 }, { t: 'real', v: 1e300 },
  { t: 'cplx', re: 1, im: -2 }, { t: 'str', v: 'AB' }, { t: 'arr', v: [[1, 2], [3, 4]] }, { t: 'arr', v: [[0]] },
]
const args: Arg[] = [{ n: 0 }, { n: 3 }, { n: 999 }, { name: 'M' }, { name: 'NONE' }, { st: 'X' }, { n: 1, ind: true }]

it('never throws from any function with any argument', () => {
  const broken = new Set<string>()
  for (const [name, f] of Object.entries(FUNCTIONS)) for (const x of values) for (const y of values) for (const arg of f.param ? args : [undefined]) {
    const c = new Calculator42()
    c.vars.set('M', { t: 'arr', v: [[1, 2], [3, 4]] })
    c.indexed = 'M'
    c.i = c.j = 1
    c.x = x
    c.y = y
    try {
      c.command(name, arg, '1')
      for (let k = 0; c.running && !c.keyWait && k < 5; k++) c.resume()
      c.display()
    } catch (error) {
      broken.add(`${name}: ${(error as Error).message}`)
    }
  }
  expect([...broken].slice(0, 25)).toEqual([])
}, 60000)

it('survives random key presses', () => {
  const keys = Object.keys(KEYS) as Key42[]
  const broken = new Set<string>()
  let seed = 1
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  for (let run = 0; run < 400; run++) {
    const c = new Calculator42()
    const log: string[] = []
    try {
      for (let step = 0; step < 300; step++) {
        const pick = random(keys.length + 6)
        const key = keys[pick] ?? 'shift'
        log.push(key)
        if (random(12) === 0) c.type('A')
        else c.press(key)
        for (let k = 0; c.running && !c.keyWait && k < 3; k++) c.resume()
        c.display()
        c.annunciators()
      }
      Calculator42.restore(JSON.parse(JSON.stringify(c))).display()
    } catch (error) {
      broken.add(`${(error as Error).message} after ${log.slice(-8).join(' ')}`)
    }
  }
  expect([...broken].slice(0, 12)).toEqual([])
}, 60000)
