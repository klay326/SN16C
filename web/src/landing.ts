import { registerServiceWorker } from './shared/pwa'
import './landing.css'

registerServiceWorker('./')

// Small drawn previews of each calculator's face, in the Swift app's proportions (CSS/SVG only).
const GOLD = '#eba326'
const BLUE = '#3899e6'
const DARK = '#3a3a3a'

function voyagerPreview(model: string, text: string): string {
  let keys = ''
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 10; c++) {
      if (r === 3 && c === 5) continue
      if (c === 5 && r >= 2) continue
      const x = 40 + c * 74
      const y = 196 + r * 88
      const tall = false
      const fill = r === 3 && c === 1 ? GOLD : r === 3 && c === 2 ? BLUE : DARK
      keys += `<rect x="${x}" y="${y}" width="56" height="${tall ? 142 : 54}" rx="6" fill="${fill}" stroke="#000" stroke-width="6"/>`
      if (fill === DARK) keys += `<rect x="${x}" y="${y + 38}" width="56" height="16" rx="3" fill="#141414"/>`
    }
  }
  keys += `<rect x="410" y="372" width="56" height="142" rx="6" fill="${DARK}" stroke="#000" stroke-width="6"/>`
  return (
    `<svg viewBox="0 0 802 562" aria-hidden="true" focusable="false">` +
    `<defs><linearGradient id="gm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dcdcdc"/><stop offset=".4" stop-color="#b9b9b9"/><stop offset=".6" stop-color="#cbcbcb"/><stop offset="1" stop-color="#a6a6a6"/></linearGradient>` +
    `<linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#858585"/><stop offset="1" stop-color="#f2f2f2"/></linearGradient></defs>` +
    `<rect width="802" height="562" rx="22" fill="#141414"/>` +
    `<rect x="16" width="770" height="160" fill="url(#gm)"/>` +
    `<rect x="105" y="37" width="436" height="97" rx="9" fill="url(#gl)"/><rect x="123" y="41" width="400" height="88" rx="4" fill="#8a948a"/>` +
    `<text x="510" y="112" text-anchor="end" font-family="ui-monospace,Menlo,monospace" font-style="italic" font-weight="700" font-size="66" fill="#1c1f1c" letter-spacing="4">${text}</text>` +
    `<rect x="704" y="52" width="66" height="30" rx="8" fill="#0d0d0d"/><rect x="709" y="57" width="56" height="20" rx="3" fill="#ccc"/><text x="737" y="73" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-weight="900" font-size="15" fill="#111">${model}</text>` +
    `<rect x="19" y="175" width="764" height="378" rx="10" fill="#1d1d1f" stroke="#b8b8b8" stroke-width="6"/>` +
    keys +
    `</svg>`
  )
}

function preview41(): string {
  let keys = ''
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 5; c++) {
      if (r === 3 && c === 1) continue
      const wide = r === 3 && c === 0
      const x = 38 + c * 70
      const y = 250 + r * 47
      const fill = r === 2 && c === 0 ? GOLD : r >= 4 && c > 0 ? '#454545' : '#363636'
      keys += `<rect x="${x}" y="${y}" width="${wide ? 128 : 58}" height="30" rx="5" fill="${fill}" stroke="#000" stroke-width="4"/>`
      keys += `<rect x="${x}" y="${y + 22}" width="${wide ? 128 : 58}" height="8" rx="3" fill="#111" opacity=".8"/>`
    }
  }
  return (
    `<svg viewBox="0 0 414 290" aria-hidden="true" focusable="false">` +
    `<defs><linearGradient id="gk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8c8c8c"/><stop offset="1" stop-color="#f5f5f5"/></linearGradient></defs>` +
    `<rect width="414" height="643" rx="22" fill="#141414"/>` +
    `<rect x="18" y="16" width="378" height="100" rx="8" fill="#232323" stroke="#e8a838" stroke-opacity=".35"/>` +
    `<rect x="32" y="30" width="262" height="72" rx="7" fill="url(#gk)"/><rect x="37" y="35" width="252" height="62" rx="3" fill="#8a948a"/>` +
    `<text x="284" y="86" text-anchor="end" font-family="ui-monospace,Menlo,monospace" font-style="italic" font-weight="700" font-size="30" fill="#1c1f1c" letter-spacing="2">0.0000</text>` +
    `<rect x="322" y="52" width="66" height="40" rx="8" fill="#0d0d0d"/><rect x="327" y="57" width="56" height="30" rx="3" fill="#ccc"/><text x="355" y="78" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-weight="900" font-size="15" fill="#111">41CX</text>` +
    `<rect x="170" y="128" width="64" height="22" rx="4" fill="#e8a838"/><rect x="82" y="128" width="64" height="22" rx="4" fill="#2b2b2b"/><rect x="258" y="128" width="64" height="22" rx="4" fill="#2b2b2b"/>` +
    `<rect x="19" y="168" width="376" height="456" rx="9" fill="#1d1d1f" stroke="#b8b8b8" stroke-width="4"/>` +
    keys +
    `</svg>`
  )
}

