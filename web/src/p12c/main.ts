import { Calculator12C } from '../engine12c/calculator'
import type { Key12 } from '../engine12c/layout'
import { createRowsPanel, formatNumber } from '../shared/panel'
import { loadJSON, migrateKeys, removeKey } from '../shared/storage'
import { mountVoyager, type VoyagerHost } from '../shared/voyager'
import { GROUPS, KEYBOARD, KEYS } from './layout'

migrateKeys('sn12c.', '12c.')
const STORAGE_KEY = '12c.state.v1'

function restore(): Calculator12C {
  const saved = loadJSON<Record<string, unknown>>(STORAGE_KEY)
  if (saved) {
    try {
      return Calculator12C.fromJSON(saved)
    } catch {
      removeKey(STORAGE_KEY)
    }
  }
  return new Calculator12C()
}

let calc = restore()

const panel = createRowsPanel('Stack', ['T', 'Z', 'Y', 'X', 'LSTx', 'n', 'i', 'PV', 'PMT', 'FV'])

const host: VoyagerHost<Key12> = {
  name: '12C',
  tagline: 'FINANCIAL',
  blurb: 'an independent financial-calculator emulator',
  storageKey: STORAGE_KEY,
  specs: KEYS,
  groups: GROUPS,
  keyboard: KEYBOARD,
  keyboardHelp:
    'Keyboard: <kbd>0</kbd>–<kbd>9</kbd> digits, <kbd>Return</kbd> ENTER, <kbd>Backspace</kbd> CLx, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd> <kbd>%</kbd>, ' +
    '<kbd>f</kbd> <kbd>g</kbd> shifts, <kbd>n</kbd> <kbd>i</kbd> <kbd>v</kbd> PV <kbd>p</kbd> PMT <kbd>u</kbd> FV, <kbd>c</kbd> CHS, <kbd>e</kbd> EEX, <kbd>s</kbd> STO, <kbd>r</kbd> RCL, <kbd>x</kbd> x≷y, <kbd>Space</kbd> R/S.',
  press: (key) => {
    calc.press(key)
  },
  display() {
    const lcd = calc.lcd
    return {
      cells: lcd.cells,
      annunciators: [
        { label: 'f', on: lcd.f, x: 11.5 },
        { label: 'g', on: lcd.g, x: 15.2 },
        { label: 'BEGIN', on: calc.isOn && calc.begin, x: 20.6 },
        { label: 'C', on: calc.isOn && calc.compoundOdd, x: 43.8 },
        { label: 'D.MY', on: calc.isOn && calc.dayFirst, x: 33.5 },
        { label: 'PRGM', on: lcd.prgm, x: 46.2 },
      ],
    }
  },
  snapshot: () => calc,
  reset() {
    calc = new Calculator12C()
  },
  isRunning: () => calc.running,
  run() {
    for (let i = 0; i < 25 && calc.running && !calc.pausing; i++) calc.step()
    if (calc.pausing) {
      // PSE: show X for about a second.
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
      const v = [calc.t, calc.z, calc.y, calc.liveX, calc.lastX, calc.n, calc.i, calc.pv, calc.pmt, calc.fv]
      panel.update(`FIX ${calc.fix} · ${calc.begin ? 'BEGIN' : 'END'}${calc.dayFirst ? ' · D.MY' : ''}`, v.map(formatNumber))
    },
  },
}

const app = mountVoyager(host)

// Exposed for automated checks and debugging.
;(window as unknown as { calc12c: unknown }).calc12c = { get calc() { return calc }, press: app.press }
