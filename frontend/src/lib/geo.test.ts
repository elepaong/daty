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
  const cafe = pin(1, 37.5, 127)
  const park = pin(2, 37.51, 127)
  const unpinned = pin(3, null, null)

  it('finds the places photos were taken at, busiest first', () => {
    const photos = [
      { lat: 37.5001, lng: 127 },
      { lat: 37.5101, lng: 127 },
      { lat: 37.5099, lng: 127.0001 },
    ]
    expect(placesNearPhotos(photos, [cafe, park, unpinned]).map((p) => p.id)).toEqual([2, 1])
  })

  it('leaves out photos far from every pin', () => {
    expect(placesNearPhotos([{ lat: 35, lng: 135 }], [cafe, park])).toEqual([])
  })

  it('counts a photo for the nearest of two close places only', () => {
    const next = pin(4, 37.5005, 127)
    expect(placesNearPhotos([{ lat: 37.5004, lng: 127 }], [cafe, next]).map((p) => p.id)).toEqual([4])
  })
})
