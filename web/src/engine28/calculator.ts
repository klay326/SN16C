// HP-28S-style engine, written from the HP-28S Owner's Manual: an unlimited stack of objects, a
// command line, programs, variables in directories and soft-key menus.

import { call, names, num, SyntaxFault, type Node } from './algebra'
import { algebraic, apply1, apply2, badType, BOTH, checked, COMMANDS, fail, Fault, gamma, ONE } from './commands'
import { ArrayFault } from './matrix'
import { defaultModes, format, real, type Modes, type Obj } from './objects'
import { parseLine, type Words } from './parse'
import { MENUS, type Entry } from './menus'
import './system'

export { gamma }
export interface Directory { [name: string]: Obj | Directory }

export const isDirectory = (v: Obj | Directory | undefined): v is Directory => v !== undefined && typeof (v as { t?: unknown }).t !== 'string'

const ALIASES: Record<string, string> = {
  '×': '*', '÷': '/', '−': '-', SQRT: '√', '->ARRY': '→ARRY', 'ARRY->': 'ARRY→', '->LIST': '→LIST', 'LIST->': 'LIST→', '->STR': '→STR', 'STR->': 'STR→',
  '->HMS': '→HMS', 'HMS->': 'HMS→', 'D->R': 'D→R', 'R->D': 'R→D', 'R->C': 'R→C', 'C->R': 'C→R', 'R->P': 'R→P', 'P->R': 'P→R',
  'R->B': 'R→B', 'B->R': 'B→R', '->NUM': '→NUM', '<=': '≤', '>=': '≥', '<>': '≠', DDX: '∂', INTEGRATE: '∫', PI: 'π', SUM: 'Σ+', '->': '→',
}

const CONSTANTS: Record<string, () => Obj> = {
  π: () => real(3.14159265359),
  e: () => real(2.71828182846),
  i: () => ({ t: 'cplx', re: 0, im: 1 }),
}

/** Words that only mean something as part of a program structure. */
const STRUCTURE = ['IF', 'IFERR', 'THEN', 'ELSE', 'END', 'START', 'FOR', 'NEXT', 'STEP', 'DO', 'UNTIL', 'WHILE', 'REPEAT', '→']

const LIMIT = 200_000
const DEPTH = 100

export class Calculator28 {
  stack: Obj[] = []
  home: Directory = {}
  path: string[] = []
  modes: Modes = defaultModes()
  radians = false
  flags: boolean[] = []
  seed = 1
  lastArgs: Obj[] = []
  private undoStack: Obj[] | null = null

  // The command line.
  line: string | null = null
  cursor = 0
  insertMode = true
  alphaLock: boolean | null = null
  history: string[] = []
  private editing: { level: true } | { name: string } | null = null

  shift = false
  menu: string | null = null
  page = 0
  cursorKeys = false
  view = 0
  message: string[] | null = null
  /** Lines a program has put up with DISP. */
  shown: Record<number, string> = {}
  custom: Obj[] = []

  private locals: Record<string, Obj>[] = []
  private taken: Obj[] = []
  private steps = 0
  private depth = 0

  // The stack.

  push(...objects: Obj[]): void {
    if (this.stack.length + objects.length > 2000) fail('Insufficient Memory')
    this.stack.push(...objects)
  }

  need(n: number): void {
    if (this.stack.length < n) fail('Too Few Arguments')
  }

  take(n: number): Obj[] {
    if (n < 0) return fail('Bad Argument Value')
    this.need(n)
    const taken = this.stack.splice(this.stack.length - n, n)
    this.taken.unshift(...taken)
    return taken
  }

  pop(): Obj {
    return this.take(1)[0]!
  }

  /** A copy of the object at a level, counting from 1 at the bottom of the screen. */
  peek(level: number): Obj {
    if (level < 1) return fail('Bad Argument Value')
    this.need(level)
    return this.stack[this.stack.length - level]!
  }

  number(): number {
    const o = this.pop()
    return o.t === 'real' ? o.v : badType()
  }

  integer(): number {
    return Math.round(this.number())
  }

  count(): number {
    const n = this.integer()
    return n >= 0 ? n : fail('Bad Argument Value')
  }

  name(): string {
    const o = this.pop()
    return o.t === 'name' ? o.v : badType()
  }

  binary(v: bigint): Obj {
    return { t: 'bin', v: BigInt.asUintN(this.modes.wordSize, v).toString() }
  }

  get angleFactor(): number {
    return this.radians ? 1 : Math.PI / 180
  }

  flag(n: number): boolean {
    return n === 60 ? this.radians : this.flags[n] ?? false
  }

