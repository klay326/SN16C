// HP-28S-style engine, written from the HP-28S Owner's Manual: an unlimited stack of objects, a
// command line, programs, variables in directories and soft-key menus.

import { call, names, num, type Node } from './algebra'
import { algebraic, apply1, apply2, badType, BOTH, COMMANDS, fail, gamma, ONE } from './commands'
import { defaultModes, format, isDirectory, real, type Directory, type Modes, type Obj } from './objects'
import { parseLine, type Words } from './parse'
import { MENUS, type Entry } from './menus'
import { CONSTANT_VALUES, ERROR_NUMBERS, getFlag, MAXR, putFlag } from './modes'
import { Abort, FLOW, isError, run, runProgram, STRUCTURE, type Run } from './run'
import './system'
import './arrays'
import './dist'
import './symbolic'
import './form'
import './units'
import './printer'
import { Digitize, HIGH, WIDE } from './plot'
import { commandCatalog, unitCatalog } from './browse'
import { print } from './printer'

export { gamma, isDirectory }
export type { Directory }

const ALIASES: Record<string, string> = {
  '×': '*', '÷': '/', '−': '-', SQRT: '√', '->ARRY': '→ARRY', 'ARRY->': 'ARRY→', '->LIST': '→LIST', 'LIST->': 'LIST→', '->STR': '→STR', 'STR->': 'STR→',
  '->HMS': '→HMS', 'HMS->': 'HMS→', 'D->R': 'D→R', 'R->D': 'R→D', 'R->C': 'R→C', 'C->R': 'C→R', 'R->P': 'R→P', 'P->R': 'P→R',
  'R->B': 'R→B', 'B->R': 'B→R', '->NUM': '→NUM', '->LCD': '→LCD', 'LCD->': 'LCD→', '<=': '≤', '>=': '≥', '<>': '≠', DDX: '∂', INTEGRATE: '∫', PI: 'π', SUM: 'Σ+', '->': '→',
}

/** Steps run before handing control back to the screen. */
const SLICE = 20_000
/** The most steps allowed where a program cannot be interrupted (inside the solver and the like). */
const LIMIT = 200_000

export interface Task { gen: Run; locals: Record<string, Obj>[]; next?: Obj | null }

