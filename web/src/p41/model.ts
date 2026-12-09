// Owns one 41 model's state and keeps it between visits, like the real machine's continuous
// memory (port of HP41/Model41.swift, with localStorage in place of UserDefaults).

import { Calculator41 } from '../engine41/calculator'
import type { Model41 } from '../engine41/types'
import { loadJSON, migrateKeys, removeKey, saveJSON } from '../shared/storage'

migrateKeys('ka41.', '41.')
const key = (kind: Model41) => `41.state.v1.${kind}`

export class Calc41Model {
  calc: Calculator41
  private timer: ReturnType<typeof setTimeout> | null = null
  private token = 0
  /** Called after every change so the view can redraw. */
  onChange: () => void = () => {}
  /** Called when the machine would beep (BEEP, TONE, or a key that does nothing). */
  onBeep: () => void = () => {}

  constructor(readonly kind: Model41) {
    this.calc = this.restore()
  }

  private restore(): Calculator41 {
    const saved = loadJSON<Record<string, unknown>>(key(this.kind))
    if (saved) {
      try {
        const c = Calculator41.fromJSON(saved)
        if (c.model === this.kind) {
          // Like the real machine it wakes up idle: nothing typed, shifted or running.
          c.prompt = null
          c.entry = null
          c.shift = false
          c.message = null
          c.running = false
          c.pausing = false
          c.progEntry = null
          c.progText = null
          c.beep = false
          return c
        }
      } catch {
        /* fall through to a fresh calculator */
      }
      removeKey(key(this.kind))
    }
    return new Calculator41(this.kind)
  }

  reset(): void {
    this.stop()
    this.calc = new Calculator41(this.kind)
    this.save()
    this.onChange()
  }

  stop(): void {
    this.token++
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  press(id: string): void {
    this.stop()
    this.after(this.calc.pressKey(id))
  }

  /** A character typed on the PC keyboard in ALPHA mode or while naming a label. */
  type(c: string): void {
    this.stop()
    this.after(this.calc.pressCharacter(c))
  }

  plug(module: string, on: boolean): void {
    const m = this.calc.modules
    if (on) {
      if (!m.includes(module)) m.push(module)
    } else {
      this.calc.modules = m.filter((n) => n !== module)
    }
    this.save()
    this.onChange()
  }

  private after(ok: boolean): void {
    if (!ok || this.calc.beep) this.onBeep()
    this.calc.beep = false
    this.save()
    this.onChange()
    this.runIfNeeded()
  }

  /** Steps a running program in small batches so the display stays live and any key can stop it. */
  private runIfNeeded(): void {
    if (!this.calc.running) return
    const token = ++this.token
    const tick = () => {
      this.timer = null
      if (token !== this.token) return
      const c = this.calc
      if (!c.running) {
        this.save()
        this.onChange()
        return
      }
      for (let i = 0; i < 25 && c.running && !c.pausing; i++) {
        c.step()
        if (c.beep) {
          this.onBeep()
          c.beep = false
        }
      }
      this.onChange()
      if (c.pausing) {
        // PSE: show X for about a second.
        c.running = false
        this.onChange()
        this.timer = setTimeout(() => {
          this.timer = null
          if (token !== this.token) return
          c.pausing = false
          c.running = true
          tick()
        }, 1000)
      } else {
        this.timer = setTimeout(tick, 15)
      }
    }
    tick()
  }

  save(): void {
    saveJSON(key(this.kind), this.calc)
  }
}