  setFlag(n: number, on: boolean): void {
    if (n === 60) this.radians = on
    else this.flags[n] = on
  }

  format(o: Obj): string {
    return format(o, this.modes)
  }

  // Variables and directories.

  directory(path = this.path): Directory {
    let d = this.home
    for (const part of path) d = d[part] as Directory
    return d
  }

  /** Looks up a variable in the current directory, then in each parent. */
  lookup(name: string): Obj | Directory | undefined {
    for (let depth = this.path.length; depth >= 0; depth--) {
      const found = this.directory(this.path.slice(0, depth))
      if (Object.prototype.hasOwnProperty.call(found, name)) return found[name]
    }
    return undefined
  }

  local(name: string): Obj | undefined {
    for (let i = this.locals.length - 1; i >= 0; i--) {
      if (Object.prototype.hasOwnProperty.call(this.locals[i], name)) return this.locals[i]![name]
    }
    return undefined
  }

  store(name: string, value: Obj): void {
    for (let i = this.locals.length - 1; i >= 0; i--) {
      if (Object.prototype.hasOwnProperty.call(this.locals[i], name)) return void (this.locals[i]![name] = value)
    }
    if (COMMANDS[name] || STRUCTURE.includes(name) || name === '__proto__') fail('Name Conflict')
    const d = this.directory()
    if (isDirectory(d[name])) fail('Directory Exists')
    // New variables go to the front of the USER menu.
    if (d[name]) d[name] = value
    else this.replaceDirectory({ [name]: value, ...d })
  }

  replaceDirectory(contents: Directory): void {
    if (!this.path.length) this.home = contents
    else this.directory(this.path.slice(0, -1))[this.path[this.path.length - 1]!] = contents
  }

  variable(name: string): Obj {
    const found = this.local(name) ?? this.lookup(name)
    if (found === undefined) return fail('Undefined Name')
    return isDirectory(found) ? badType() : found
  }

  /** The object itself, or what a name refers to. */
  contents(o: Obj): Obj {
    return o.t === 'name' ? this.variable(o.v) : o
  }

  // Evaluation.

  /** What an unquoted name does. */
  private evaluateName(name: string): void {
    const local = this.local(name)
    if (local) return this.push(local)
    const found = this.lookup(name)
    if (found === undefined) {
      const constant = CONSTANTS[name]
      return this.push(constant ? constant() : { t: 'name', v: name, quoted: true })
    }
    if (isDirectory(found)) {
      // Naming a directory makes it current.
      for (let depth = this.path.length; depth >= 0; depth--) {
        const base = this.path.slice(0, depth)
        if (this.directory(base)[name] === found) return void (this.path = [...base, name])
      }
      return
    }
    if (found.t === 'prog') return this.runProgram(found.v)
    if (found.t === 'name') return this.evaluate(found)
    this.push(found)
  }

  /** EVAL. */
  evaluate(o: Obj): void {
    if (o.t === 'name') return this.evaluateName(o.v)
    if (o.t === 'prog') return this.runProgram(o.v)
    if (o.t === 'alg') return this.push(this.settle(this.reduce(o.v, 0)))
    if (o.t === 'cmd') return this.command(o.v)
    this.push(o)
  }

  private settle(node: Node): Obj {
    return 'n' in node ? real(node.n) : 'v' in node ? { t: 'name', v: node.v, quoted: true } : algebraic(node)
  }

  /** Puts in the values of variables and works out what has become numeric. */
  reduce(node: Node, level: number, unknown?: string): Node {
    if (level > 20) return fail('Circular Reference')
    if ('n' in node) return node
    if ('v' in node) {
      if (node.v === unknown) return node
      const local = this.local(node.v)
      const value = local ?? this.lookup(node.v)
      if (value === undefined) {
        const constant = node.v === 'π' ? 3.14159265359 : node.v === 'e' ? 2.71828182846 : null
        return constant === null ? node : num(constant)
      }
      if (isDirectory(value)) return badType()
      if (value.t === 'real') return num(value.v)
      if (value.t === 'alg') return this.reduce(value.v, level + 1, unknown)
      if (value.t === 'name') return this.reduce({ v: value.v }, level + 1, unknown)
      if (value.t === 'prog') {
        this.runProgram(value.v)
        const result = this.stack.pop()
        return result?.t === 'real' ? num(result.v) : result?.t === 'alg' ? result.v : badType()
      }
      return badType()
    }
    const a = node.a.map((x) => this.reduce(x, level, unknown))
    if (!a.every((x) => 'n' in x)) return { f: node.f, a }
    const values = a.map((x) => (x as { n: number }).n)
    if (node.f === '=') return { f: '=', a }
    // A user function is a program that takes its arguments from the stack.
    const user = this.lookup(node.f)
    if (user && !isDirectory(user) && user.t === 'prog') {
      this.push(...values.map(real))
      this.runProgram(user.v)
    } else {
      const command = COMMANDS[node.f === 'neg' ? 'NEG' : node.f]
      if (!command) return fail('Undefined Name')
      this.push(...values.map(real))
      command(this)
    }
    const result = this.stack.pop()
    if (result?.t === 'real') return num(result.v)
    return result?.t === 'alg' ? result.v : fail('Non-Real Result')
  }

