// The command and unit catalogs.

import { COMMANDS } from './commands'
import type { App, Calculator28 } from './calculator'
import { STRUCTURE } from './run'
import { UNITS } from './units'

class Catalog implements App {
  private at = 0

  constructor(private items: string[], private describe: (name: string) => string[]) {}

  labels(): string[] {
    return ['NEXT', 'PREV', '', '', 'FETCH', 'QUIT']
  }

  private move(by: number): void {
    this.at = (this.at + by + this.items.length) % this.items.length
  }

  menuKey(c: Calculator28, index: number): void {
    if (index === 0) this.move(1)
    else if (index === 1) this.move(-1)
    else if (index === 4) {
      c.app = null
      c.write(this.items[this.at]!)
    } else if (index === 5) c.app = null
  }

  /** A letter jumps to the first entry that starts with it. */
  key(_: Calculator28, key: string): void {
    const letter = key.startsWith('L:') ? key.slice(2) : key
    const found = this.items.findIndex((n) => n.toUpperCase().startsWith(letter.toUpperCase()))
    if (letter.length === 1 && found >= 0) this.at = found
    else if (key === 'next') this.move(1)
  }

  rows(): string[] {
    return [...this.describe(this.items[this.at]!), '', '', ''].slice(0, 4)
  }
}

export const commandCatalog = (): App => new Catalog([...new Set([...Object.keys(COMMANDS), ...STRUCTURE])].sort(), (name) => [name])

export const unitCatalog = (): App =>
  new Catalog(UNITS.map((u) => u.name), (name) => {
    const u = UNITS.find((x) => x.name === name)!
    return [`${u.name}  ${u.title}`.slice(0, 23), `${String(u.value).replace(/^0\./, '.').toUpperCase()}`, u.of]
  })
