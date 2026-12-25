import { describe, expect, it } from 'vitest'
import { CM_PER_INCH, formatLength, parseLength } from './units.ts'

describe('formatLength', () => {
  it.each([
    [6, '6"'],
    [12, "1'"],
    [80, '6\' 8"'],
    [143.6, "12'"],
  ])('imperial %d -> %s', (inches, expected) => {
    expect(formatLength(inches, 'imperial')).toBe(expected)
  })

  it.each([
    [10, '25 cm'],
    [60, '1.52 m'],
  ])('metric %d -> %s', (inches, expected) => {
    expect(formatLength(inches, 'metric')).toBe(expected)
  })
})

describe('parseLength', () => {
  it.each([
    ['63', 63],
    ['63"', 63],
    ['63 in', 63],
    ["5'", 60],
    ['5\' 3"', 63],
    ["5'3", 63],
    ['5ft 3in', 63],
    ['5 feet', 60],
    ["5.5'", 66],
    ['5′ 3″', 63],
    ['  24.5 ', 24.5],
    ['.5', 0.5],
    ['254 cm', 100],
    ['2.54m', 100],
    ['25.4 MM', 1],
  ])('imperial %s -> %d in', (text, inches) => {
    expect(parseLength(text, 'imperial')).toBeCloseTo(inches)
  })

  it('reads a bare number as centimetres in metric plans', () => {
    expect(parseLength('100', 'metric')).toBeCloseTo(100 / CM_PER_INCH)
    expect(parseLength("5'", 'metric')).toBe(60)
  })

  it.each(['', ' ', 'abc', '0', "0'", '-5', '5 m 3', '3" 5\'', '1e3', '5..2', "'"])(
    'rejects %j',
    (text) => {
      expect(parseLength(text, 'imperial')).toBeUndefined()
    },
  )
})