  /** The value of a function of one unknown, for the root finder and the integrator. */
  sample(o: Obj, unknown: string, x: number): number {
    this.locals.push({ [unknown]: real(x) })
    const height = this.stack.length
    try {
      if (o.t === 'prog') this.runProgram(o.v)
      else if (o.t === 'alg' || o.t === 'name') {
        let node: Node = o.t === 'alg' ? o.v : { v: o.v }
        if (o.t === 'name' && o.v !== unknown) {
          const value = this.variable(o.v)
          if (value.t === 'prog') {
            this.runProgram(value.v)
            return this.result(height)
          }
          node = value.t === 'alg' ? value.v : value.t === 'real' ? num(value.v) : badType()
        }
        if ('f' in node && node.f === '=') node = call('-', node.a[0]!, node.a[1]!)
        const reduced = this.reduce(node, 0)
        return 'n' in reduced ? reduced.n : fail('Undefined Name')
      } else if (o.t === 'real') return o.v
      else return badType()
      return this.result(height)
    } finally {
      this.locals.pop()
    }
  }

  private result(height: number): number {
    const o = this.stack.length > height ? this.stack.pop()! : fail('Bad Argument Type')
    return o.t === 'real' ? o.v : badType()
  }

  runProgram(items: Obj[]): void {
    if (++this.depth > DEPTH) fail('Recursion Too Deep')
    const height = this.locals.length
    try {
      this.run(items, 0, items.length)
    } finally {
      this.depth--
      this.locals.length = height
    }
  }

  /** The index of the word that closes (or divides) the structure open at `from`. */
  private find(items: Obj[], from: number, stops: string[]): number {
    let nested = 0
    for (let i = from; i < items.length; i++) {
      const o = items[i]!
      if (o.t !== 'cmd') continue
      if (nested === 0 && stops.includes(o.v)) return i
      if (['IF', 'IFERR', 'START', 'FOR', 'DO', 'WHILE'].includes(o.v)) nested++
      else if (nested > 0 && ['END', 'NEXT', 'STEP'].includes(o.v)) nested--
    }
    return fail('Syntax Error')
  }

  private test(): boolean {
    const o = this.pop()
    return o.t === 'real' ? o.v !== 0 : badType()
  }

  private tick(): void {
    if (++this.steps > LIMIT) fail('Program Too Long')
  }

