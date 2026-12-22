import { describe, expect, it } from 'vitest'
import { photoDayRange } from './photoDates'

describe('photoDayRange', () => {
  it('has no range without any known day', () => {
    expect(photoDayRange([])).toBeNull()
  })

  it('covers a single day', () => {
    expect(photoDayRange(['2026-12-04', '2026-12-04'])).toEqual({ from: '2026-12-04', to: '2026-12-04', inRange: 2 })
  })

  it('keeps a trip with one quiet day together', () => {
    expect(photoDayRange(['2026-10-11', '2026-10-13', '2026-10-14'])).toEqual({ from: '2026-10-11', to: '2026-10-14', inRange: 3 })
  })

  it('leaves out a stray photo from another month', () => {
    expect(photoDayRange(['2026-08-01', '2026-12-04', '2026-12-04', '2026-12-05'])).toEqual({
      from: '2026-12-04',
      to: '2026-12-05',
      inRange: 3,
    })
  })

  it('takes the latest run on a tie', () => {
    expect(photoDayRange(['2026-11-30', '2026-11-01'])).toEqual({ from: '2026-11-30', to: '2026-11-30', inRange: 1 })
  })

  it('keeps the later of two equal trips even when the final run is smaller', () => {
    expect(photoDayRange(['2026-01-01', '2026-01-01', '2026-02-01', '2026-02-02', '2026-03-01'])).toEqual({
      from: '2026-02-01', to: '2026-02-02', inRange: 2,
    })
  })
})