/** A screen that takes over the display and keys: the catalogs, FORM and plots. */
export interface App {
  labels(c: Calculator28): string[]
  menuKey(c: Calculator28, index: number, shift: boolean): void
  /** A key other than a menu key or ON. */
  key?(c: Calculator28, key: string, shift: boolean): void
  /** ON: leaving the screen. */
  close?(c: Calculator28): void
  /** The text rows, or nothing when the screen is graphics. */
  rows?(c: Calculator28): string[]
}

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
  lastError = { number: 0, message: '' }
  /** Above zero while evaluating for a number, so constants give their values. */
  numeric = 0

  task: Task | null = null
  halted: Task[] = []
  /** Seconds the running program asked to WAIT. */
  waiting = 0
  keys: string[] = []
  app: App | null = null
  /** The graphics screen, 137 dots by 32, when something has drawn on it. */
  pixels: Uint8Array | null = null
  paper: string[] = []
  printBuffer = ''
  beeps: [number, number][] = []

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

  locals: Record<string, Obj>[] = []
  private taken: Obj[] = []
  private steps = 0
  depth = 0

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
    return getFlag(this, n)
  }

  setFlag(n: number, on: boolean): void {
    putFlag(this, n, on)
  }

  /** A symbolic constant as it evaluates now: itself, or its value. */
  constant(name: string): Obj | null {
    if (name !== 'i' && !(name in CONSTANT_VALUES)) return null
    if (this.flag(35) && this.flag(36) && !this.numeric) return { t: 'name', v: name, quoted: true }
    return name === 'i' ? { t: 'cplx', re: 0, im: 1 } : real(CONSTANT_VALUES[name]!)
  }

  noteError(error: Error): void {
    this.lastError = { number: ERROR_NUMBERS[error.message] ?? 0, message: error.message }
  }

  enterDirectory(name: string, found: Directory): void {
    for (let depth = this.path.length; depth >= 0; depth--) {
      const base = this.path.slice(0, depth)
      if (this.directory(base)[name] === found) return void (this.path = [...base, name])
    }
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
    // PPAR is both a command and the variable it keeps.
    if ((COMMANDS[name] && name !== 'PPAR') || STRUCTURE.includes(name) || name === '__proto__') fail('Name Conflict')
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

  /** EVAL. */
  evaluate(o: Obj): void {
    this.push(o)
    this.command('EVAL')
  }

  settle(node: Node): Obj {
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
        const constant = this.constant(node.v)
        return constant?.t === 'real' ? num(constant.v) : node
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

  /** The value of a function of one unknown, for the root finder, the integrator and plots. */
  sample(o: Obj, unknown: string, x: number): number {
    this.locals.push({ [unknown]: real(x) })
    const height = this.stack.length
    this.numeric++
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
      this.numeric--
      this.locals.pop()
    }
  }

  private result(height: number): number {
    const o = this.stack.length > height ? this.stack.pop()! : fail('Bad Argument Type')
    return o.t === 'real' ? o.v : badType()
  }

  runProgram(items: Obj[]): void {
    this.drain(runProgram(this, items))
  }

  /** Runs to the end at once, where there is no way to pause. */
  drain(gen: Run): void {
    for (const step of gen) {
      if (step.halt) fail('HALT Not Allowed')
      if (++this.steps > LIMIT) fail('Program Too Long')
    }
  }

  /** Starts something that may take a while, pause or halt. */
  launch(gen: Run): void {
    this.depth = 0
    this.task = { gen, locals: this.locals }
    this.advance()
  }

  private advance(): void {
    const task = this.task!
    this.locals = task.locals
    for (let i = 0; i < SLICE; i++) {
      const next = task.gen.next()
      if (next.done) return this.finish()
      if (next.value.halt) {
        task.locals = this.locals
        this.halted.push(task)
        return this.finish()
      }
      if (next.value.wait !== undefined) {
        this.waiting = next.value.wait
        return
      }
    }
  }

  private finish(): void {
    this.task = null
    this.waiting = 0
    this.keys = []
    this.locals = this.halted[this.halted.length - 1]?.locals ?? []
  }

  /** Carries on with a program that is still running. */
  resume(): void {
    if (!this.task) return
    this.waiting = 0
    this.steps = 0
    this.guard(() => this.advance())
  }

  /** SST: runs one step of the last halted program. */
  singleStep(): void {
    const task = this.halted[this.halted.length - 1]
    if (!task) return
    const outer = this.locals
    this.locals = task.locals
    const step = (): Obj | null | undefined => {
      // Skip the pauses that are not steps of the program.
      for (;;) {
        const next = task.gen.next()
        if (next.done) return undefined
        if (next.value.step) return next.value.step
      }
    }
    try {
      const current = task.next ?? step()
      if (current) this.message = [`SST: ${this.format(current)}`.slice(0, 23)]
      task.next = current === undefined ? undefined : step()
      if (task.next === undefined) this.halted.splice(this.halted.indexOf(task), 1)
    } catch (error) {
      this.halted.splice(this.halted.indexOf(task), 1)
      throw error
    } finally {
      task.locals = this.locals
      this.locals = outer
    }
  }

  /** Runs one command, keeping its arguments for LAST. On an error they go back on the stack. */
  command(name: string): void {
    const command = COMMANDS[name]
    if (!command) return fail('Undefined Name')
    if (FLOW[name]) return command(this)
    const outer = this.taken
    const before = this.stack.slice()
    this.taken = []
    try {
      command(this)
      if (name !== 'LAST' && this.taken.length && this.flag(31)) this.lastArgs = this.taken.slice(-3)
    } catch (error) {
      if (isError(error)) {
        // With its flag clear, an exception gives the largest number instead of stopping.
        const soft = error.message === 'Overflow' ? [58, 63] : error.message === 'Infinite Result' ? [59, 64] : null
        if (soft && !this.flag(soft[0]!)) {
          this.setFlag(soft[1]!, true)
          this.stack.push(real(MAXR))
          return
        }
        if (this.flag(31)) this.stack = before
        throw Object.assign(error, { command: (error as { command?: string }).command ?? name })
      }
      throw error
    } finally {
      this.taken = outer
    }
  }

  /** Executes parsed command-line objects at once. */
  execute(objects: Obj[]): void {
    this.drain(run(this, objects, 0, objects.length))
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

  /** Takes in the command line, then runs `then`. `now` runs it all without pausing. */
  private enterLine(then: Obj[] = [], now = false): void {
    let objects = then
    if (this.line !== null) {
      const text = this.line
      // A line that will not parse stays put to be fixed.
      const parsed = this.parse(text)
      if (!this.flag(29)) this.history = [text, ...this.history].slice(0, 4)
      this.clearLine()
      const editing = this.editing
      this.editing = null
      if (editing && parsed.length === 1 && 'name' in editing) this.store(editing.name, parsed[0]!)
      else {
        if (editing && parsed.length === 1) this.pop()
        objects = [...parsed, ...then]
      }
    }
    if (!objects.length) return
    if (now) this.execute(objects)
    else this.launch(run(this, objects, 0, objects.length))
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
  attempt(work: () => void): void {
    this.steps = 0
    this.depth = 0
    this.guard(work)
  }

  private guard(work: () => void): void {
    try {
      work()
    } catch (error) {
      this.taken = []
      this.numeric = 0
      this.finish()
      if (error instanceof Abort) return
      if (error instanceof RangeError) return void (this.message = ['Recursion Too Deep'])
      if (!isError(error)) throw error
      this.noteError(error)
      const name = (error as { command?: string }).command
      this.message = name ? [`${name} Error:`, error.message] : [error.message]
      if (!this.flag(51)) this.beeps.push([1400, 0.075])
    }
    if (!this.path.every((_, i) => isDirectory(this.directory(this.path.slice(0, i))[this.path[i]!]))) this.path = []
  }

  private snapshotForUndo(): void {
    this.undoStack = this.flag(30) ? null : this.stack.slice()
  }

  undo(): void {
    if (this.flag(30)) this.message = ['UNDO Disabled']
    else if (this.undoStack) this.stack = this.undoStack.slice()
  }

  /** A key that names a command: run it, or write it, depending on the entry mode. */
  useCommand(name: string, isFunction: boolean): void {
    if (this.alpha) return this.writeWord(name)
    if (this.algebraicMode && isFunction) {
      return this.write(name === '+' || name === '-' || name === '*' || name === '/' || name === '^' || name === '=' ? name : `${name === 'NEG' ? '-' : name}(`)
    }
    this.attempt(() => {
      this.snapshotForUndo()
      if (STRUCTURE.includes(name)) return fail('Syntax Error')
      const typed = this.line
      // In a name entry a command takes the finished name.
      this.enterLine([{ t: 'cmd', v: name }])
      if (this.flag(32) && !this.task) this.trace(typed, name)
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
      this.enterLine([{ t: 'name', v: name, quoted: false }])
    })
  }

  /** The six labels under the display. */
  labels(): Entry[] {
    if (this.app) return this.app.labels(this).map((label) => ({ label }))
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
    return (MENUS[this.menu] ?? []).map((name) => ({ label: name.replace(/^(UNDO|LAST)M$/, '$1'), command: name }))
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
        else if (!free.includes(name) && !(name in CONSTANT_VALUES)) free.push(name)
      }
    }
    visit(eq, 0)
    const equation = eq.t === 'alg' && 'f' in eq.v && eq.v.f === '='
    const results = equation ? ['LEFT=', 'RT='] : ['EXPR=']
    return [...free.map((name): Entry => ({ label: name, name, kind: 'solver' })), ...results.map((label): Entry => ({ label, kind: 'result' }))]
  }

  /** A menu key; with shift, the SOLVR menu solves for its variable. */
  menuKey(index: number): void {
    if (this.task) return
    this.message = null
    const shift = this.shift
    this.shift = false
    if (this.app) return this.attempt(() => this.app!.menuKey(this, index, shift))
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
        return this.attempt(() => this.enterLine([{ t: 'name', v: o.v, quoted: false }]))
      }
      return this.write(this.format(o))
    }
    if (entry.name !== undefined) return this.useVariable(entry)
    const command = entry.command!
    if (STRUCTURE.includes(command)) return this.writeWord(command)
    this.useCommand(command, ONE.includes(command) || BOTH.includes(command) || command === '∫' || command === '∂')
    // Plots made from the menu can be explored with the cursor.
    if ((command === 'DRAW' || command === 'DRWΣ') && this.pixels && !this.task && !this.message) this.openApp(new Digitize())
  }

  private solverKey(name: string, solve: boolean): void {
    this.attempt(() => {
      this.snapshotForUndo()
      const typed = this.line !== null
      this.enterLine([], true)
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

  openApp(app: App): void {
    this.app = app
  }

  /** PRLCD: the stack as the screen shows it. */
  printScreen(): void {
    const pixels = this.pixels
    if (pixels) {
      const dot = (x: number, y: number) => (x < WIDE && y < HIGH ? pixels[y * WIDE + x]! : 0)
      for (let y = 0; y < HIGH; y += 4) {
        let line = ''
        for (let x = 0; x < WIDE; x += 6) {
          // Six dots wide is three braille cells.
          for (let h = 0; h < 6; h += 2) {
            const bits = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [0, 3], [1, 3]].reduce((s, [dx, dy], i) => s | (dot(x + h + dx!, y + dy!) << i), 0)
            line += String.fromCharCode(0x2800 + bits)
          }
        }
        this.paper.push(line)
      }
      return
    }
    for (let level = 4; level >= 1; level--) {
      const o = this.stack[this.stack.length - level]
      print(this, `${level}: ${o ? this.format(o) : ''}`.slice(0, 24))
    }
  }

  /** Trace printing: what was typed, the key pressed and the result. */
  private trace(typed: string | null, name: string): void {
    if (typed) this.paper.push(typed)
    this.paper.push(name)
    const top = this.stack[this.stack.length - 1]
    if (top) this.paper.push(this.format(top))
  }

  openMenu(name: string): void {
    this.shift = false
    this.message = null
    this.showMenu(name)
  }

  /** Every key except the six menu keys. */
  press(key: string): void {
    if (this.task) {
      if (key === 'on') return this.finish()
      if (this.keys.length < 15) this.keys.push(keyName(key))
      return
    }
    this.message = null
    this.shown = {}
    if (key !== 'shift' && !this.app) this.pixels = null
    if (this.app && key !== 'shift') {
      const shifted = this.shift
      this.shift = false
      if (key === 'on') {
        const app = this.app
        this.app = null
        return void app.close?.(this)
      }
      return this.app.key?.(this, key, shifted)
    }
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
        this.enterLine([], true)
        if (!this.flag(31)) fail('LAST Disabled')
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
    if (this.flag(29)) return void (this.message = ['Command Stack Disabled'])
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
      if (spec.shifted === 'CATALOG') return this.openApp(commandCatalog())
      if (spec.shifted === 'UNITS') return this.openApp(unitCatalog())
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
    // A running program and the special screens take characters as keys.
    if (this.task) return void (this.keys.length < 15 && this.keys.push(text.toUpperCase()))
    if (this.app) return void this.app.key?.(this, text === '+' ? 'add' : `L:${text.toUpperCase()}`, false)
    this.message = null
    this.shown = {}
    this.shift = false
    this.write(text)
  }

  // Display.

  get annunciators(): string[] {
    return [this.task ? '((•))' : '', this.halted.length ? '○' : '', this.shift ? '■ SHIFT' : '', this.alpha ? 'α' : '', this.radians ? '(2π)' : '', this.line !== null && !this.insertMode ? 'REPL' : '', this.path.length ? `{ ${this.path.join(' ')} }` : ''].filter(Boolean)
  }

  toJSON() {
    const { stack, home, path, modes, radians, flags, seed, menu, page, custom, history, paper } = this
    return { stack, home, path, modes, radians, flags, seed, menu, page, custom, history, paper: paper.slice(-500) }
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
    // Unset flags keep their defaults, so holes and nulls stay holes.
    if (Array.isArray(s.flags)) s.flags.forEach((f, i) => { if (typeof f === 'boolean') c.flags[i] = f })
    if (Array.isArray(s.paper)) c.paper = s.paper.filter((x): x is string => typeof x === 'string')
    if (typeof s.seed === 'number' && s.seed >= 1) c.seed = s.seed
    if (typeof s.menu === 'string') c.menu = s.menu
    if (typeof s.page === 'number') c.page = s.page
    if (Array.isArray(s.custom) && s.custom.every(isObj)) c.custom = s.custom
    if (Array.isArray(s.history)) c.history = s.history.filter((x): x is string => typeof x === 'string')
    return c
  }
}

export { apply1, apply2 }

/** What KEY returns for a key pressed while a program runs. */
function keyName(key: string): string {
  if (key.startsWith('L:')) return key.slice(2) === 'space' ? 'SPACE' : key.slice(2) === 'alpha' ? 'α' : key.slice(2).toUpperCase()
  const digit = /^d(\d)$/.exec(key)?.[1]
  if (digit) return digit
  const names: Record<string, string> = { enter: 'ENTER', add: '+', sub: '-', mul: '*', div: '/', back: 'BACKSPACE', point: '.', comma: ',', quote: "'", cursor: 'CURSOR' }
  return names[key] ?? key.toUpperCase()
}

export interface LeftKey { label: string; menu?: string; shifted?: string }

/** The left-hand keyboard, row by row: what each key writes and what shift does. */
export const LEFT: Record<string, LeftKey> = {
  A: { label: 'A', menu: 'ARRAY' }, B: { label: 'B', menu: 'BINARY' }, C: { label: 'C', menu: 'COMPLEX' }, D: { label: 'D', menu: 'STRING' }, E: { label: 'E', menu: 'LIST' }, F: { label: 'F', menu: 'REAL' },
  G: { label: 'G', menu: 'STACK' }, H: { label: 'H', menu: 'STORE' }, I: { label: 'I', menu: 'MEMORY' }, J: { label: 'J', menu: 'ALGEBRA' }, K: { label: 'K', menu: 'STAT' }, L: { label: 'L', menu: 'PRINT' },
  M: { label: 'M', menu: 'CONTRL' }, N: { label: 'N', menu: 'BRANCH' }, O: { label: 'O', menu: 'TEST' }, P: { label: 'P' }, Q: { label: 'Q', shifted: 'CATALOG' }, R: { label: 'R', shifted: 'UNITS' },
  S: { label: 'S', shifted: '≤' }, T: { label: 'T', shifted: '≥' }, U: { label: 'U', shifted: '→' }, V: { label: 'V', shifted: 'Σ' }, W: { label: 'W', shifted: '°' }, X: { label: 'X', shifted: 'µ' },
  Y: { label: 'Y', shifted: '<' }, Z: { label: 'Z', shifted: '>' }, '#': { label: '#', shifted: '"' }, '(': { label: '(', shifted: ')' }, '[': { label: '[', shifted: ']' }, '{': { label: '{', shifted: '}' },
  space: { label: 'SPACE', shifted: 'NEWLINE' }, '«': { label: '«', shifted: '»' }, '=': { label: '=', shifted: '≠' }, lc: { label: 'LC', shifted: '?' }, alpha: { label: 'α', shifted: 'MENUS' },
}