  private run(items: Obj[], from: number, to: number): void {
    let i = from
    while (i < to) {
      this.tick()
      const o = items[i]!
      if (o.t === 'name') {
        if (o.quoted) this.push(o)
        else this.evaluateName(o.v)
        i++
        continue
      }
      if (o.t !== 'cmd') {
        this.push(o)
        i++
        continue
      }
      switch (o.v) {
        case 'IF': case 'IFERR': {
          const then = this.find(items, i + 1, ['THEN'])
          const split = this.find(items, then + 1, ['ELSE', 'END'])
          const end = items[split]!.t === 'cmd' && (items[split] as { v: string }).v === 'ELSE' ? this.find(items, split + 1, ['END']) : split
          let yes: boolean
          if (o.v === 'IF') {
            this.run(items, i + 1, then)
            yes = this.test()
          } else {
            // IFERR runs the THEN part when the test part ends in an error.
            const locals = this.locals.length
            yes = false
            try {
              this.run(items, i + 1, then)
            } catch (error) {
              if (!(error instanceof Fault || error instanceof ArrayFault || error instanceof SyntaxFault)) throw error
              this.locals.length = locals
              yes = true
            }
          }
          if (yes) this.run(items, then + 1, split)
          else if (split !== end) this.run(items, split + 1, end)
          i = end + 1
          break
        }
        case 'START': case 'FOR': {
          const [first, last] = this.take(2) as [Obj, Obj]
          if (first.t !== 'real' || last.t !== 'real') return badType()
          let body = i + 1
          let counter: string | null = null
          if (o.v === 'FOR') {
            const v = items[body]
            if (v?.t !== 'name') return fail('Syntax Error')
            counter = v.v
            body++
          }
          const end = this.find(items, body, ['NEXT', 'STEP'])
          const stepping = (items[end] as { v: string }).v === 'STEP'
          let value = first.v
          for (;;) {
            this.tick()
            if (counter) this.locals.push({ [counter]: real(value) })
            this.run(items, body, end)
            if (counter) this.locals.pop()
            const by = stepping ? this.number() : 1
            value = checked(value + by)
            if (by >= 0 ? value > last.v : value < last.v) break
          }
          i = end + 1
          break
        }
        case 'DO': {
          const until = this.find(items, i + 1, ['UNTIL'])
          const end = this.find(items, until + 1, ['END'])
          do {
            this.tick()
            this.run(items, i + 1, until)
            this.run(items, until + 1, end)
          } while (!this.test())
          i = end + 1
          break
        }
        case 'WHILE': {
          const repeat = this.find(items, i + 1, ['REPEAT'])
          const end = this.find(items, repeat + 1, ['END'])
          for (;;) {
            this.tick()
            this.run(items, i + 1, repeat)
            if (!this.test()) break
            this.run(items, repeat + 1, end)
          }
          i = end + 1
          break
        }
        case '→': {
          // Local variables: names, then the program or expression that uses them.
          const locals: string[] = []
          let j = i + 1
          for (; j < to; j++) {
            const v = items[j]!
            if (v.t !== 'name' || v.quoted) break
            locals.push(v.v)
          }
          const body = items[j]
          if (!locals.length || (body?.t !== 'prog' && body?.t !== 'alg')) return fail('Syntax Error')
          const values = this.take(locals.length)
          this.locals.push(Object.fromEntries(locals.map((n, k) => [n, values[k]!])))
          if (body.t === 'prog') this.run(body.v, 0, body.v.length)
          else this.evaluate(body)
          this.locals.pop()
          i = j + 1
          break
        }
        default:
          if (STRUCTURE.includes(o.v)) return fail('Syntax Error')
          this.command(o.v)
          i++
      }
    }
  }

  /** Runs one command, keeping its arguments for LAST. On an error they go back on the stack. */
  command(name: string): void {
    const command = COMMANDS[name]
    if (!command) return fail('Undefined Name')
    const outer = this.taken
    const before = this.stack.slice()
    this.taken = []
    try {
      command(this)
      if (name !== 'LAST' && this.taken.length) this.lastArgs = this.taken.slice(-3)
    } catch (error) {
      if (error instanceof Fault || error instanceof ArrayFault) {
        this.stack = before
        throw Object.assign(error, { command: (error as { command?: string }).command ?? name })
      }
      throw error
    } finally {
      this.taken = outer
    }
  }

  /** Executes parsed command-line objects, as ENTER does. */
  execute(objects: Obj[]): void {
    this.run(objects, 0, objects.length)
  }

  // Parsing.

  readonly words: Words = {
    command: (word) => {
      const upper = word.toUpperCase()
      const name = ALIASES[upper] ?? ALIASES[word] ?? (COMMANDS[word] ? word : COMMANDS[upper] ? upper : STRUCTURE.includes(upper) ? upper : undefined)
      return name
    },
    isFunction: (name) => ONE.includes(name) || BOTH.includes(name) || this.lookup(name) !== undefined,
  }

  parse(text: string): Obj[] {
    return parseLine(text, this.words, this.modes)
  }

  // The command line.

  /** True when the cursor is inside quotes, so function keys write their names. */
  get algebraicMode(): boolean {
    if (this.line === null) return false
    return (this.line.slice(0, this.cursor).split("'").length - 1) % 2 === 1
  }

  /** True when keys write their names into the line: asked for with α, or inside a program. */
  get alpha(): boolean {
    if (this.alphaLock !== null) return this.alphaLock
    if (this.line === null) return false
    const before = this.line.slice(0, this.cursor)
    return before.split('«').length > before.split('»').length
  }

  write(text: string): void {
    const line = this.line ?? ''
    if (this.line === null) this.cursor = 0
    const skip = this.insertMode ? 0 : text.length
    this.line = line.slice(0, this.cursor) + text + line.slice(this.cursor + skip)
    this.cursor += text.length
  }

  /** A command name set off with spaces, for program entry. */
  private writeWord(word: string): void {
    const before = (this.line ?? '').slice(0, this.line === null ? 0 : this.cursor)
    this.write(`${before && !/[\s«{[]$/.test(before) ? ' ' : ''}${word} `)
  }

