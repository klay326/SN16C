import { expect, it } from 'vitest'
import './calculator'
import { FUNCTIONS } from './functions'
import { MENUS } from './menus'

it('has a function behind every menu entry', () => {
  expect(Object.values(MENUS).flat().filter((n) => n && !n.startsWith('>') && !FUNCTIONS[n])).toEqual([])
})
