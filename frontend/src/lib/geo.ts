import type { LatLng } from './images'

const EARTH_RADIUS_M = 6_371_000

/** Distance along the ground between two points, in metres. */
export function distanceMeters(a: LatLng, b: LatLng) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** How far a photo may be from a saved place's pin and still count as taken there: a park or a big shop is wide. */
export const NEAR_PLACE_M = 200

interface Pinned {
  id: number
  latitude: number | null
  longitude: number | null
}

/**
 * The saved places these photos were taken at: each photo counts for the nearest place within `radius`, and the
 * places come back with the most photos first. Places without a pin never match.
 */
export function placesNearPhotos<P extends Pinned>(positions: LatLng[], places: P[], radius = NEAR_PLACE_M): P[] {
  const pinned = places.filter((p) => p.latitude !== null && p.longitude !== null)
  const counts = new Map<P, number>()
  for (const position of positions) {
    let nearest: P | undefined
    let best = radius
    for (const place of pinned) {
      const d = distanceMeters(position, { lat: place.latitude!, lng: place.longitude! })
      if (d <= best) {
        best = d
        nearest = place
      }
    }
    if (nearest) counts.set(nearest, (counts.get(nearest) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([place]) => place)
}
