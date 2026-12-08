// A side panel listing named values (stack levels, financial registers) in monospace.

export interface RowsPanel {
  el: HTMLElement
  /** `info` is the line under the title; `values` line up with the row names. */
  update(info: string, values: string[]): void
}

export function createRowsPanel(title: string, names: string[]): RowsPanel {
  const el = document.createElement('section')
  el.className = 'stack'
  el.setAttribute('aria-label', title)
  const h = document.createElement('h2')
  h.textContent = title
  const info = document.createElement('p')
  info.className = 'stack-info'
  el.append(h, info)
  const cells = names.map((name) => {
    const row = document.createElement('div')
    row.className = 'stack-row'
    const label = document.createElement('span')
    label.className = 'stack-name'
    label.textContent = name
    const value = document.createElement('span')
    value.className = 'stack-value'
    row.append(label, value)
    el.appendChild(row)
    return value
  })
  return {
    el,
    update(text, values) {
      info.textContent = text
      cells.forEach((c, i) => {
        c.textContent = values[i] ?? ''
      })
    },
  }
}

/** A value as full ten-digit text for panels: no thousands separators, trimmed exponent. */
export function formatNumber(v: number): string {
  if (v === 0) return '0'
  if (Math.abs(v) >= 1e10 || Math.abs(v) < 1e-4) return v.toExponential(9).replace(/\.?0+e/, 'e')
  return String(Number(v.toPrecision(10)))
}