  private enterLine(): boolean {
    if (this.line === null) return true
    const text = this.line
    // A line that will not parse stays put to be fixed.
    const objects = this.parse(text)
    this.history = [text, ...this.history].slice(0, 4)
    this.clearLine()
    const editing = this.editing
    this.editing = null
    if (editing && objects.length === 1) {
      if ('name' in editing) {
        this.store(editing.name, objects[0]!)
        return true
      }
      this.pop()
    }
    this.execute(objects)
    return true
  }

  private clearLine(): void {
    this.line = null
    this.cursor = 0
    this.alphaLock = null
  }

  private edit(o: Obj, target: { level: true } | { name: string }): void {
    this.line = o.t === 'str' || o.t === 'prog' || o.t === 'alg' || o.t === 'name' || o.t === 'cmd' ? this.format(o) : format(o, { ...this.modes, format: 'STD' })
    this.cursor = 0
    this.editing = target
  }

  // Keys.

  /** Runs a user action, showing any error. */
  private attempt(work: () => void): void {
    this.steps = 0
    this.depth = 0
    try {
      work()
    } catch (error) {
      this.locals = []
      this.taken = []
      if (!(error instanceof Fault || error instanceof ArrayFault || error instanceof SyntaxFault)) {
        if (!(error instanceof RangeError)) throw error
        this.message = ['Recursion Too Deep']
        return
      }
      const name = (error as { command?: string }).command
      this.message = name ? [`${name} Error:`, error.message] : [error.message]
    }
    if (!this.path.every((_, i) => isDirectory(this.directory(this.path.slice(0, i))[this.path[i]!]))) this.path = []
  }

  private snapshotForUndo(): void {
    this.undoStack = this.stack.slice()
  }

  undo(): void {
    if (this.undoStack) this.stack = this.undoStack.slice()
  }

  /** A key that names a command: run it, or write it, depending on the entry mode. */
  useCommand(name: string, isFunction: boolean): void {
    if (this.alpha) return this.writeWord(name)
    if (this.algebraicMode && isFunction) {
      return this.write(name === '+' || name === '-' || name === '*' || name === '/' || name === '^' || name === '=' ? name : `${name === 'NEG' ? '-' : name}(`)
    }
    this.attempt(() => {
      this.snapshotForUndo()
      // In a name entry a command takes the finished name.
      this.enterLine()
      if (STRUCTURE.includes(name)) return fail('Syntax Error')
      this.command(name)
    })
  }

  private useVariable(entry: Entry): void {
    const name = entry.name!
    const found = this.directory()[name]
    if (found === undefined) return
    if (this.alpha) return this.writeWord(name)
    if (this.algebraicMode) return this.write(name)
    this.attempt(() => {
      this.snapshotForUndo()
      this.enterLine()
      this.evaluateName(name)
    })
  }

  /** The six labels under the display. */
  labels(): Entry[] {
    const all = this.entries()
    if (!all.length) return []
    const pages = Math.ceil(all.length / 6)
    const page = ((this.page % pages) + pages) % pages
    return all.slice(page * 6, page * 6 + 6)
  }

  private entries(): Entry[] {
    if (this.menu === null || this.cursorKeys) return []
    if (this.menu === 'USER') {
      return Object.entries(this.directory()).map(([name, v]) => ({ label: name, name, kind: isDirectory(v) ? 'directory' : 'variable' }))
    }
    if (this.menu === 'CUSTOM') return this.custom.map((o) => ({ label: o.t === 'name' || o.t === 'cmd' ? o.v : this.format(o), object: o }))
    if (this.menu === 'SOLVR') return this.solverEntries()
    return (MENUS[this.menu] ?? []).map((name) => ({ label: name, command: name }))
  }

  private solverEntries(): Entry[] {
    const eq = this.lookup('EQ')
    if (!eq || isDirectory(eq)) return []
    const free: string[] = []
    const visit = (o: Obj, depth: number) => {
      if (depth > 10) return
      const list = o.t === 'alg' ? names(o.v) : o.t === 'name' ? [o.v] : o.t === 'prog' ? o.v.flatMap((x) => (x.t === 'name' ? [x.v] : x.t === 'alg' ? names(x.v) : [])) : []
      for (const name of list) {
        const value = this.lookup(name)
        if (value && !isDirectory(value) && (value.t === 'alg' || value.t === 'prog')) visit(value, depth + 1)
        else if (!free.includes(name) && !CONSTANTS[name]) free.push(name)
      }
    }
    visit(eq, 0)
    const equation = eq.t === 'alg' && 'f' in eq.v && eq.v.f === '='
    const results = equation ? ['LEFT=', 'RT='] : ['EXPR=']
    return [...free.map((name): Entry => ({ label: name, name, kind: 'solver' })), ...results.map((label): Entry => ({ label, kind: 'result' }))]
  }

