import { describe, expect, it } from 'vitest'
import { formatValue } from './numeric'

describe('fixed display of very large numbers', () => {
  it('turns to scientific instead of NaN', () => {
    expect(formatValue(1e49, { style: 'fix', places: 2 })).toEqual({ mantissa: '1.000000000', exponent: '49' })
    expect(formatValue(-3e20, { style: 'fix', places: 2 })).toEqual({ mantissa: '-3.000000000', exponent: '20' })
  })
})
