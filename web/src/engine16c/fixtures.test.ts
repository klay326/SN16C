// Replays key sequences recorded from the 16C's own firmware (see SN16CTests/FirmwareTests.swift)
// and checks the TypeScript engine shows the same thing, position for position, after every key.
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Calculator, isKey, lcdAnnunciators, lcdDisplayText } from './calculator'

const here = dirname(fileURLToPath(import.meta.url))
const fixtureDir = resolve(here, '../../../SN16CTests/Fixtures')

const FIXTURES = [
  'integer', 'float', 'conversion', 'conversion-rounding',
  'program-entry', 'program-run', 'registers-and-display',
]

function firstMismatch(keys: string[], entries: string[]): string | null {
  if (keys.length !== entries.length) return `fixture has ${entries.length} entries for ${keys.length} keys`
  const calc = new Calculator()
  for (let step = 0; step < keys.length; step++) {
    const name = keys[step]!
    if (!isKey(name)) return `unknown key ${name}`
    calc.keyDown(name)
    const heldDisplay = lcdDisplayText(calc.lcd)
    const heldAnn = lcdAnnunciators(calc.lcd)
    calc.keyUp()
    if (calc.running) calc.run(200_000)
    const shown = lcdDisplayText(calc.lcd)
    const ann = lcdAnnunciators(calc.lcd)

    const fields = entries[step]!.split('|')
    if (shown !== fields[0] || ann !== fields[1]) {
      return `step ${step + 1} (${name}): firmware "${fields[0]}" [${fields[1]}], web "${shown}" [${ann}]`
    }
    if (fields.length === 5 && (heldDisplay !== fields[2] || heldAnn !== fields[3])) {
      return `step ${step + 1} (${name}) while held: firmware "${fields[2]}" [${fields[3]}], web "${heldDisplay}" [${heldAnn}]`
    }
  }
  return null
}

let total = 0

describe('matches the recorded 16C firmware', () => {
  for (const name of FIXTURES) {
    it(name, () => {
      const lines = readFileSync(resolve(fixtureDir, `${name}.txt`), 'utf8')
        .split('\n')
        .filter((l) => l.length > 0)
      const problems: string[] = []
      let sequences = 0
      let known: string | null = null
      let index = 0
      while (index < lines.length) {
        const line = lines[index]!
        if (line.startsWith('#')) {
          index += 1
          continue
        }
        if (line.startsWith('!')) {
          known = line.slice(2)
          index += 1
          continue
        }
        const keys = line.split(' ')
        const entries = lines[index + 1]!.split('\t')
        index += 2
        sequences += 1
        const mismatch = firstMismatch(keys, entries)
        if (known !== null) {
          if (mismatch === null) problems.push(`no longer differs (${known}):\n  ${line}`)
        } else if (mismatch !== null) {
          problems.push(`${mismatch}\n  ${line}`)
        }
        known = null
      }
      total += sequences
      expect(sequences).toBeGreaterThan(0)
      expect(problems.length, `${problems.length} of ${sequences} disagree:\n${problems.slice(0, 5).join('\n')}`).toBe(0)
    })
  }
})

it('replayed every recorded sequence', () => {
  expect(total).toBe(3204)
})
