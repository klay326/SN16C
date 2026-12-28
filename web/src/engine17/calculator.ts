// HP-17BII-style business calculator engine in RPN mode, written from the HP-17BII Owner's
// Manual. The 19BII page uses the same engine with its larger screen and letter keys.

import { days, days360, dateFromDays, encodeDate, parseDate, weekday, type DateParts } from '../engine12c/calendar'
import { depreciation, irr, npv, solveTvm, type CashFlow, type TvmTarget } from '../engine12c/finance'
import { parse, solve, SolveError, variablesIn, type Lists } from './solver'

export type Key17 =
  | 'sto' | 'rcl' | 'pct' | 'dsp' | 'eex' | 'exit'
  | 'input' | 'rdn' | 'swap' | 'chs' | 'back'
  | 'up' | 'd7' | 'd8' | 'd9' | 'div'
  | 'down' | 'd4' | 'd5' | 'd6' | 'mul'
  | 'shift' | 'd1' | 'd2' | 'd3' | 'sub'
  | 'clr' | 'd0' | 'dot' | 'enter' | 'add'

/** What each key does: unshifted, shifted. */
export const KEYS: Record<Key17, [string, string]> = {
  sto: ['STO', 'PRINT'], rcl: ['RCL', 'MATH'], pct: ['%', '%'], dsp: ['DSP', 'MODES'], eex: ['E', 'E'], exit: ['EXIT', 'MAIN'],
  input: ['INPUT', 'INPUT'], rdn: ['R↓', '√x'], swap: ['x≷y', 'x²'], chs: ['+/−', 'yˣ'], back: ['←', 'CLEAR DATA'],
  up: ['▲', 'R↑'], d7: ['7', ''], d8: ['8', ''], d9: ['9', ''], div: ['÷', '1/x'],
  down: ['▼', ''], d4: ['4', ''], d5: ['5', ''], d6: ['6', ''], mul: ['×', ''],
  shift: ['', ''], d1: ['1', ''], d2: ['2', ''], d3: ['3', ''], sub: ['−', ''],
  clr: ['CLR', 'OFF'], d0: ['0', ''], dot: ['.', 'SHOW'], enter: ['ENTER', 'LAST'], add: ['+', ''],
}
export const TOP_KEYS = ['menu0', 'menu1', 'menu2', 'menu3', 'menu4', 'menu5']

interface Item { label: string; run: () => void }
interface NumberList { name: string; values: number[] }
interface FlowList { name: string; flows: number[]; times: number[] }
export interface Equation { text: string }

class Fault extends Error {}
const fail = (message: string): never => {
  throw new Fault(message)
}
const PARENT: Record<string, string> = {
  BUS: 'MAIN', FIN: 'MAIN', SUM: 'MAIN', TIME: 'MAIN', SOLVE: 'MAIN', CURRX: 'MAIN', '%CHG': 'BUS', '%TOTL': 'BUS', 'MU%C': 'BUS', 'MU%P': 'BUS',
  TVM: 'FIN', ICNV: 'FIN', CFLO: 'FIN', BOND: 'FIN', DEPRC: 'FIN', 'TVM OTHER': 'TVM', AMRT: 'TVM OTHER', PER: 'ICNV', CONT: 'ICNV',
  'BOND TYPE': 'BOND', 'BOND MORE': 'BOND', 'DEPRC MORE': 'DEPRC', 'CFLO CALC': 'CFLO', 'CFLO GET': 'CFLO', 'SUM CALC': 'SUM', 'SUM GET': 'SUM',
  STATS: 'SUM CALC', 'STATS MORE': 'STATS', 'FRCST X': 'STATS', 'FRCST Y': 'FRCST X', FRCST: 'SUM CALC', MODL: 'FRCST', 'SIZE': 'SUM CALC',
  'TIME CALC': 'TIME', 'TIME SET': 'TIME', 'SOLVE CALC': 'SOLVE', PRINT: 'MAIN', MATH: 'MAIN', MODES: 'MAIN', ALPHA: 'SOLVE',
}
const TITLES: Record<string, string> = { 'MU%C': 'MARKUP AS % OF COST', 'MU%P': 'MARKUP AS % OF PRICE', '%CHG': 'PERCENT CHANGE', '%TOTL': 'PERCENT OF TOTAL', BOND: 'BOND', DEPRC: 'DEPRECIATION', CURRX: 'CURRENCY' }
export const LETTER_GROUPS = ['ABCDE', 'FGHI', 'JKLM', 'NOPQ', 'RSTUV', 'WXYZ', '=()+-×÷^:', '<>≤≥≠%#$Σ_']

export class Calculator17 {
  x = 0
  y = 0
  z = 0
  t = 0
  lastx = 0
  lift = false
  entry: string | null = null
  /** The next menu variable key stores X rather than calculating. */
  armed = false
  shift = false
  decimals = 2
  comma = false
  dayFirst = false
  hours24 = false
  registers = Array<number>(10).fill(0)
  menu = 'MAIN'
  page = 0
  /** A name for the number shown, such as PMT=. */
  caption = ''
  message: string | null = null
  pending: '' | 'STO' | 'RCL' | 'DSP' = ''
  operator = ''
  vars = new Map<string, number>()
  perYear = 12
  begin = false
  amortPayments = 12
  amortPeriod = 0
  amort: { interest: number; principal: number; balance: number } | null = null
  bond = { actual: true, semi: true }
  decline = 200
  cflo: FlowList[] = [{ name: '', flows: [], times: [] }]
  flowAt = 0
  flowList = 0
  askTimes = false
  timesMode = true
  sums: NumberList[] = [{ name: '', values: [] }]
  sumAt = 0
  sumList = 0
  statX = 0
  statY = 0
  model: 'LIN' | 'LOG' | 'EXP' | 'PWR' = 'LIN'
  equations: Equation[] = []
  eqAt = 0
  /** Text being typed: an equation or a list name. */
  text: { for: 'equation' | 'cflo' | 'sum'; value: string; at: number | null } | null = null
  group: string | null = null
  paper: string[] = []
  clock: () => Date = () => new Date()

  // ----- numbers

