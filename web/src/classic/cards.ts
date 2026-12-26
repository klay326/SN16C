// Stands in for magnetic cards: things saved by name in this browser, listed under the calculator.
import { loadJSON, saveJSON } from '../shared/storage'

export interface Shelf<C extends { name: string }> {
  storageKey: string
  /** One button per kind of card that can be written. */
  saves: { label: string; make(name: string): C }[]
  /** What can be done with a stored card, besides deleting it. */
  actions(card: C): { label: string; run(): void }[]
  refresh(): void
}

export function cardShelf<C extends { name: string }>({ storageKey, saves, actions, refresh }: Shelf<C>): HTMLElement {
  const shelf = document.createElement('section')
  shelf.className = 'cards-shelf'
  shelf.setAttribute('aria-label', 'Cards')
  const form = document.createElement('form')
  const name = document.createElement('input')
  name.placeholder = 'Name this card'
  name.setAttribute('aria-label', 'Card name')
  name.maxLength = 40
  form.appendChild(name)
  const list = document.createElement('ul')
  shelf.append(form, list)

  const stored = loadJSON<C[]>(storageKey)
  let cards: C[] = Array.isArray(stored) ? stored.filter((c) => typeof c?.name === 'string') : []

  const button = (text: string, label: string, action: () => void) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = text
    b.setAttribute('aria-label', label)
    b.addEventListener('click', action)
    return b
  }

  function draw(): void {
    list.replaceChildren(...cards.map((card) => {
      const row = document.createElement('li')
      const title = document.createElement('span')
      title.textContent = card.name
      row.appendChild(title)
      for (const action of actions(card)) {
        row.appendChild(button(action.label, `${action.label} ${card.name}`, () => {
          action.run()
          refresh()
        }))
      }
      row.appendChild(button('Delete', `Delete ${card.name}`, () => {
        if (!confirm(`Delete the card “${card.name}”?`)) return
        cards = cards.filter((c) => c !== card)
        saveJSON(storageKey, cards)
        draw()
      }))
      return row
    }))
  }

  function write(make: (name: string) => C): void {
    const title = name.value.trim()
    if (!title) return name.focus()
    if (cards.some((c) => c.name === title) && !confirm(`Replace the card “${title}”?`)) return
    cards = [...cards.filter((c) => c.name !== title), make(title)]
    saveJSON(storageKey, cards)
    name.value = ''
    draw()
  }

  for (const save of saves) form.appendChild(button(save.label, save.label, () => write(save.make)))
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    write(saves[0]!.make)
  })

  draw()
  return shelf
}
