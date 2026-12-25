// "Zoom" view for the wide faces on phones: the calculator fills the screen, turned a quarter
// turn when the phone is upright so it can use the long side.

export function addZoom(toolbar: HTMLElement): void {
  const open = document.createElement('button')
  open.type = 'button'
  open.className = 'toggle zoom-open'
  open.textContent = 'Zoom'

  const close = document.createElement('button')
  close.type = 'button'
  close.className = 'toggle zoom-close'
  close.textContent = '✕'
  close.setAttribute('aria-label', 'Close zoom view')

  const set = (on: boolean) => document.body.classList.toggle('zoomed', on)
  open.addEventListener('click', () => set(true))
  close.addEventListener('click', () => set(false))
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') set(false)
  })

  // Before the last button (Reset), so the destructive one stays at the end.
  toolbar.insertBefore(open, toolbar.lastElementChild)
  document.body.appendChild(close)
}
