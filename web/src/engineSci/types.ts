// Types shared by the scientific engine (port of the declarations in SN16C/Sci/EngineSci.swift).

export type SciVariant = 'c10' | 'c11' | 'c15'

export const VARIANT_BADGE: Record<SciVariant, string> = { c10: '10C', c11: '11C', c15: '15C' }

/** Everything a key on the scientific models can do, named by function. Digits are `d0`…`d9`. */
export type SciAction =
  | 'none' | 'dot' | 'eex' | 'chs' | 'enter' | 'clx' | 'swap' | 'rollDown' | 'rollUp'
  | 'add' | 'sub' | 'mul' | 'div'
  | 'sto' | 'rcl' | 'shiftF' | 'shiftG' | 'on'
  | 'fix' | 'sci' | 'eng' | 'deg' | 'rad' | 'grd'
  | 'sqrt' | 'square' | 'exp' | 'tenX' | 'pow' | 'recip' | 'ln' | 'log'
  | 'sin' | 'cos' | 'tan' | 'asin' | 'acos' | 'atan' | 'hyp' | 'ahyp'
  | 'pi' | 'abs' | 'intg' | 'frac' | 'rnd' | 'fact' | 'perm' | 'comb'
  | 'pct' | 'deltaPct'
  | 'toRect' | 'toPolar' | 'toHMS' | 'fromHMS' | 'toRad' | 'toDeg'
  | 'sigmaPlus' | 'sigmaMinus' | 'mean' | 'stdev' | 'regression'
  | 'clearSigma' | 'clearReg' | 'lastX'
  | 'complexToggle' | 'reIm' | 'toComplex' | 'matrixKey' | 'dim' | 'resultSel' | 'solve' | 'integrate'
  | 'd0' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'

export const digitAction = (d: number): SciAction => `d${d}` as SciAction

/** The digit an action stands for, or null. */
export function digitOfAction(a: SciAction): number | null {
  return a.length === 2 && a[0] === 'd' && a[1]! >= '0' && a[1]! <= '9' ? Number(a[1]) : null
}

export type Prefix = 'none' | 'f' | 'g'
export type DisplayMode = 'fix' | 'sci' | 'eng'
export type Angle = 'degrees' | 'radians' | 'gradians'

/** One program line: a key id with the shift active when it was recorded. */
export interface SciStep {
  prefix: Prefix
  id: string
}

/** What a stack level holds besides its real part: an imaginary part, or a matrix descriptor. Treated as immutable. */
export interface Slot {
  readonly im: number
  readonly matrix: number | null
}

export const emptySlot = (): Slot => ({ im: 0, matrix: null })

/** A 15C matrix, stored row by row. */
export interface Matrix {
  rows: number
  cols: number
  data: number[]
}

export const emptyMatrix = (): Matrix => ({ rows: 0, cols: 0, data: [] })

export type Pending =
  | { kind: 'store'; op: string | null; dot: boolean }
  | { kind: 'recall'; op: string | null; dot: boolean }
  | { kind: 'mode'; mode: DisplayMode }
  /** Waiting for a matrix letter (dim, result, sto, rcl) or a MATRIX command digit (cmd). */
  | { kind: 'matrix'; what: string }

/** Whether a variant's keyboard lacks an action (port of SciVariant.lacks). */
export function lacks(variant: SciVariant, action: SciAction): boolean {
  switch (action) {
    case 'complexToggle': case 'reIm': case 'toComplex': case 'matrixKey':
    case 'dim': case 'resultSel': case 'solve': case 'integrate':
      return variant !== 'c15'
    default:
      break
  }
  if (variant !== 'c10') return false
  switch (action) {
    case 'hyp': case 'ahyp': case 'perm': case 'comb': case 'toRect': case 'toPolar': case 'regression':
      return true
    default:
      return false
  }
}