  private checked(v: number): number {
    if (Number.isNaN(v)) return fail('MATH ERROR')
    if (Math.abs(v) > 9.99999999999e499 || !Number.isFinite(v)) return fail('OVERFLOW')
    return v === 0 ? 0 : Number(v.toPrecision(12))
  }

  format(v: number, places = this.decimals): string {
    let text = places < 0 ? String(Number(v.toPrecision(12))) : v.toFixed(places)
    if (text.includes('e') || Math.abs(v) >= 1e12 || (v !== 0 && places >= 0 && Number(text) === 0)) {
      text = v.toExponential(Math.max(0, places < 0 ? 11 : places)).replace('e+', 'ᴇ').replace('e', 'ᴇ')
    } else {
      const [whole, part] = text.split('.')
      text = whole!.replace(/\B(?=(\d{3})+$)/g, ',') + (part === undefined ? '' : `.${part}`)
    }
    return this.comma ? text.replace(/[.,]/g, (c) => (c === '.' ? ',' : '.')) : text
  }

  private put(v: number, caption = ''): void {
    if (this.lift) {
      this.t = this.z
      this.z = this.y
      this.y = this.x
    }
    this.x = this.checked(v)
    this.lift = true
    this.caption = caption
    this.armed = true
  }
  /** A menu's answer: shown, and left on the stack for arithmetic. */
  private answer(name: string, v: number): void {
    this.put(v, `${name}=`)
    this.armed = false
  }
  private unary(v: number): void {
    const next = this.checked(v)
    this.lastx = this.x
    this.x = next
    this.lift = true
    this.caption = ''
    this.armed = true
  }
  private binary(op: string): void {
    const [a, b] = [this.y, this.x]
    if (op === '÷' && b === 0) return fail('MATH ERROR')
    const v = this.checked(op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : op === '÷' ? a / b : a ** b)
    this.lastx = b
    this.x = v
    this.y = this.z
    this.z = this.t
    this.lift = true
    this.caption = ''
    this.armed = true
  }

  private finishEntry(): void {
    if (this.entry === null) return
    this.entry = null
    this.lift = true
  }
  private type_(ch: string): void {
    if (this.entry === null) {
      if (this.lift) {
        this.t = this.z
        this.z = this.y
        this.y = this.x
      }
      this.entry = ''
    }
    let next = this.entry
    if (ch === 'E') {
      if (next.includes('E')) return
      next = `${next || '1'}E`
    } else if (ch === '.') {
      if (/[.E]/.test(next)) return
      next = `${next || '0'}.`
    } else next += ch
    if (next.replace(/E.*$/, '').replace(/\D/g, '').length > 12 || /E-?\d{4}/.test(next)) return
    const value = Number(next.replace(/E-?$/, ''))
    if (!Number.isFinite(value)) return
    this.entry = next
    this.x = value
    this.caption = ''
    this.armed = true
  }

  // ----- variables

  private get(name: string): number {
    return this.vars.get(name) ?? 0
  }
  private set(name: string, v: number): void {
    this.vars.set(name, v)
  }
  /** A menu variable key: stores a number just keyed, otherwise calculates. */
  private variable(name: string, calculate?: () => number, shown = name): Item {
    return {
      label: shown,
      run: () => {
        this.finishEntry()
        if (this.pending === 'RCL') {
          this.pending = ''
          return this.put(this.get(name), `${shown}=`)
        }
        if (this.armed || !calculate) {
          if (!this.armed) return void (this.caption = `${shown}=`, this.put(this.get(name), `${shown}=`), (this.armed = false))
          this.set(name, this.x)
          this.caption = `${shown}=`
          this.armed = false
        } else {
          const v = this.checked(calculate())
          this.set(name, v)
          this.answer(shown, v)
        }
      },
    }
  }
  private go(menu: string): void {
    this.finishEntry()
    this.menu = menu
    this.page = 0
    this.armed = false
    this.text = null
    this.group = null
    this.amort = menu === 'AMRT' ? this.amort : null
  }
  private link(label: string, menu = label): Item {
    return { label, run: () => this.go(menu) }
  }
  private action(label: string, run: () => void): Item {
    return {
      label,
      run: () => {
        this.finishEntry()
        run()
      },
    }
  }
  private blank: Item = { label: '', run: () => {} }

  // ----- business, money and dates

  private tvm(target: TvmTarget): number {
    const rate = this.get('I%YR') / this.perYear
    const v = solveTvm(target, this.get('N'), rate, this.get('PV'), this.get('PMT'), this.get('FV'), this.begin)
    if (v === null) return fail('NO SOLUTION')
    return target === 'i' ? v * this.perYear : v
  }
  private amortize(count: number): void {
    const rate = this.get('I%YR') / this.perYear / 100
    const places = this.decimals < 0 ? 12 : this.decimals
    const round = (v: number) => Number(v.toFixed(places))
    let balance = this.amort && this.amortPeriod ? this.amort.balance : this.get('PV')
    const payment = round(this.get('PMT'))
    let interest = 0
    let principal = 0
    for (let k = 0; k < count; k++) {
      this.amortPeriod++
      const due = this.begin && this.amortPeriod === 1 ? 0 : round(-balance * rate)
      const paid = payment - due
      interest = round(interest + due)
      principal = round(principal + paid)
      balance = round(balance + paid)
    }
    this.amort = { interest, principal, balance }
  }

