// The paper tape under a printing model: its lines, a tear-off button and any switches.

export function paperTape(lines: () => string[], tear: () => void, switches: { label: () => string; run: () => void }[] = []): HTMLElement {
  const box = document.createElement('section')
  box.className = 'tape'
  const button = (run: () => void) => {
    const b = document.createElement('button')
    b.addEventListener('click', run)
    box.append(b)
    return b
  }
  const modes = switches.map((s) => ({ b: button(s.run), label: s.label }))
  button(tear).textContent = 'Tear off'
  const paper = document.createElement('pre')
  box.append(paper)
  let shown = ''
  window.setInterval(() => {
    for (const { b, label } of modes) if (b.textContent !== label()) b.textContent = label()
    const text = lines().join('\n')
    if (text === shown) return
    paper.textContent = shown = text
    paper.scrollTop = paper.scrollHeight
  }, 100)

  const style = document.createElement('style')
  style.textContent = `
    .tape { max-width: 22rem; margin: 1rem auto; padding: 0.75rem; background: #f4f1e6; color: #24324a; border-radius: 4px; font: 0.8rem/1.4 ui-monospace, monospace; }
    .tape pre { margin: 0.5rem 0 0; max-height: 16rem; overflow: auto; white-space: pre; }
    .tape button { margin-right: 0.5rem; font: inherit; }
  `
  box.append(style)
  return box
}
