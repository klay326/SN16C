// The red LED display of the Classic series: fifteen seven-segment positions drawn as SVG.
// Positions: mantissa sign, eleven for digits and point, exponent sign, two exponent digits.

const SVGNS = 'http://www.w3.org/2000/svg'
const PITCH = 20

// Segments: a top, b upper-right, c lower-right, d bottom, e lower-left, f upper-left, g middle.
const PATHS: Record<string, string> = {
  a: 'M4 1H13', b: 'M14 2.5L13 13', c: 'M12.6 16L11.6 26.5', d: 'M1.5 28H10.5',
  e: 'M.8 26.5L1.8 16', f: 'M2.2 13L3.2 2.5', g: 'M3 14.5H12',
}
const SEGMENTS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg',
  '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', E: 'adefg', r: 'eg', o: 'cdeg',
}

export interface Led {
  el: SVGSVGElement
  update(mantissa: string, exponent: string, blinking: boolean, label: string): void
}

export function createLed(): Led {
  const el = document.createElementNS(SVGNS, 'svg')
  el.setAttribute('class', 'led')
  el.setAttribute('viewBox', `-3 -3 ${15 * PITCH + 3} 34`)
  el.setAttribute('role', 'img')

  return {
    el,
    update(mantissa, exponent, blinking, label) {
      const cells = new Array<string>(15).fill(' ')
      cells[0] = mantissa.startsWith('-') ? '-' : ' '
      ;[...mantissa.replace('-', '')].slice(0, 11).forEach((c, i) => (cells[1 + i] = c))
      if (exponent !== '') {
        cells[12] = exponent.startsWith('-') ? '-' : ' '
        const digits = exponent.replace('-', '')
        cells[13] = digits[0] ?? ' '
        cells[14] = digits[1] ?? ' '
      }
      el.replaceChildren()
      cells.forEach((c, i) => {
        const g = document.createElementNS(SVGNS, 'g')
        g.setAttribute('transform', `translate(${i * PITCH} 0)`)
        if (c === '.') {
          const dot = document.createElementNS(SVGNS, 'circle')
          dot.setAttribute('cx', '6')
          dot.setAttribute('cy', '26')
          dot.setAttribute('r', '2.2')
          g.appendChild(dot)
        } else {
          for (const s of SEGMENTS[c] ?? '') {
            const path = document.createElementNS(SVGNS, 'path')
            path.setAttribute('d', PATHS[s]!)
            g.appendChild(path)
          }
        }
        el.appendChild(g)
      })
      el.classList.toggle('blinking', blinking)
      el.setAttribute('aria-label', label)
    },
  }
}
