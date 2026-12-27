// The infrared printer, as a strip of paper beside the calculator.

import { badType, COMMANDS, fail, type Command } from './commands'
import type { Calculator28 } from './calculator'
import { isDirectory, type Obj } from './objects'

const define = (name: string, command: Command) => (COMMANDS[name] = command)

export const PAPER_WIDTH = 24

/** Prints text; with flag 33 set it waits in the buffer for a CR. */
export function print(c: Calculator28, text: string): void {
  c.printBuffer += text
  if (!c.flag(33)) feed(c)
}

export function feed(c: Calculator28): void {
  const text = c.printBuffer
  c.printBuffer = ''
  for (const line of text.split('\n')) {
    for (let i = 0; i === 0 || i < line.length; i += PAPER_WIDTH) c.paper.push(line.slice(i, i + PAPER_WIDTH))
    if (c.flag(47)) c.paper.push('')
  }
  if (c.paper.length > 500) c.paper.splice(0, c.paper.length - 500)
}

const show = (c: Calculator28, o: Obj) => (o.t === 'str' ? o.v : c.format(o))

define('PR1', (c) => print(c, c.stack.length ? show(c, c.peek(1)) : '[Empty Stack]'))
for (const name of ['PRST', 'PRSTC']) define(name, (c) => {
  if (!c.stack.length) return print(c, '[Empty Stack]')
  for (let level = c.stack.length; level >= 1; level--) print(c, `${level}: ${c.format(c.peek(level))}`)
})
function variables(c: Calculator28, names: string[]): void {
  for (const name of names) {
    const value = c.lookup(name)
    if (value === undefined) return fail('Undefined Name')
    print(c, name)
    print(c, isDirectory(value) ? 'Directory' : show(c, value))
  }
}
define('PRVAR', (c) => {
  const o = c.pop()
  const list = o.t === 'list' ? o.v : [o]
  variables(c, list.map((x) => (x.t === 'name' ? x.v : badType())))
})
define('PRUSR', (c) => print(c, Object.keys(c.directory()).join(' ')))
define('PRMD', (c) => {
  print(c, `Format  ${c.modes.format}${c.modes.format === 'STD' ? '' : ` ${c.modes.digits}`}`)
  print(c, `Base    ${c.modes.base}`)
  print(c, `Angle   ${c.radians ? 'RAD' : 'DEG'}`)
  print(c, `Radix   ${c.modes.comma ? ',' : '.'}`)
  for (const [label, n] of [['UNDO', -30], ['CMD', -29], ['LAST', 31], ['ML', 45]] as const) {
    print(c, `${label.padEnd(8)}${c.flag(Math.abs(n)) === n > 0 ? 'ON' : 'OFF'}`)
  }
})
define('PRLCD', (c) => c.printScreen())
define('CR', (c) => feed(c))
define('TRAC', (c) => {
  c.setFlag(32, !c.flag(32))
  c.message = [`Trace ${c.flag(32) ? 'on' : 'off'}`]
})