  /** A menu key; with shift, the SOLVR menu solves for its variable. */
  menuKey(index: number): void {
    this.message = null
    const shift = this.shift
    this.shift = false
    const entry = this.labels()[index]
    if (!entry) {
      // With no menu showing, the top row moves the cursor.
      return this.cursorKey(index, shift)
    }
    if (entry.kind === 'solver') return this.solverKey(entry.name!, shift)
    if (entry.kind === 'result') return this.solverResult(entry.label)
    if (entry.object) {
      const o = entry.object
      if (o.t === 'cmd') return this.useCommand(o.v, ONE.includes(o.v) || BOTH.includes(o.v))
      if (o.t === 'name') {
        if (this.alpha) return this.writeWord(o.v)
        return this.attempt(() => {
          this.enterLine()
          this.evaluateName(o.v)
        })
      }
      return this.write(this.format(o))
    }
    if (entry.name !== undefined) return this.useVariable(entry)
    const command = entry.command!
    if (STRUCTURE.includes(command)) return this.writeWord(command)
    this.useCommand(command, ONE.includes(command) || BOTH.includes(command) || command === '∫' || command === '∂')
  }

  private solverKey(name: string, solve: boolean): void {
    this.attempt(() => {
      this.snapshotForUndo()
      const typed = this.line !== null
      this.enterLine()
      const current = this.lookup(name)
      if (solve) {
        const guess = current && !isDirectory(current) ? current : real(1)
        this.push(this.variable('EQ'), { t: 'name', v: name, quoted: true }, guess)
        this.command('ROOT')
        const root = this.pop()
        this.store(name, root)
        this.push(root)
        this.message = [`${name}: ${this.format(root)}`, 'Zero']
      } else if (typed || this.stack.length) {
        const value = this.pop()
        this.store(name, value)
        this.message = [`${name}: ${this.format(value)}`]
      } else fail('Too Few Arguments')
    })
  }

  private solverResult(label: string): void {
    this.attempt(() => {
      const eq = this.variable('EQ')
      let o = eq
      if (eq.t === 'alg' && 'f' in eq.v && eq.v.f === '=') o = algebraic(eq.v.a[label === 'RT=' ? 1 : 0]!)
      this.snapshotForUndo()
      this.evaluate(o)
    })
  }

  private cursorKey(index: number, shift: boolean): void {
    if (this.line === null) return
    const end = this.line.length
    switch (index) {
      case 0:
        if (shift) {
          this.line = this.line.slice(this.cursor)
          this.cursor = 0
        } else this.insertMode = !this.insertMode
        return
      case 1:
        this.line = this.line.slice(0, this.cursor) + (shift ? '' : this.line.slice(this.cursor + 1))
        return
      case 2: case 4: this.cursor = shift || index === 2 ? 0 : Math.max(0, this.cursor - 1); return
      case 3: case 5: this.cursor = shift || index === 3 ? end : Math.min(end, this.cursor + 1); return
    }
  }

  private showMenu(name: string): void {
    this.menu = name
    this.page = 0
    this.cursorKeys = false
  }

  openMenu(name: string): void {
    this.shift = false
    this.message = null
    this.showMenu(name)
  }

