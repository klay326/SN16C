// localStorage is only a per-viewer convenience: every access may throw or come back empty.

export function loadJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? null : (JSON.parse(raw) as T)
  } catch {
    return null
  }
}

export function saveJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* private window, quota, blocked site data: the calculator still works */
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

/** Copies saved state from keys that began with `oldPrefix` (an earlier name of this page) to `newPrefix`, once. */
export function migrateKeys(oldPrefix: string, newPrefix: string): void {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith(oldPrefix)) continue
      const next = newPrefix + key.slice(oldPrefix.length)
      if (localStorage.getItem(next) === null) localStorage.setItem(next, localStorage.getItem(key) ?? '')
      localStorage.removeItem(key)
    }
  } catch {
    /* storage unavailable: nothing to carry over */
  }
}
