// The 35 keys of the 41's keyboard (port of HP41/Layout41.swift). The ON, USER, PRGM and ALPHA
// switches are separate (ids `user`, `prgm`, `alpha`).

export type KeyRole = 'normal' | 'shift' | 'enter' | 'digit'

export interface Key41Spec {
  row: number
  col: number
  label: string
  /** The gold legend above the key. */
  shiftLabel: string | null
  /** The character the key types in ALPHA mode. */
  alpha: string
  plain: string
  shifted: string | null
  role: KeyRole
  id: string
}

function k(
  row: number, col: number, label: string, shiftLabel: string | null = null, alpha = '',
  plain: string | null = null, shifted: string | null = null, role: KeyRole = 'normal',
): Key41Spec {
  return { row, col, label, shiftLabel, alpha, plain: plain ?? label, shifted, role, id: `${row}-${col}` }
}

export const KEYS: Key41Spec[] = [
  k(0, 0, 'Σ+', 'Σ−', 'A', 'Σ+', 'Σ-'),
  k(0, 1, '1/x', 'y^x', 'B', '1/X', 'Y^X'),
  k(0, 2, '√x', 'x²', 'C', 'SQRT', 'X^2'),
  k(0, 3, 'LOG', '10^x', 'D', 'LOG', '10^X'),
  k(0, 4, 'LN', 'e^x', 'E', 'LN', 'E^X'),

  k(1, 0, 'x⇄y', '%', 'F', 'X<>Y', '%'),
  k(1, 1, 'R↓', '%CH', 'G', 'RDN', '%CH'),
  k(1, 2, 'SIN', 'SIN⁻¹', 'H', 'SIN', 'ASIN'),
  k(1, 3, 'COS', 'COS⁻¹', 'I', 'COS', 'ACOS'),
  k(1, 4, 'TAN', 'TAN⁻¹', 'J', 'TAN', 'ATAN'),

  k(2, 0, '', null, '', 'SHIFT', null, 'shift'),
  k(2, 1, 'XEQ', 'ASN', 'K', 'XEQ', 'ASN'),
  k(2, 2, 'STO', 'LBL', 'L', 'STO', 'LBL'),
  k(2, 3, 'RCL', 'GTO', 'M', 'RCL', 'GTO'),
  k(2, 4, 'SST', 'BST', 'N', 'SST', 'BST'),

  k(3, 0, 'ENTER↑', 'CATALOG', '', 'ENTER↑', 'CATALOG', 'enter'),
  k(3, 2, 'CHS', 'ISG', 'O', 'CHS', 'ISG'),
  k(3, 3, 'EEX', 'RTN', 'P', 'EEX', 'RTN'),
  k(3, 4, '←', 'CLA', '', '←', 'CLA'),

  k(4, 1, '−', 'x=y?', 'Q', '-', 'X=Y?', 'normal'),
  k(4, 2, '7', 'SF', 'R', '7', 'SF', 'digit'),
  k(4, 3, '8', 'CF', 'S', '8', 'CF', 'digit'),
  k(4, 4, '9', 'FS?', 'T', '9', 'FS?', 'digit'),

  k(5, 1, '+', 'x≤y?', 'U', '+', 'X≤Y?'),
  k(5, 2, '4', 'BEEP', 'V', '4', 'BEEP', 'digit'),
  k(5, 3, '5', 'P-R', 'W', '5', 'P-R', 'digit'),
  k(5, 4, '6', 'R-P', 'X', '6', 'R-P', 'digit'),

  k(6, 1, '×', 'x>y?', 'Y', '×', 'X>Y?'),
  k(6, 2, '1', 'FIX', 'Z', '1', 'FIX', 'digit'),
  k(6, 3, '2', 'SCI', '=', '2', 'SCI', 'digit'),
  k(6, 4, '3', 'ENG', '?', '3', 'ENG', 'digit'),

  k(7, 1, '÷', 'x=0?', ':', '÷', 'X=0?'),
  k(7, 2, '0', 'π', ' ', '0', 'PI', 'digit'),
  k(7, 3, '•', 'LASTx', ',', '·', 'LASTX', 'digit'),
  k(7, 4, 'R/S', 'PSE', ' ', 'R/S', 'PSE'),
]

export const BY_ID: Map<string, Key41Spec> = new Map(KEYS.map((s) => [s.id, s]))

/** The key with this plain function name, for keyboard shortcuts and tests. */
export function idForPlain(name: string): string | null {
  return KEYS.find((s) => s.plain === name)?.id ?? null
}

/** The key whose alpha character is this one (first match). */
export function idForAlpha(ch: string): string | null {
  return KEYS.find((s) => s.alpha === ch)?.id ?? null
}
