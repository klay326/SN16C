// Plug-in modules (port of HP41/Module41.swift): Extended Functions, Time and a small Math Pac.
// Written from scratch; none contains HP firmware.

import { r10 } from './numbers'
import { Err41, type Operand } from './types'
import type { Calculator41 } from './calculator'

export type ModuleFunction41 = (c: Calculator41, arg: Operand | null) => void

export interface Module41 {
  name: string
  functions: Record<string, ModuleFunction41>
}

/** The clock the Time module reads; tests replace it. */
export const clock41: { now: () => Date } = { now: () => new Date() }

const BYTE = (v: number) => String.fromCharCode(Math.trunc(v))

export const extended: Module41 = {
  name: 'Extended Functions',
  functions: {
    ALENG: (c) => { c.finishEntry(); c.push([...c.alpha].length) },
    ATOX: (c) => {
      c.finishEntry()
      const chars = [...c.alpha]
      const first = chars[0]
      if (first === undefined) { c.push(0); return }
      c.alpha = chars.slice(1).join('')
      const code = first.codePointAt(0) ?? 0
      c.push(code < 128 ? code : 0)
    },
    XTOA: (c) => {
      if (!(c.x >= 0 && c.x < 256)) throw new Err41('data')
      c.appendAlpha(BYTE(c.x))
    },
    POSA: (c) => {
      const needle = BYTE(Math.max(0, Math.min(255, c.x)))
      const i = [...c.alpha].indexOf(needle)
      c.setX(i >= 0 ? i : -1)
    },
    ASHF: (c) => { c.alpha = [...c.alpha].slice(6).join('') },
    AROT: (c) => {
      const chars = [...c.alpha]
      if (chars.length === 0) return
      const n = ((Math.trunc(c.x) % chars.length) + chars.length) % chars.length
      c.alpha = chars.slice(n).join('') + chars.slice(0, n).join('')
    },
    ANUM: (c) => {
      const digits = [...c.alpha].filter((ch) => '0123456789.-E'.includes(ch)).join('')
      const v = digits === '' ? NaN : Number(digits)
      if (Number.isNaN(v)) throw new Err41('data')
      c.push(r10(v))
    },
  },
}

export const math: Module41 = {
  name: 'Math',
  functions: {
    SINH: (c) => c.unary((v) => Math.sinh(v)),
    COSH: (c) => c.unary((v) => Math.cosh(v)),
    TANH: (c) => c.unary((v) => Math.tanh(v)),
    ASINH: (c) => c.unary((v) => Math.asinh(v)),
    ACOSH: (c) => c.unary((v) => { if (v < 1) throw new Err41('data'); return Math.acosh(v) }),
    ATANH: (c) => c.unary((v) => { if (Math.abs(v) >= 1) throw new Err41('data'); return Math.atanh(v) }),
  },
}

// MARK: Time module

interface YMD { y: number; m: number; d: number }

/** Day number of a calendar date (days since 1970-01-01). */
function dayNumber(y: number, m: number, d: number): number {
  if (y < 1) throw new Err41('data')
  const date = new Date(0)
  date.setUTCFullYear(y, m - 1, d)
  if (date.getUTCFullYear() !== y || date.getUTCMonth() + 1 !== m || date.getUTCDate() !== d) throw new Err41('data')
  return Math.floor(date.getTime() / 86_400_000)
}

function dateFromDay(n: number): YMD {
  const dt = new Date(n * 86_400_000)
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }
}

/** MM.DDYYYY, or DD.MMYYYY when flag 31 is set. */
function encode(t: YMD, dmy: boolean): number {
  const [a, b] = dmy ? [t.d, t.m] : [t.m, t.d]
  return r10(a + b / 100 + t.y / 1_000_000)
}

function decode(v: number, dmy: boolean): YMD {
  const a = Math.trunc(v)
  const rest = r10((v - a) * 100)
  const b = Math.trunc(rest)
  const y = Math.round((rest - b) * 10000)
  return dmy ? { y, m: b, d: a } : { y, m: a, d: b }
}

function clockParts(x: number): { h: number; m: number; s: number } {
  const h = Math.trunc(x)
  const r = r10((x - h) * 100)
  const m = Math.trunc(r)
  const s = Math.round((r - m) * 100)
  return { h, m, s }
}

const p2 = (n: number) => String(n).padStart(2, '0')

export const time: Module41 = {
  name: 'Time',
  functions: {
    TIME: (c) => {
      const t = clock41.now()
      c.finishEntry()
      c.push(r10(t.getHours() + t.getMinutes() / 100 + t.getSeconds() / 10000))
    },
    DATE: (c) => {
      const t = clock41.now()
      c.finishEntry()
      c.push(encode({ y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() }, c.flags[31]!))
    },
    MDY: (c) => { c.flags[31] = false },
    DMY: (c) => { c.flags[31] = true },
    DOW: (c) => {
      const dmy = c.flags[31]!
      c.unary((v) => {
        const t = decode(v, dmy)
        const n = dayNumber(t.y, t.m, t.d)
        return (((n + 4) % 7) + 7) % 7 // 1970-01-01 was a Thursday; Sunday is 0
      })
    },
    'DATE+': (c) => {
      const dmy = c.flags[31]!
      c.binary((a, b) => {
        const t = decode(a, dmy)
        return encode(dateFromDay(dayNumber(t.y, t.m, t.d) + Math.trunc(b)), dmy)
      })
    },
    DDAYS: (c) => {
      const dmy = c.flags[31]!
      c.binary((a, b) => {
        const ta = decode(a, dmy)
        const tb = decode(b, dmy)
        return dayNumber(tb.y, tb.m, tb.d) - dayNumber(ta.y, ta.m, ta.d)
      })
    },
    ADATE: (c) => {
      const t = decode(c.x, c.flags[31]!)
      const y = String(t.y).padStart(4, '0')
      c.appendAlpha(c.flags[31] ? `${t.d}/${p2(t.m)}/${y}` : `${t.m}/${p2(t.d)}/${y}`)
    },
    ATIME: (c) => {
      const t = clockParts(c.x)
      const h12 = t.h % 12 === 0 ? 12 : t.h % 12
      c.appendAlpha(`${h12}:${p2(t.m)}:${p2(t.s)} ${t.h >= 12 ? 'PM' : 'AM'}`)
    },
    ATIME24: (c) => {
      const t = clockParts(c.x)
      c.appendAlpha(`${p2(t.h)}:${p2(t.m)}:${p2(t.s)}`)
    },
  },
}

export const ALL_MODULES: Module41[] = [extended, time, math]

export function moduleFunction(name: string, plugged: string[]): ModuleFunction41 | null {
  for (const m of ALL_MODULES) {
    if (plugged.includes(m.name)) {
      const f = Object.prototype.hasOwnProperty.call(m.functions, name) ? m.functions[name] : undefined
      if (f) return f
    }
  }
  return null
}
