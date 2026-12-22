import { describe, expect, it } from 'vitest'
import { distanceMeters, placesNearPhotos } from './geo'

const pin = (id: number, latitude: number | null, longitude: number | null) => ({ id, latitude, longitude })

describe('distanceMeters', () => {
  it('measures a short walk', () => {
    // About 111 m per 0.001° of latitude.
    expect(distanceMeters({ lat: 37.5, lng: 127 }, { lat: 37.501, lng: 127 })).toBeCloseTo(111, 0)
  })

  it('is zero at the same point', () => {
    expect(distanceMeters({ lat: 35.68, lng: 139.79 }, { lat: 35.68, lng: 139.79 })).toBe(0)
  })
})

describe('placesNearPhotos', () => {
  const photo = (lat: number, takenAt = '2026-12-01T12:00:00Z') => ({ position: { lat, lng: 127 }, takenAt })
  const cafe = pin(1, 37.5, 127)
  const park = pin(2, 37.51, 127)
  const unpinned = pin(3, null, null)

  it('finds the places photos were taken at, busiest first', () => {
    const photos = [photo(37.5001), photo(37.5101), photo(37.5099)]
    expect(placesNearPhotos(photos, [cafe, park, unpinned], new Set()).map((m) => m.place.id)).toEqual([2, 1])
  })

  it('leaves out photos far from every pin', () => {
    expect(placesNearPhotos([photo(35)], [cafe, park], new Set())).toEqual([])
  })

  it('counts a photo for the nearest of two close places only', () => {
    const next = pin(4, 37.5005, 127)
    expect(placesNearPhotos([photo(37.5004)], [cafe, next], new Set()).map((m) => m.place.id)).toEqual([4])
  })

  it('does not assign an existing visit to a neighbouring or co-located pin', () => {
    for (const next of [pin(4, 37.501, 127), pin(5, 37.5, 127)]) {
      expect(placesNearPhotos([photo(37.5)], [cafe, next], new Set([cafe.id]))).toEqual([])
    }
  })

  it('uses each stop’s earliest capture regardless of selection order', () => {
    const photos = [photo(37.51, '2026-12-02T10:00:00Z'), photo(37.5), photo(37.51, '2026-12-02T01:00:00Z')]
    expect(placesNearPhotos(photos, [cafe, park], new Set())).toEqual([
      { place: park, count: 2, takenAt: '2026-12-02T01:00:00Z' },
      { place: cafe, count: 1, takenAt: '2026-12-01T12:00:00Z' },
    ])
  })
})
