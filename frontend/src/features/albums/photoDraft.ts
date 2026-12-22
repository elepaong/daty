import type { QueryClient } from '@tanstack/react-query'
import { api } from '../../lib/api'
import { addDays, parseDateOnly, rangesOverlap, toDateInput, toLocalIso } from '../../lib/dates'
import type { Messages } from '../../lib/messages'
import { placesNearPhotos } from '../../lib/geo'
import { readPhotoMeta } from '../../lib/images'
import { photoDayRange } from '../../lib/photoDates'
import { keys, settleWithLimit } from '../../lib/queries'
import type { AlbumSummary, Place } from '../../lib/types'
import { isVideoFile, readVideoTakenAt } from '../../lib/videos'
import type { NewAlbumDraft } from './CreateAlbumSheet'

// Each read touches only the file's header, but a hundred at once is still a lot for a phone.
const READ_CONCURRENCY = 4

export interface PhotoAlbumDraft {
  draft: NewAlbumDraft
  /** A date album already holding these days: the photos belong there rather than in a new album. */
  existing: AlbumSummary | undefined
}

/**
 * An album to make from picked photos: the days they were taken (the busiest run of days), that time's visits
 * not yet in an album, saved places the photos were taken at (by their GPS) that have no visit yet, and a title
 * from those places, or the day when there were none.
 */
export async function draftFromPhotos(
  files: File[],
  albums: AlbumSummary[],
  queryClient: QueryClient,
  t: Messages,
): Promise<PhotoAlbumDraft> {
  const read = await settleWithLimit(files, READ_CONCURRENCY, async (file) =>
    // Videos keep their place in a QuickTime atom that isn't worth reading here; their time is enough.
    isVideoFile(file) ? { takenAt: await readVideoTakenAt(file), position: null } : readPhotoMeta(file),
  )
  const metas = read.flatMap((r) => {
    if (r.status !== 'fulfilled' || !r.value.takenAt) return []
    const captured = new Date(r.value.takenAt)
    return [{ day: toDateInput(captured), takenAt: toLocalIso(captured), position: r.value.position }]
  })
  const days = metas.map((m) => m.day)
  const today = toDateInput(new Date())
  const range = photoDayRange(days) ?? { from: today, to: today, inRange: 0 }

  const records = await queryClient
    .fetchQuery({
      queryKey: keys.recordRange(range.from, range.to),
      queryFn: () => api.records(parseDateOnly(range.from), addDays(parseDateOnly(range.to), 1)),
    })
    .catch(() => null)
  const visits = (records ?? [])
    .filter((r) => r.type === 'RECORD' && r.albumId === null)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))

  // Only photos from the album's days point at its places; a stray old photo's spot isn't part of this outing.
  const photos = metas.flatMap(({ position, day, takenAt }) =>
    position && day >= range.from && day <= range.to ? [{ position, takenAt }] : [],
  )
  // Visits linked to another album still count. If records failed to load, don't guess new visits.
  const visited = new Set(records?.filter((r) => r.type === 'RECORD').map((r) => r.placeId))
  const nearby = records && photos.length ? placesNearPhotos(photos, await savedPlaces(queryClient), visited) : []
  const placeNames = [...new Set([...visits.map((r) => r.place?.name ?? r.title), ...nearby.map((m) => m.place.name)])]

  return {
    draft: {
      title: placeNames.length > 0 ? t.albums.placesTitle(placeNames[0]!, placeNames.length - 1) : t.albums.datedTitle(t.dates.monthDay(parseDateOnly(range.from))),
      albumDate: range.from,
      albumEndDate: range.to,
      recordIds: visits.map((r) => r.id),
      visitAtByPlace: Object.fromEntries(nearby.map(({ place, takenAt }) => [place.id, takenAt])),
      files,
      otherDays: days.length - range.inRange,
    },
    existing: albums.find((a) => !a.monthly && rangesOverlap(a.albumDate, a.albumEndDate, range.from, range.to)),
  }
}

function savedPlaces(queryClient: QueryClient) {
  return queryClient.fetchQuery({ queryKey: keys.places, queryFn: api.places, staleTime: 60_000 }).catch((): Place[] => [])
}

