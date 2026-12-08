// The 10C, 11C and 15C share one 4 × 10 grid (port of SN16C/Sci/LayoutSci.swift).
// Legends use the markup of shared/keypad.ts; each model hides what it lacks.
import { digitAction, lacks, type SciAction, type SciVariant } from './types'

export interface SciKeySpec {
  row: number
  col: number
  label: string
  plain: SciAction
  f?: { label: string; action: SciAction }
  g?: { label: string; action: SciAction }
  role?: 'op' | 'on' | 'enter' | 'shiftF' | 'shiftG'
  id: string
}

const k = (
  row: number, col: number, label: string, plain: SciAction,
  f?: [string, SciAction], g?: [string, SciAction], role?: SciKeySpec['role'],
): SciKeySpec => ({
  row, col, label, plain, role, id: `${row}-${col}`,
  f: f ? { label: f[0], action: f[1] } : undefined,
  g: g ? { label: g[0], action: g[1] } : undefined,
})

export const KEYS_SCI: SciKeySpec[] = [
  k(0, 0, '√{x}', 'sqrt', undefined, ['{x}²', 'square']),
  k(0, 1, 'e{x}', 'exp', undefined, ['LN', 'ln']),
  k(0, 2, '10{x}', 'tenX', undefined, ['LOG', 'log']),
  k(0, 3, '{y}^{x}', 'pow', undefined, ['%', 'pct']),
  k(0, 4, '1/{x}', 'recip', undefined, ['Δ%', 'deltaPct']),
  k(0, 5, 'CHS', 'chs', ['MATRIX', 'matrixKey'], ['ABS', 'abs']),
  k(0, 6, '7', 'd7', ['FIX', 'fix'], ['DEG', 'deg']),
  k(0, 7, '8', 'd8', ['SCI', 'sci'], ['RAD', 'rad']),
  k(0, 8, '9', 'd9', ['ENG', 'eng'], ['GRD', 'grd']),
  k(0, 9, '÷', 'div', ['SOLVE', 'solve'], undefined, 'op'),

  k(1, 0, 'SST', 'none', undefined, ['BST', 'none']),
  k(1, 1, 'GTO', 'none', ['HYP', 'hyp'], ['HYP⁻¹', 'ahyp']),
  k(1, 2, 'SIN', 'sin', ['DIM', 'dim'], ['SIN⁻¹', 'asin']),
  k(1, 3, 'COS', 'cos', ['RESULT', 'resultSel'], ['COS⁻¹', 'acos']),
  k(1, 4, 'TAN', 'tan', undefined, ['TAN⁻¹', 'atan']),
  k(1, 5, 'EEX', 'eex', ['CMPLX', 'complexToggle'], ['π', 'pi']),
  k(1, 6, '4', 'd4', ['→R', 'toRect'], ['→P', 'toPolar']),
  k(1, 7, '5', 'd5', ['→H.MS', 'toHMS'], ['→H', 'fromHMS']),
  k(1, 8, '6', 'd6', ['→RAD', 'toRad'], ['→DEG', 'toDeg']),
  k(1, 9, '×', 'mul', ['∫xy', 'integrate'], undefined, 'op'),

  k(2, 0, 'R/S', 'none', ['P/R', 'none']),
  k(2, 1, 'GSB', 'none', undefined, ['RTN', 'none']),
  k(2, 2, 'R↓', 'rollDown', ['CL PRGM', 'none'], ['R↑', 'rollUp']),
  k(2, 3, '{x}≷{y}', 'swap', ['Re≷Im', 'reIm'], ['TEST', 'none']),
  k(2, 4, 'CL{x}', 'clx', ['CL Σ', 'clearSigma'], ['CL REG', 'clearReg']),
  k(2, 5, 'ENTER', 'enter', ['→C', 'toComplex'], ['LST{x}', 'lastX'], 'enter'),
  k(2, 6, '1', 'd1', ['{x̄}', 'mean'], ['{ŷ},r', 'regression']),
  k(2, 7, '2', 'd2', ['{s}', 'stdev'], ['C{y},{x}', 'comb']),
  k(2, 8, '3', 'd3', ['{x}!', 'fact'], ['P{y},{x}', 'perm']),
  k(2, 9, '−', 'sub', undefined, undefined, 'op'),

  k(3, 0, 'ON', 'on', undefined, undefined, 'on'),
  k(3, 1, 'f', 'shiftF', undefined, undefined, 'shiftF'),
  k(3, 2, 'g', 'shiftG', undefined, undefined, 'shiftG'),
  k(3, 3, 'STO', 'sto'),
  k(3, 4, 'RCL', 'rcl'),
  k(3, 6, '0', 'd0', ['FRAC', 'frac'], ['INT', 'intg']),
  k(3, 7, '•', 'dot', ['RND', 'rnd']),
  k(3, 8, 'Σ+', 'sigmaPlus', undefined, ['Σ−', 'sigmaMinus']),
  k(3, 9, '+', 'add', undefined, undefined, 'op'),
]

const BY_ID = new Map(KEYS_SCI.map((s) => [s.id, s]))

export function keySpec(id: string): SciKeySpec | undefined {
  return BY_ID.get(id)
}

/** The id of the key whose plain action is `action` (used by keyboard shortcuts and tests). */
export function idFor(action: SciAction): string | null {
  return KEYS_SCI.find((s) => s.plain === action)?.id ?? null
}

/** A key with the legends this variant lacks hidden. */
export function visibleLegends(spec: SciKeySpec, variant: SciVariant): { f?: string; g?: string } {
  return {
    f: spec.f && !lacks(variant, spec.f.action) ? spec.f.label : undefined,
    g: spec.g && !lacks(variant, spec.g.action) ? spec.g.label : undefined,
  }
}

export { digitAction }