function preview35(text = '3.141592654', shift?: string): string {
  let keys = ''
  for (let r = 0; r < 8; r++) {
    const cols = r < 4 ? 5 : 4
    for (let c = 0; c < cols; c++) {
      if (r === 3 && c === 1) continue
      const step = cols === 5 ? 76 : 95
      const wide = r === 3 && c === 0
      const x = 32 + c * step
      const y = 130 + r * 54
      const fill = shift && r === 0 && c === 4 ? shift : r >= 4 && c > 0 ? '#d8d4c6' : r === 3 || r >= 4 || (r === 0 && c === 4) ? '#346d92' : '#3c3b38'
      keys += `<rect x="${x}" y="${y}" width="${wide ? 128 : 52}" height="34" rx="6" fill="${fill}"/>`
    }
  }
  return (
    `<svg viewBox="0 0 414 290" aria-hidden="true" focusable="false">` +
    `<rect width="414" height="643" rx="28" fill="#1d1c1a"/>` +
    `<rect x="32" y="26" width="350" height="76" rx="10" fill="#230b0a"/>` +
    `<text x="360" y="80" text-anchor="end" font-family="ui-monospace,Menlo,monospace" font-style="italic" font-weight="700" font-size="42" fill="#ff3b24" letter-spacing="3">${text}</text>` +
    keys +
    `</svg>`
  )
}

for (const link of document.querySelectorAll<HTMLElement>('.card a[href]')) {
  const is41 = link.getAttribute('href')?.includes('41')
  const holder = document.createElement('span')
  holder.className = 'preview'
  const id = link.getAttribute('href') ?? ''
  const look: Record<string, [string, string]> = {
    './16c/': ['16C', 'bEEF h'],
    './12c/': ['12C', '1,234.56'],
    './15c/': ['15C', '-3.1416'],
    './11c/': ['11C', '0.7071'],
    './10c/': ['10C', '42.0000'],
  }
  const [model, text] = look[id] ?? ['', '0']
  holder.innerHTML = id === './35/' ? preview35() : id === './45/' ? preview35('12.2638', '#e8a030') : id === './55/' ? preview35('00.01.01 23', '#59a8e0') : id === './65/' ? preview35('1771.56', '#c9c5b8') : id === './67/' ? preview35('31 25 11', '#e0a030') : id === './70/' ? preview35('12597.12', '#e8a030') : id === './31e/' ? preview35('3.1751', '#d9a441') : id === './37e/' ? preview35('2479.30', '#d9a441') : id === './28s/' ? preview35('« DUP * »', '#ee7a6d') : id === './17bii/' ? preview35('PMT=-235.64', '#e8a030') : id === './19bii/' ? preview35('IRR%=13.96', '#e8a030') : id === './42s/' ? preview35('x: 3.1416', '#f0a128') : id === './32sii/' ? preview35('2 3/8', '#f0a128') : id === './32s/' ? preview35('3.1416', '#f0a128') : id === './92/' ? preview35('49911.10', '#59a8e0') : id === './91/' ? preview35('15.00', '#f0a128') : id === './97/' ? preview35('28.27', '#f0a128') : id === './19c/' ? preview35('7.00', '#59a8e0') : id === './34c/' ? preview35('9.2843', '#d9a441') : id === './38e/' ? preview35('-804.62', '#59a8e0') : id === './33e/' ? preview35('01  12 07', '#d9a441') : id === './32e/' ? preview35('0.9931', '#59a8e0') : id === './29c/' ? preview35('01  15 13 01', '#59a8e0') : id === './27/' ? preview35('-5054.61', '#59a8e0') : id === './25/' ? preview35('01  15 02', '#59a8e0') : id === './22/' ? preview35('3871.46', '#e8a030') : id === './80/' ? preview35('108.489240', '#e8a030') : id === './21/' ? preview35('3.1415926 -21', '#59a8e0') : is41 ? preview41() : voyagerPreview(model, text)
  link.prepend(holder)
}