  private date(name: string): DateParts {
    return parseDate(this.get(name), this.dayFirst) ?? fail('INVALID DATE')
  }
  private today(): DateParts {
    const d = this.clock()
    return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }
  }

  private coupon(maturity: DateParts, settle: DateParts) {
    const months = this.bond.semi ? 6 : 12
    const back = (k: number): DateParts => {
      const index = maturity.year * 12 + maturity.month - 1 - k * months
      const year = Math.floor(index / 12)
      const month = index - year * 12 + 1
      const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
      const end = new Date(Date.UTC(maturity.year, maturity.month, 0)).getUTCDate()
      return { year, month, day: maturity.day === end ? last : Math.min(maturity.day, last) }
    }
    let n = 0
    while (days(back(n)) > days(settle)) n++
    return { n, previous: back(n), next: back(n - 1) }
  }
  private bondPrice(yld: number): { price: number; accrued: number } {
    const settle = this.date('SETT')
    const maturity = this.date('MAT')
    if (days(settle) >= days(maturity)) return fail('INVALID DATE')
    const { n, previous, next } = this.coupon(maturity, settle)
    const per = this.bond.semi ? 2 : 1
    const period = this.bond.actual ? days(next) - days(previous) : 360 / per
    const elapsed = this.bond.actual ? days(settle) - days(previous) : days360(previous, settle)
    const cp = this.get('CPN%') / per
    const call = this.get('CALL') || 100
    const r = yld / 100 / per
    const fraction = (period - elapsed) / period
    const accrued = (cp * elapsed) / period
    if (n === 1) return { price: (call + cp) / (1 + fraction * r) - accrued, accrued }
    let p = call / (1 + r) ** (n - 1 + fraction)
    for (let j = 1; j <= n; j++) p += cp / (1 + r) ** (j - 1 + fraction)
    return { price: p - accrued, accrued }
  }
  private bondYield(): number {
    const target = this.get('PRICE')
    let [low, high] = [-50, 1000]
    for (let k = 0; k < 200; k++) {
      const middle = (low + high) / 2
      if (this.bondPrice(middle).price > target) low = middle
      else high = middle
    }
    if (Math.abs(this.bondPrice(low).price - target) > 0.001) return fail('NO SOLUTION')
    return low
  }

  private depreciate(method: number): void {
    this.finishEntry()
    const d = depreciation(method, this.get('BASIS'), this.get('SALV'), this.get('LIFE'), this.get('YR#'), this.decline)
    if (!d) return fail('INVALID DATA')
    this.set('RDV', this.checked(d.remaining))
    this.answer(['SL', 'SOYD', 'DB'][method]!, d.amount)
  }

  // ----- cash flows

  private get flows(): FlowList {
    return this.cflo[this.flowList]!
  }
  private cashFlows(): { first: number; rest: CashFlow[] } {
    const { flows, times } = this.flows
    if (!flows.length) return fail('CFLO LIST EMPTY')
    return { first: flows[0]!, rest: flows.slice(1).map((amount, k) => ({ amount, count: times[k + 1] ?? 1 })) }
  }
  private periods(): number {
    return this.cashFlows().rest.reduce((n, f) => n + f.count, 0)
  }
  private netPresent(): number {
    const { first, rest } = this.cashFlows()
    return npv(first, rest, this.get('I%'))
  }

  // ----- lists of numbers and statistics

  private list(index = this.sumList): number[] {
    return this.sums[index]!.values
  }
  private stats(): { sorted: number[]; total: number; mean: number; n: number } {
    const values = this.list()
    if (!values.length) return fail('SUM LIST EMPTY')
    const total = values.reduce((a, b) => a + b, 0)
    return { sorted: [...values].sort((a, b) => a - b), total, mean: total / values.length, n: values.length }
  }
  private pairs(): [number, number][] {
    const [xs, ys] = [this.list(this.statX), this.list(this.statY)]
    if (xs.length !== ys.length || xs.length < 2) return fail('UNEQUAL LISTS')
    return xs.map((v, k) => [v, ys[k]!])
  }
  private line(): { m: number; b: number; r: number } {
    const logX = this.model === 'LOG' || this.model === 'PWR'
    const logY = this.model === 'EXP' || this.model === 'PWR'
    const data = this.pairs().map(([x, y]) => {
      if ((logX && x <= 0) || (logY && y <= 0)) return fail('INVALID FOR MODEL')
      return [logX ? Math.log(x) : x, logY ? Math.log(y) : y]
    })
    const n = data.length
    const sum = (f: (p: number[]) => number) => data.reduce((s, p) => s + f(p), 0)
    const [sx, sy, sxx, syy, sxy] = [sum((p) => p[0]!), sum((p) => p[1]!), sum((p) => p[0]! ** 2), sum((p) => p[1]! ** 2), sum((p) => p[0]! * p[1]!)]
    const vx = n * sxx - sx * sx
    const vy = n * syy - sy * sy
    if (vx === 0) return fail('MATH ERROR')
    const m = (n * sxy - sx * sy) / vx
    return { m, b: (sy - m * sx) / n, r: vy === 0 ? 1 : (n * sxy - sx * sy) / Math.sqrt(vx * vy) }
  }
  private forecast(want: 'X' | 'Y'): number {
    const { m, b } = this.line()
    const logX = this.model === 'LOG' || this.model === 'PWR'
    const logY = this.model === 'EXP' || this.model === 'PWR'
    if (want === 'Y') {
      const x = this.get('X-EST')
      const y = m * (logX ? Math.log(x) : x) + b
      return logY ? Math.exp(y) : y
    }
    const y = this.get('Y-EST')
    const x = ((logY ? Math.log(y) : y) - b) / m
    return logX ? Math.exp(x) : x
  }

  // ----- the solver

  private lists(): Lists {
    const flow = (name: string) => this.cflo.find((l) => l.name === name) ?? fail('NO SUCH LIST')
    const sum = (name: string) => this.sums.find((l) => l.name === name) ?? fail('NO SUCH LIST')
    const parts = (v: number) => parseDate(v, this.dayFirst) ?? fail('INVALID DATE')
    return {
      flow: (n, k) => flow(n).flows[k] ?? 0,
      times: (n, k) => flow(n).times[k] ?? 1,
      flows: (n) => Math.max(0, flow(n).flows.length - 1),
      item: (n, k) => sum(n).values[k - 1] ?? 0,
      items: (n) => sum(n).values.length,
      today: () => encodeDate(this.today(), this.dayFirst),
      now: () => this.clock().getHours() + this.clock().getMinutes() / 100 + this.clock().getSeconds() / 10000,
      days: (a, b, basis) => {
        const [p, q] = [parts(a), parts(b)]
        return basis === 2 ? days360(p, q) : basis === 3 ? days(q) - days(p) - (leapDays(q) - leapDays(p)) : days(q) - days(p)
      },
      addDays: (d, n) => encodeDate(dateFromDays(days(parts(d)) + Math.trunc(n)), this.dayFirst),
    }
  }
  private solveItems(): Item[] {
    const equation = this.equations[this.eqAt]
    if (!equation) return []
    return variablesIn(equation.text).map((name) =>
      this.variable(name, () => solve(equation.text, name, this.vars, this.lists())))
  }

  // ----- the menus

  items(): Item[] {
    const v = (name: string, f?: () => number, shown = name) => this.variable(name, f, shown)
    const link = (label: string, menu?: string) => this.link(label, menu)
    const act = (label: string, run: () => void) => this.action(label, run)
    const none = this.blank
    if (this.text) {
      if (this.group) return [...this.group].map((ch) => act(ch, () => this.type(ch)))
      return [...LETTER_GROUPS.map((g) => act(g.slice(0, 5), () => void (this.group = g))), act('SPACE', () => this.type(' '))]
    }
    switch (this.menu) {
      case 'MAIN': return [link('BUS'), link('FIN'), link('SUM'), link('TIME'), link('SOLVE'), link('CURRX')]
      case 'BUS': return [link('%CHG'), link('%TOTL'), link('MU%C'), link('MU%P')]
      case '%CHG': return [v('OLD', () => this.get('NEW') / (1 + this.get('%CH') / 100)), v('NEW', () => this.get('OLD') * (1 + this.get('%CH') / 100)), v('%CH', () => ((this.get('NEW') - this.get('OLD')) / this.get('OLD')) * 100)]
      case '%TOTL': return [v('TOTAL', () => (this.get('PART') / this.get('%T')) * 100), v('PART', () => (this.get('TOTAL') * this.get('%T')) / 100), v('%T', () => (this.get('PART') / this.get('TOTAL')) * 100)]
      case 'MU%C': return [v('COST', () => this.get('PRICE') / (1 + this.get('M%C') / 100)), v('PRICE', () => this.get('COST') * (1 + this.get('M%C') / 100)), v('M%C', () => ((this.get('PRICE') - this.get('COST')) / this.get('COST')) * 100)]
      case 'MU%P': return [v('COST', () => this.get('PRICE') * (1 - this.get('M%P') / 100)), v('PRICE', () => this.get('COST') / (1 - this.get('M%P') / 100)), v('M%P', () => ((this.get('PRICE') - this.get('COST')) / this.get('PRICE')) * 100)]
      case 'FIN': return [link('TVM'), link('ICNV'), link('CFLO'), link('BOND'), link('DEPRC')]
      case 'TVM': return [v('N', () => this.tvm('n')), v('I%YR', () => this.tvm('i')), v('PV', () => this.tvm('pv')), v('PMT', () => this.tvm('pmt')), v('FV', () => this.tvm('fv')), link('OTHER', 'TVM OTHER')]
      case 'TVM OTHER': return [
        act('P/YR', () => {
          if (this.armed) {
            const n = Math.round(this.x)
            if (n < 1 || n > 999) return fail('INVALID P/YR')
            this.perYear = n
            this.armed = false
          }
          this.caption = 'P/YR='
          this.put(this.perYear, 'P/YR=')
          this.armed = false
        }),
        act('BEG', () => void ((this.begin = true), (this.message = 'BEGIN MODE'))),
        act('END', () => void ((this.begin = false), (this.message = 'END MODE'))),
        { label: 'AMRT', run: () => { this.go('AMRT'); this.amortPeriod = 0; this.amort = null } },
      ]
      case 'AMRT': {
        const shown = (label: string, pick: () => number) => act(label, () => this.answer(label, this.amort ? pick() : fail('PRESS #P OR NEXT')))
        return [
          act('#P', () => {
            const n = Math.round(this.x)
            if (n < 1 || n > 1200) return fail('INVALID #P')
            this.amortPayments = n
            this.amortPeriod = 0
            this.amort = null
            this.amortize(n)
            this.message = `#P=${n}  PMTS:1-${n}`
            this.armed = false
          }),
          shown('INT', () => this.amort!.interest), shown('PRIN', () => this.amort!.principal), shown('BAL', () => this.amort!.balance),
          act('NEXT', () => {
            const from = this.amortPeriod + 1
            this.amortize(this.amortPayments)
            this.message = `PMTS:${from}-${this.amortPeriod}`
          }),
        ]
      }
      case 'ICNV': return [link('PER'), link('CONT')]
      case 'PER': return [v('NOM%', () => ((1 + this.get('EFF%') / 100) ** (1 / this.get('P')) - 1) * this.get('P') * 100), v('EFF%', () => ((1 + this.get('NOM%') / 100 / this.get('P')) ** this.get('P') - 1) * 100), v('P')]
      case 'CONT': return [v('NOM%', () => Math.log1p(this.get('EFF%') / 100) * 100), v('EFF%', () => Math.expm1(this.get('NOM%') / 100) * 100)]
      case 'CFLO': return [
        link('CALC', 'CFLO CALC'),
        act('INSR', () => {
          if (this.flowAt >= this.flows.flows.length) return
          this.flows.flows.splice(this.flowAt, 0, 0)
          this.flows.times.splice(this.flowAt, 0, 1)
        }),
        act('DELET', () => {
          this.flows.flows.splice(this.flowAt, 1)
          this.flows.times.splice(this.flowAt, 1)
          this.askTimes = false
        }),
        act('NAME', () => void (this.text = { for: 'cflo', value: this.flows.name, at: null })),
        link('GET', 'CFLO GET'),
        act(this.timesMode ? '#T? ■' : '#T?', () => void (this.timesMode = !this.timesMode)),
      ]
      case 'CFLO CALC': return [
        act('TOTAL', () => this.answer('TOTAL', this.cashFlows().first + this.cashFlows().rest.reduce((s, f) => s + f.amount * f.count, 0))),
        act('IRR%', () => {
          const { first, rest } = this.cashFlows()
          this.answer('IRR%', irr(first, rest) ?? fail('NO SOLUTION'))
        }),
        v('I%'),
        act('NPV', () => this.answer('NPV', this.netPresent())),
        act('NUS', () => {
          const [i, n, value] = [this.get('I%') / 100, this.periods(), this.netPresent()]
          this.answer('NUS', i === 0 ? value / n : (value * i) / (1 - (1 + i) ** -n))
        }),
        act('NFV', () => this.answer('NFV', this.netPresent() * (1 + this.get('I%') / 100) ** this.periods())),
      ]
      case 'CFLO GET': return [...this.cflo.map((l, k) => act(l.name || '*CURR', () => { this.flowList = k; this.go('CFLO'); this.flowAt = l.flows.length })), act('*NEW', () => {
        if (!this.flows.name && this.flows.flows.length) return fail('NAME OR CLEAR LIST')
        this.cflo.push({ name: '', flows: [], times: [] })
        this.flowList = this.cflo.length - 1
        this.go('CFLO')
        this.flowAt = 0
      })]
      case 'BOND': return [link('TYPE', 'BOND TYPE'), v('SETT'), v('MAT'), v('CPN%'), v('CALL'), link('MORE', 'BOND MORE')]
      case 'BOND MORE': return [
        v('YLD%', () => this.bondYield(), 'YLD%'),
        v('PRICE', () => {
          const b = this.bondPrice(this.get('YLD%'))
          this.set('ACCRU', this.checked(b.accrued))
          return b.price
        }),
        act('ACCRU', () => this.answer('ACCRU', this.bondPrice(this.get('YLD%')).accrued)),
        none, none, link('MORE', 'BOND'),
      ]
      case 'BOND TYPE': {
        const say = () => void (this.message = `${this.bond.actual ? 'ACT/ACT' : '30/360'}  ${this.bond.semi ? 'SEMIANNUAL' : 'ANNUAL'}`)
        return [act('360', () => void ((this.bond.actual = false), say())), act('A/A', () => void ((this.bond.actual = true), say())), act('SEMI', () => void ((this.bond.semi = true), say())), act('ANN', () => void ((this.bond.semi = false), say()))]
      }
      case 'DEPRC': return [v('BASIS'), v('SALV'), v('LIFE'), link('MORE', 'DEPRC MORE')]
      case 'DEPRC MORE': return [
        v('YR#'), act('SL', () => this.depreciate(0)), act('SOYD', () => this.depreciate(1)),
        act('DB', () => this.depreciate(2)),
        act('FACT%', () => {
          if (this.armed) this.decline = this.x
          this.armed = false
          this.put(this.decline, 'FACT%=')
          this.armed = false
        }),
        act('RDV', () => this.answer('RDV', this.get('RDV'))),
      ]
      case 'SUM': return [
        link('CALC', 'SUM CALC'),
        act('INSR', () => void (this.sumAt < this.list().length && this.list().splice(this.sumAt, 0, 0))),
        act('DELET', () => void this.list().splice(this.sumAt, 1)),
        act('NAME', () => void (this.text = { for: 'sum', value: this.sums[this.sumList]!.name, at: null })),
        link('GET', 'SUM GET'),
      ]
      case 'SUM GET': return [...this.sums.map((l, k) => act(l.name || '*CURR', () => { this.sumList = k; this.go('SUM'); this.sumAt = l.values.length })), act('*NEW', () => {
        if (!this.sums[this.sumList]!.name && this.list().length) return fail('NAME OR CLEAR LIST')
        this.sums.push({ name: '', values: [] })
        this.sumList = this.sums.length - 1
        this.go('SUM')
        this.sumAt = 0
      })]
      case 'SUM CALC': case 'STATS': {
        const stat = (label: string, f: (s: ReturnType<Calculator17['stats']>) => number) => act(label, () => this.answer(label, f(this.stats())))
        return [
          stat('TOTAL', (s) => s.total), stat('MEAN', (s) => s.mean),
          stat('MEDN', (s) => (s.n % 2 ? s.sorted[(s.n - 1) / 2]! : (s.sorted[s.n / 2 - 1]! + s.sorted[s.n / 2]!) / 2)),
          stat('STDEV', (s) => (s.n < 2 ? fail('MATH ERROR') : Math.sqrt(this.list().reduce((a, x) => a + (x - s.mean) ** 2, 0) / (s.n - 1)))),
          stat('RANG', (s) => s.sorted[s.n - 1]! - s.sorted[0]!), link('MORE', 'STATS MORE'),
        ]
      }
      case 'STATS MORE': return [
        act('MIN', () => this.answer('MIN', this.stats().sorted[0]!)),
        act('MAX', () => this.answer('MAX', this.stats().sorted.at(-1)!)),
        act('SORT', () => void (this.list().sort((a, b) => a - b), (this.message = 'LIST SORTED'))),
        link('FRCST', 'FRCST X'), none, link('MORE', 'SUM CALC'),
      ]
      case 'FRCST X': return this.sums.map((l, k) => act(l.name || '*CURR', () => { this.statX = k; this.go('FRCST Y'); this.message = 'SELECT Y VARIABLE' }))
      case 'FRCST Y': return this.sums.map((l, k) => act(l.name || '*CURR', () => { this.statY = k; this.go('FRCST'); this.message = `${this.model} MODEL` }))
      case 'FRCST': return [
        v('X-EST', () => this.forecast('X')), v('Y-EST', () => this.forecast('Y')),
        act('CORR', () => this.answer('CORR', this.line().r)),
        act('M', () => this.answer('M', this.line().m)),
        act('B', () => this.answer('B', this.model === 'EXP' || this.model === 'PWR' ? Math.exp(this.line().b) : this.line().b)),
        link('MODL'),
      ]
      case 'MODL': return (['LIN', 'LOG', 'EXP', 'PWR'] as const).map((m) => act(m, () => { this.model = m; this.go('FRCST'); this.message = `${m} MODEL` }))
      case 'TIME': return [link('CALC', 'TIME CALC'), link('SET', 'TIME SET')]
      case 'TIME CALC': {
        const between = (label: string, f: () => number) => act(label, () => this.answer(label, f()))
        const parts = () => [this.date('DATE1'), this.date('DATE2')] as const
        const described = (name: string) => {
          const item = v(name, () => {
            const given = this.get('DAYS')
            const other = this.date(name === 'DATE1' ? 'DATE2' : 'DATE1')
            return encodeDate(dateFromDays(days(other) + (name === 'DATE1' ? -given : given)), this.dayFirst)
          })
          return {
            label: name,
            run: () => {
              item.run()
              const d = parseDate(this.x, this.dayFirst)
              if (d) this.message = `${name}=${this.format(this.x, 6)} ${DAY_NAMES[(weekday(days(d)) + 7) % 7]}`
            },
          }
        }
        return [
          described('DATE1'), described('DATE2'),
          v('DAYS', () => days(parts()[1]) - days(parts()[0]), 'DAYS'),
          between('360D', () => days360(...parts())),
          between('365D', () => {
            const [a, b] = parts()
            return days(b) - days(a) - (leapDays(b) - leapDays(a))
          }),
          act('TODAY', () => this.put(encodeDate(this.today(), this.dayFirst))),
        ]
      }
      case 'TIME SET': return [
        act('12/24', () => void (this.hours24 = !this.hours24)),
        act('M/D', () => void ((this.dayFirst = false), (this.message = 'MM.DDYYYY'))),
        act('D.M', () => void ((this.dayFirst = true), (this.message = 'DD.MMYYYY'))),
      ]
      case 'SOLVE': return [
        act('CALC', () => {
          const e = this.equations[this.eqAt] ?? fail('SOLVER LIST EMPTY')
          parse(e.text)
          this.go('SOLVE CALC')
        }),
        act('EDIT', () => {
          const e = this.equations[this.eqAt] ?? fail('SOLVER LIST EMPTY')
          this.text = { for: 'equation', value: e.text, at: this.eqAt }
        }),
        act('DELET', () => {
          this.equations.splice(this.eqAt, 1)
          this.eqAt = Math.max(0, Math.min(this.eqAt, this.equations.length - 1))
        }),
        act('NEW', () => void (this.text = { for: 'equation', value: '', at: null })),
      ]
      case 'SOLVE CALC': return this.solveItems()
      case 'CURRX': return [v('C$1', () => this.get('C$2') / this.get('RATE')), v('C$2', () => this.get('C$1') * this.get('RATE')), v('RATE', () => this.get('C$2') / this.get('C$1'))]
      case 'MATH': return [
        act('LOG', () => this.unary(Math.log10(this.x))), act('10^X', () => this.unary(10 ** this.x)),
        act('LN', () => this.unary(Math.log(this.x))), act('EXP', () => this.unary(Math.exp(this.x))),
        act('N!', () => {
          if (this.x < 0 || !Number.isInteger(this.x) || this.x > 253) return fail('MATH ERROR')
          let out = 1
          for (let k = 2; k <= this.x; k++) out *= k
          this.unary(out)
        }),
        act('PI', () => this.put(3.14159265359)),
      ]
      case 'MODES': return [
        act('.', () => void (this.comma = false)), act(',', () => void (this.comma = true)),
      ]
      case 'PRINT': return [
        act('PRSTK', () => [this.t, this.z, this.y, this.x].forEach((n, k) => this.paper.push(`${'TZYX'[k]}= ${this.format(n)}`))),
        act('REGS', () => this.registers.forEach((n, k) => this.paper.push(`R${k}= ${this.format(n)}`))),
        act('LIST', () => {
          this.sums[this.sumList]!.values.forEach((n, k) => this.paper.push(`ITEM(${k + 1})= ${this.format(n)}`))
          this.flows.flows.forEach((n, k) => this.paper.push(`FLOW(${k})= ${this.format(n)} x${this.flows.times[k] ?? 1}`))
        }),
        act('TIME', () => this.paper.push(this.clockText())),
      ]
      default: return []
    }
  }

  // ----- keys

  private guard(run: () => void): void {
    const before = [this.x, this.y, this.z, this.t, this.lastx] as const
    try {
      run()
    } catch (error) {
      if (!(error instanceof Fault || error instanceof SolveError)) throw error
      ;[this.x, this.y, this.z, this.t, this.lastx] = before
      this.message = error.message
      this.armed = false
    }
  }

  labels(): string[] {
    const all = this.items()
    const page = this.pageOf(all.length)
    return Array.from({ length: 6 }, (_, k) => all[page * 6 + k]?.label ?? '')
  }
  private pageOf(count: number): number {
    const pages = Math.max(1, Math.ceil(count / 6))
    return ((this.page % pages) + pages) % pages
  }

  menuKey(index: number): void {
    this.message = null
    this.shift = false
    if (this.pending === 'DSP' || this.pending === 'STO') {
      // STO then a menu key stores without calculating.
      if (this.pending === 'STO') this.armed = true
      this.pending = ''
    }
    this.guard(() => {
      const all = this.items()
      all[this.pageOf(all.length) * 6 + index]?.run()
    })
  }

  /** Characters for an equation or a list name. */
  type(ch: string): boolean {
    if (!this.text) return false
    this.message = null
    if (this.text.value.length < 200) this.text.value += ch.toUpperCase()
    this.group = null
    return true
  }

  private inputKey(): void {
    this.finishEntry()
    if (this.text) return this.finishText()
    if (this.menu === 'CFLO') {
      const list = this.flows
      if (this.askTimes) {
        const n = this.armed ? Math.round(this.x) : 1
        if (n < 1 || n > 999) return fail('INVALID #TIMES')
        list.times[this.flowAt] = n
        this.askTimes = false
        this.flowAt++
      } else {
        list.flows[this.flowAt] = this.armed ? this.x : (list.flows[this.flowAt] ?? 0)
        list.times[this.flowAt] ??= 1
        if (this.timesMode && this.flowAt > 0) this.askTimes = true
        else this.flowAt++
      }
      this.armed = false
      return
    }
    if (this.menu === 'SUM') {
      if (this.armed) this.list()[this.sumAt] = this.x
      if (this.sumAt < this.list().length) this.sumAt++
      this.armed = false
    }
  }

  private finishText(): void {
    const text = this.text!
    const value = text.value.trim()
    if (text.for === 'equation') {
      if (!value) return void (this.text = null)
      parse(value)
      if (text.at === null) {
        this.equations.push({ text: value })
        this.eqAt = this.equations.length - 1
      } else this.equations[text.at] = { text: value }
    } else if (text.for === 'cflo') this.flows.name = value.slice(0, 10)
    else this.sums[this.sumList]!.name = value.slice(0, 10)
    this.text = null
    this.group = null
  }

  private move(by: number): boolean {
    if (this.menu === 'CFLO') {
      this.askTimes = false
      this.flowAt = Math.max(0, Math.min(this.flows.flows.length, this.flowAt + by))
      return true
    }
    if (this.menu === 'SUM') {
      this.sumAt = Math.max(0, Math.min(this.list().length, this.sumAt + by))
      return true
    }
    if (this.menu === 'SOLVE' && this.equations.length) {
      this.eqAt = (this.eqAt + by + this.equations.length) % this.equations.length
      return true
    }
    if (this.items().length > 6) {
      this.page += by
      return true
    }
    return false
  }

  private clearData(): void {
    const forget = (...names: string[]) => names.forEach((n) => this.vars.delete(n))
    switch (this.menu) {
      case '%CHG': forget('OLD', 'NEW', '%CH'); break
      case '%TOTL': forget('TOTAL', 'PART', '%T'); break
      case 'MU%C': case 'MU%P': forget('COST', 'PRICE', 'M%C', 'M%P'); break
      case 'TVM': case 'TVM OTHER': forget('N', 'I%YR', 'PV', 'PMT', 'FV'); this.perYear = 12; this.begin = false; this.message = '12 P/YR END MODE'; break
      case 'PER': case 'CONT': forget('NOM%', 'EFF%', 'P'); break
      case 'CFLO': case 'CFLO CALC': this.cflo[this.flowList] = { name: '', flows: [], times: [] }; this.flowAt = 0; this.askTimes = false; forget('I%'); break
      case 'SUM': case 'SUM CALC': this.sums[this.sumList] = { name: '', values: [] }; this.sumAt = 0; break
      case 'BOND': case 'BOND MORE': forget('SETT', 'MAT', 'CPN%', 'CALL', 'YLD%', 'PRICE', 'ACCRU'); break
      case 'DEPRC': case 'DEPRC MORE': forget('BASIS', 'SALV', 'LIFE', 'YR#', 'RDV'); break
      case 'SOLVE CALC': variablesIn(this.equations[this.eqAt]!.text).forEach((n) => this.vars.delete(n)); break
      case 'SOLVE': this.equations = []; this.eqAt = 0; break
      case 'TIME CALC': forget('DATE1', 'DATE2', 'DAYS'); break
      case 'CURRX': forget('C$1', 'C$2', 'RATE'); break
    }
    this.caption = ''
    this.armed = false
  }

  press(key: Key17): void {
    if (key === 'shift') return void (this.shift = !this.shift)
    const shifted = this.shift
    this.shift = false
    const hadMessage = this.message !== null
    this.message = null
    this.guard(() => this.handle(key, shifted, hadMessage))
  }

  private handle(key: Key17, shifted: boolean, hadMessage: boolean): void {
    const digit = /^d\d$/.test(key) ? key.slice(1) : null
    if (this.text) {
      const operators: Partial<Record<Key17, string>> = { add: '+', sub: '-', mul: '×', div: '÷', dot: '.', enter: '=', chs: '^', rdn: '(', swap: ')', pct: '%' }
      if (digit !== null) return void this.type(digit)
      if (key === 'input') return this.finishText()
      if (key === 'back') return void (this.group ? (this.group = null) : (this.text.value = this.text.value.slice(0, -1)))
      if (key === 'exit') return void (this.group ? (this.group = null) : (this.text = null))
      if (key === 'clr') return void (this.text.value = '')
      if (key === 'up' || key === 'down') return void (this.page += key === 'down' ? 1 : -1)
      if (operators[key]) return void this.type(operators[key]!)
      return
    }
    if (this.pending === 'DSP') {
      if (digit !== null) this.decimals = Number(digit)
      else if (key === 'dot') this.decimals = -1
      if (digit !== null && this.entry === null) this.entry = null
      this.pending = ''
      return
    }
    if (this.pending === 'STO' || this.pending === 'RCL') {
      const op = ({ add: '+', sub: '−', mul: '×', div: '÷' } as Partial<Record<Key17, string>>)[key]
      if (op) return void (this.operator = op)
      const kind = this.pending
      const operator = this.operator
      this.pending = this.operator = ''
      if (digit === null) return
      const k = Number(digit)
      const apply = (a: number, b: number) => this.checked(operator === '+' ? a + b : operator === '−' ? a - b : operator === '×' ? a * b : operator === '÷' ? (b === 0 ? fail('MATH ERROR') : a / b) : b)
      if (kind === 'STO') this.registers[k] = operator ? apply(this.registers[k]!, this.x) : this.x
      else if (operator) this.unary(apply(this.x, this.registers[k]!))
      else this.put(this.registers[k]!)
      this.armed = true
      return
    }

    if (!shifted) {
      if (digit !== null) return this.type_(digit)
      if (key === 'dot') return this.type_('.')
      if (key === 'eex') return this.type_('E')
      if (key === 'chs' && this.entry !== null) {
        const [m, e] = this.entry.split('E')
        const flip = (s: string) => (s.startsWith('-') ? s.slice(1) : `-${s}`)
        this.entry = e === undefined ? flip(m!) : `${m}E${flip(e)}`
        this.x = Number(this.entry.replace(/E-?$/, ''))
        return
      }
    }
    const name = KEYS[key][shifted ? 1 : 0]
    switch (name) {
      case '←':
        if (this.entry !== null) {
          this.entry = this.entry.slice(0, -1)
          this.x = Number(this.entry.replace(/[E-]+$/, '') || 0)
          if (!this.entry) {
            this.entry = null
            this.lift = false
          }
          return
        }
        if (!hadMessage) this.clearLine()
        return
      case 'CLR': return this.clearLine()
      case 'CLEAR DATA': this.finishEntry(); return this.clearData()
      case 'ENTER':
        this.finishEntry()
        this.t = this.z
        this.z = this.y
        this.y = this.x
        this.lift = false
        this.caption = ''
        this.armed = true
        return
      case 'INPUT': return this.inputKey()
    }
    this.finishEntry()
    switch (name) {
      case '+': case '−': case '×': case '÷': return this.binary(name)
      case 'yˣ': return this.binary('^')
      case '%': return this.unary((this.y * this.x) / 100)
      case '√x': return this.unary(Math.sqrt(this.x))
      case 'x²': return this.unary(this.x * this.x)
      case '1/x': return this.x === 0 ? fail('MATH ERROR') : this.unary(1 / this.x)
      case '+/−': return this.unary(-this.x)
      case 'R↓':
        ;[this.x, this.y, this.z, this.t] = [this.y, this.z, this.t, this.x]
        break
      case 'R↑':
        ;[this.x, this.y, this.z, this.t] = [this.t, this.x, this.y, this.z]
        break
      case 'x≷y':
        ;[this.x, this.y] = [this.y, this.x]
        break
      case 'LAST': return this.put(this.lastx)
      case 'STO': return void (this.pending = 'STO')
      case 'RCL': return void (this.pending = 'RCL')
      case 'DSP': this.pending = 'DSP'; this.message = 'SELECT DECIMALS 0-9 OR .'; return
      case 'SHOW': return void (this.message = this.format(this.x, -1))
      case 'MATH': case 'MODES': case 'PRINT': return this.go(name)
      case 'MAIN': return this.go('MAIN')
      case 'EXIT': return this.go(PARENT[this.menu] ?? 'MAIN')
      case '▲': case '▼':
        if (this.move(name === '▼' ? 1 : -1)) return
        // Without a list or more menu pages the arrows roll the stack.
        ;[this.x, this.y, this.z, this.t] = name === '▼' ? [this.y, this.z, this.t, this.x] : [this.t, this.x, this.y, this.z]
        break
      default: return
    }
    this.lift = true
    this.caption = ''
    this.armed = true
  }

  private clearLine(): void {
    this.entry = null
    this.x = 0
    this.lift = false
    this.caption = ''
    this.armed = false
  }

  // ----- display

  clockText(): string {
    const d = this.clock()
    const pad = (n: number) => String(n).padStart(2, '0')
    const [h, m] = [d.getHours(), pad(d.getMinutes())]
    const time = this.hours24 ? `${pad(h)}:${m}` : `${h % 12 || 12}:${m}${h < 12 ? 'A' : 'P'}`
    const date = this.dayFirst ? `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}` : `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`
    return `${DAY_NAMES[d.getDay()]} ${date} ${time}`
  }

  /** The line a menu puts above the number. */
  private title(): string {
    if (this.text) return this.text.for === 'equation' ? 'TYPE EQUATION; INPUT' : 'TYPE NAME; INPUT'
    if (this.menu === 'TIME') return this.clockText()
    if (this.menu === 'TVM') return `${this.perYear} P/YR ${this.begin ? 'BEGIN' : 'END'} MODE`
    if (this.menu === 'CFLO') return this.askTimes ? `#TIMES(${this.flowAt})=${this.flows.times[this.flowAt] ?? 1}` : `FLOW(${this.flowAt})=${this.flows.flows[this.flowAt] === undefined ? '?' : this.format(this.flows.flows[this.flowAt]!)}`
    if (this.menu === 'SUM') return `ITEM(${this.sumAt + 1})=${this.list()[this.sumAt] === undefined ? '?' : this.format(this.list()[this.sumAt]!)}`
    if (this.menu === 'SOLVE') return this.equations[this.eqAt]?.text ?? 'SOLVER LIST EMPTY'
    return TITLES[this.menu] ?? ''
  }

  private current(): string {
    if (this.pending === 'STO' || this.pending === 'RCL') return `${this.pending} ${this.operator} _`
    if (this.entry !== null) return `${this.entry.replace('E', 'ᴇ')}_`
    return `${this.caption}${this.format(this.x, this.caption.startsWith('DATE') || this.caption === 'SETT=' || this.caption === 'MAT=' ? 6 : this.decimals)}`
  }

  /** The screen above the menu labels: one line on the 17BII, three on the 19BII. */
  lines(count: number): string[] {
    if (this.text) {
      const typed = `${this.text.value}_`.slice(-23 * Math.max(1, count - 1))
      const rows = typed.match(/.{1,23}/g) ?? ['_']
      return count === 1 ? [rows.at(-1)!] : [this.title(), ...rows].slice(-count)
    }
    if (this.message !== null) return count === 1 ? [this.message] : [...Array<string>(count - 2).fill(''), this.message, this.current()].slice(-count)
    const title = this.title()
    const busy = this.entry !== null || this.pending !== '' || this.caption !== ''
    if (count === 1) return [title && !busy ? title : this.current()]
    const stack = [this.format(this.t), this.format(this.z), this.format(this.y)].slice(-(count - 1))
    if (title) stack[0] = title
    return [...stack, this.current()]
  }

  annunciators(): string[] {
    const on: string[] = []
    if (this.shift) on.push('▮')
    if (this.items().length > 6) on.push('▲▼')
    return on
  }

  // ----- saving

  toJSON(): object {
    const { clock: _, ...rest } = this
    return { ...rest, vars: [...this.vars], blank: undefined }
  }
  static restore(data: unknown): Calculator17 {
    const c = new Calculator17()
    if (!data || typeof data !== 'object') return c
    const saved = data as Record<string, unknown>
    if (!Array.isArray(saved['cflo']) || !Array.isArray(saved['vars'])) return c
    Object.assign(c, saved, { vars: new Map(saved['vars'] as [string, number][]), shift: false, message: null, pending: '' })
    return c
  }
}

const DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
/** The number of February 29ths before a date, which a 365-day calendar leaves out. */
function leapDays(d: DateParts): number {
  const y = d.month > 2 ? d.year : d.year - 1
  return Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400)
}