  /** Every key except the six menu keys. */
  press(key: string): void {
    this.message = null
    this.shown = {}
    if (key === 'shift') {
      this.shift = !this.shift
      return
    }
    const shift = this.shift
    this.shift = false
    if (key.startsWith('L:')) return this.leftKey(key.slice(2), shift)
    switch (key) {
      case 'mode': return this.showMenu(shift ? 'MODE' : this.menu ?? 'MODE')
      case 'cursor':
        if (shift) return this.showMenu('MODE')
        this.cursorKeys = !this.cursorKeys
        return
      case 'trig': return this.showMenu(shift ? 'LOGS' : 'TRIG')
      case 'solv': return this.showMenu(shift ? 'PLOT' : 'SOLVE')
      case 'user': return this.showMenu(shift ? 'CUSTOM' : 'USER')
      case 'next':
        this.page += shift ? -1 : 1
        return
      case 'enter':
        if (shift) {
          if (this.line === null && this.stack.length) this.edit(this.peek(1), { level: true })
          return
        }
        return this.attempt(() => {
          this.snapshotForUndo()
          if (this.line !== null) this.enterLine()
          else if (this.stack.length) this.command('DUP')
        })
      case 'chs':
        if (shift) return void (this.view = Math.min(Math.max(0, this.stack.length - 1), this.view + 1))
        if (this.line === null) return this.useCommand('NEG', true)
        return this.changeSign()
      case 'eex':
        if (shift) return void (this.view = Math.max(0, this.view - 1))
        return this.write(/[\d.]$/.test((this.line ?? '').slice(0, this.cursor)) && this.line !== null ? 'E' : '1E')
      case 'drop':
        return this.useCommand(shift ? 'ROLL' : 'DROP', false)
      case 'back':
        if (shift) return this.useCommand('SWAP', false)
        if (this.line !== null && this.cursor > 0) {
          this.line = this.line.slice(0, this.cursor - 1) + this.line.slice(this.cursor)
          this.cursor--
          if (!this.line) this.clearLine()
        }
        return
      case 'quote':
        if (shift) return this.visit()
        return this.write("'")
      case 'sto': return this.useCommand(shift ? 'RCL' : 'STO', false)
      case 'eval': return this.useCommand(shift ? '→NUM' : 'EVAL', false)
      case 'on':
        this.shown = {}
        this.view = 0
        if (shift) return
        this.editing = null
        return this.clearLine()
      case 'comma':
        if (shift) return this.useCommand('CONVERT', false)
        return this.write(this.modes.comma ? '.' : ',')
      case 'point':
        if (shift) return this.writeSymbol('π', 'π')
        return this.write(this.modes.comma ? ',' : '.')
      case 'd0':
        if (shift) return this.useCommand('CLEAR', false)
        return this.write('0')
      case 'div': return shift ? this.useCommand('INV', true) : this.useCommand('/', true)
      case 'mul': return this.useCommand(shift ? '^' : '*', true)
      case 'sub': return this.useCommand(shift ? '√' : '-', true)
      case 'add': return this.useCommand(shift ? 'SQ' : '+', true)
    }
    const digit = /^d([1-9])$/.exec(key)?.[1]
    if (!digit) return
    if (!shift) return this.write(digit)
    switch (digit) {
      case '7': return this.recallLine()
      case '8': return void this.undo()
      case '9': return this.attempt(() => {
        this.snapshotForUndo()
        this.enterLine()
        this.push(...this.lastArgs)
      })
      case '4': return this.useCommand('PURGE', false)
      case '5': return this.useCommand('∫', true)
      case '6': return this.useCommand('∂', true)
      case '1': return this.useCommand('CONT', false)
      case '2': return this.useCommand('%', true)
      case '3': return this.useCommand('%CH', true)
    }
  }

  private writeSymbol(symbol: string, command: string): void {
    if (this.alpha || this.algebraicMode) return this.write(symbol)
    this.useCommand(command, false)
  }

  private recallLine(): void {
    const at = this.line === null ? -1 : this.history.indexOf(this.line)
    const next = this.history[(at + 1) % Math.max(1, this.history.length)]
    if (next === undefined) return
    this.line = next
    this.cursor = next.length
  }

  private changeSign(): void {
    const before = this.line!.slice(0, this.cursor)
    const rest = this.line!.slice(this.cursor)
    const exponent = /(\d\.?E)(-?)(\d*)$/.exec(before)
    const number = /(^|[^\w.])(-?)(\d*\.?\d*)$/.exec(before)
    let next = before
    if (exponent) next = before.slice(0, before.length - exponent[2]!.length - exponent[3]!.length) + (exponent[2] ? '' : '-') + exponent[3]
    else if (number && (number[3] || number[2])) next = before.slice(0, before.length - number[2]!.length - number[3]!.length) + (number[2] ? '' : '-') + number[3]
    else next = `${before}-`
    this.line = next + rest
    this.cursor = next.length
  }

  private visit(): void {
    this.attempt(() => {
      if (this.line === null) return
      const [o] = this.parse(this.line)
      this.clearLine()
      if (o?.t !== 'name') return badType()
      this.edit(this.variable(o.v), { name: o.v })
    })
  }

