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
 * Suggest one visit per place, busiest first. Resolve the nearest pin before checking existing visits:
 * a photo taken at a recorded stop must never spill over to the shop next door.
 */
export function placesNearPhotos<P extends Pinned>(
  photos: { position: LatLng; takenAt: string }[],
  places: P[],
  visited: ReadonlySet<number | null>,
  radius = NEAR_PLACE_M,
) {
  const pinned = places.filter((p) => p.latitude !== null && p.longitude !== null)
  const matches = new Map<number, { place: P; count: number; takenAt: string }>()
  for (const { position, takenAt } of photos) {
    let nearest: P | undefined
    let best = radius
    for (const place of pinned) {
      const d = distanceMeters(position, { lat: place.latitude!, lng: place.longitude! })
      if (d < best || (d === best && (!nearest || visited.has(place.id)))) {
        best = d
        nearest = place
      }
    }
    if (!nearest || visited.has(nearest.id)) continue
    const match = matches.get(nearest.id)
    if (match) {
      match.count++
      if (Date.parse(takenAt) < Date.parse(match.takenAt)) match.takenAt = takenAt
    } else {
      matches.set(nearest.id, { place: nearest, count: 1, takenAt })
    }
  }
  return [...matches.values()].sort((a, b) => b.count - a.count)
}
