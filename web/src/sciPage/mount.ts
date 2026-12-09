// Page for one scientific model (10C, 11C or 15C): the shared Voyager shell around `CalculatorSci`.
import { CalculatorSci } from '../engineSci/calculator'
import { idFor, KEYS_SCI, visibleLegends } from '../engineSci/layout'
import { VARIANT_BADGE, type SciAction, type SciVariant } from '../engineSci/types'
import type { KeySpec } from '../shared/keypad'
import { createRowsPanel, formatNumber } from '../shared/panel'
import { loadJSON, migrateKeys, removeKey } from '../shared/storage'
import { mountVoyager, type VoyagerHost } from '../shared/voyager'

const TAGLINE: Record<SciVariant, string> = { c10: 'SCIENTIFIC', c11: 'ADVANCED SCIENTIFIC', c15: 'ADVANCED SCIENTIFIC' }
const BLURB: Record<SciVariant, string> = {
  c10: 'an independent scientific-calculator emulator',
  c11: 'an independent programmable scientific-calculator emulator',
  c15: 'an independent programmable scientific-calculator emulator with complex numbers, matrices, SOLVE and integration',
}

/** PC keyboard map, as in ViewSci.swift, plus Backspace and Space (R/S). */
function keyboard(): Record<string, string> {
  const map: Record<string, SciAction> = {
    '.': 'dot', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', f: 'shiftF', g: 'shiftG',
    s: 'sto', r: 'rcl', c: 'chs', e: 'eex', x: 'swap', Enter: 'enter', Backspace: 'clx', Delete: 'clx',
  }
  const out: Record<string, string> = { ' ': '2-0' }
  for (let d = 0; d <= 9; d++) out[String(d)] = idFor(`d${d}` as SciAction)!
  for (const [k, a] of Object.entries(map)) out[k] = idFor(a)!
  return out
}

function describeLevel(calc: CalculatorSci, re: number, slot: { im: number; matrix: number | null }): string {
  if (slot.matrix !== null) {
    const m = calc.matrices[slot.matrix]!
    return `matrix ${'AbCdE'[slot.matrix]} (${m.rows}×${m.cols})`
  }
  if (calc.complexMode && slot.im !== 0) return `${formatNumber(re)} ${slot.im < 0 ? '−' : '+'} ${formatNumber(Math.abs(slot.im))}i`
  return formatNumber(re)
}

export function mountSciPage(variant: SciVariant, id: string): void {
  migrateKeys(`sn${id}.`, `${id}.`)
  const storageKey = `${id}.state.v1`
  const restore = (): CalculatorSci => {
    const saved = loadJSON<Record<string, unknown>>(storageKey)
    if (saved) {
      try {
        return CalculatorSci.fromJSON(variant, saved)
      } catch {
        removeKey(storageKey)
      }
    }
    return new CalculatorSci(variant)
  }
  let calc = restore()

  const specs: KeySpec<string>[] = KEYS_SCI.map((s) => {
    const legends = visibleLegends(s, variant)
    return {
      key: s.id,
      label: s.label,
      f: legends.f,
      g: legends.g,
      row: s.row,
      col: s.col,
      rowSpan: s.role === 'enter' ? 2 : undefined,
      variant: s.role === 'shiftF' ? 'f' : s.role === 'shiftG' ? 'g' : undefined,
    }
  })

  const panel = createRowsPanel('Stack', ['T', 'Z', 'Y', 'X', 'LSTx'])
  const name = VARIANT_BADGE[variant]

  const host: VoyagerHost<string> = {
    name,
    tagline: TAGLINE[variant],
    blurb: BLURB[variant],
    storageKey,
    specs,
    groups: [],
    keyboard: keyboard(),
    keyboardHelp:
      'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> digits, <kbd>Return</kbd> ENTER, <kbd>Backspace</kbd> CLx, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd>, ' +
      '<kbd>f</kbd> <kbd>g</kbd> shifts, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>c</kbd> CHS, <kbd>e</kbd> EEX, <kbd>x</kbd> x≷y, <kbd>Space</kbd> R/S.',
    press: (key) => {
      calc.pressKey(key)
    },
    display() {
      const lcd = calc.lcd
      return {
        cells: lcd.cells,
        annunciators: [
          { label: 'f', on: lcd.f, x: 11.5 },
          { label: 'g', on: lcd.g, x: 15.2 },
          { label: 'C', on: lcd.carry, x: 43.8 },
          { label: 'PRGM', on: lcd.prgm, x: 46.2 },
        ],
      }
    },
    snapshot: () => calc,
    reset() {
      calc = new CalculatorSci(variant)
    },
    isRunning: () => calc.running,
    run() {
      for (let i = 0; i < 25 && calc.running && !calc.pausing; i++) calc.step()
      if (calc.pausing) {
        calc.running = false
        return 'pause'
      }
      return calc.running ? 'continue' : 'done'
    },
    resume() {
      calc.pausing = false
      calc.running = true
    },
    panel: {
      el: panel.el,
      update() {
        const levels = [
          describeLevel(calc, calc.t, calc.st),
          describeLevel(calc, calc.z, calc.sz),
          describeLevel(calc, calc.y, calc.sy),
          describeLevel(calc, calc.liveX, calc.sx),
          describeLevel(calc, calc.lastXValue, calc.sLast),
        ]
        panel.update(`${calc.mode.toUpperCase()} ${calc.digits} · ${calc.angle.slice(0, 3).toUpperCase()}`, levels)
      },
    },
  }

  const app = mountVoyager(host)
  ;(window as unknown as Record<string, unknown>)[id] = { get calc() { return calc }, press: app.press }
}