  /** The alphabetic keys of the left keyboard: a letter, or with shift a menu. */
  private leftKey(id: string, shift: boolean): void {
    const spec = LEFT[id]
    if (!spec) return
    if (shift) {
      if (spec.menu) return this.showMenu(spec.menu)
      if (spec.shifted === 'NEWLINE') return this.write(' ')
      if (spec.shifted === 'MENUS') return
      if (spec.shifted) {
        if (/^[<>≠≤≥]$/.test(spec.shifted)) return this.writeSymbol(spec.shifted, spec.shifted)
        return this.write(spec.shifted)
      }
      return
    }
    if (id === 'space') return this.write(' ')
    if (id === 'alpha') return void (this.alphaLock = !this.alpha)
    if (id === 'lc') return void (this.flags[0] = !this.flags[0])
    if (id === '=') return this.writeSymbol('=', '=')
    if (/^[A-Z]$/.test(id)) return this.write(this.flags[0] ? id.toLowerCase() : id)
    this.write(id)
  }

  /** A character from the computer keyboard. */
  type(text: string): void {
    this.message = null
    this.shown = {}
    this.shift = false
    this.write(text)
  }

  // Display.

  get annunciators(): string[] {
    return [this.shift ? '■ SHIFT' : '', this.alpha ? 'α' : '', this.radians ? '(2π)' : '', this.line !== null && !this.insertMode ? 'REPL' : '', this.path.length ? `{ ${this.path.join(' ')} }` : ''].filter(Boolean)
  }

  toJSON() {
    const { stack, home, path, modes, radians, flags, seed, menu, page, custom, history } = this
    return { stack, home, path, modes, radians, flags, seed, menu, page, custom, history }
  }

  static restore(raw: unknown): Calculator28 {
    const c = new Calculator28()
    const s = (raw ?? {}) as Record<string, unknown>
    const isObj = (o: unknown): o is Obj => typeof o === 'object' && o !== null && typeof (o as { t?: unknown }).t === 'string'
    if (Array.isArray(s.stack) && s.stack.every(isObj)) c.stack = s.stack
    if (typeof s.home === 'object' && s.home) c.home = s.home as Directory
    if (Array.isArray(s.path)) c.path = s.path as string[]
    if (!c.path.every((_, i) => isDirectory(c.directory(c.path.slice(0, i))[c.path[i]!]))) c.path = []
    Object.assign(c.modes, s.modes)
    c.radians = s.radians === true
    if (Array.isArray(s.flags)) c.flags = s.flags.map(Boolean)
    if (typeof s.seed === 'number' && s.seed >= 1) c.seed = s.seed
    if (typeof s.menu === 'string') c.menu = s.menu
    if (typeof s.page === 'number') c.page = s.page
    if (Array.isArray(s.custom) && s.custom.every(isObj)) c.custom = s.custom
    if (Array.isArray(s.history)) c.history = s.history.filter((x): x is string => typeof x === 'string')
    return c
  }
}

export { apply1, apply2 }

export interface LeftKey { label: string; menu?: string; shifted?: string }

/** The left-hand keyboard, row by row: what each key writes and what shift does. */
export const LEFT: Record<string, LeftKey> = {
  A: { label: 'A', menu: 'ARRAY' }, B: { label: 'B', menu: 'BINARY' }, C: { label: 'C', menu: 'COMPLEX' }, D: { label: 'D', menu: 'STRING' }, E: { label: 'E', menu: 'LIST' }, F: { label: 'F', menu: 'REAL' },
  G: { label: 'G', menu: 'STACK' }, H: { label: 'H', menu: 'STORE' }, I: { label: 'I', menu: 'MEMORY' }, J: { label: 'J', menu: 'ALGEBRA' }, K: { label: 'K', menu: 'STAT' }, L: { label: 'L' },
  M: { label: 'M', menu: 'CONTRL' }, N: { label: 'N', menu: 'BRANCH' }, O: { label: 'O', menu: 'TEST' }, P: { label: 'P' }, Q: { label: 'Q' }, R: { label: 'R' },
  S: { label: 'S', shifted: '≤' }, T: { label: 'T', shifted: '≥' }, U: { label: 'U', shifted: '→' }, V: { label: 'V', shifted: 'Σ' }, W: { label: 'W', shifted: '°' }, X: { label: 'X', shifted: 'µ' },
  Y: { label: 'Y', shifted: '<' }, Z: { label: 'Z', shifted: '>' }, '#': { label: '#', shifted: '"' }, '(': { label: '(', shifted: ')' }, '[': { label: '[', shifted: ']' }, '{': { label: '{', shifted: '}' },
  space: { label: 'SPACE', shifted: 'NEWLINE' }, '«': { label: '«', shifted: '»' }, '=': { label: '=', shifted: '≠' }, lc: { label: 'LC', shifted: '?' }, alpha: { label: 'α', shifted: 'MENUS' },
}
