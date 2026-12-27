import { it, expect } from 'vitest'
import { COMMANDS } from './commands'
import './calculator'
import { MENUS } from './menus'
import { STRUCTURE } from './run'
it('has a command behind every menu entry', () => {
  expect(Object.values(MENUS).flat().filter((n) => !COMMANDS[n] && !STRUCTURE.includes(n))).toEqual([])
})
