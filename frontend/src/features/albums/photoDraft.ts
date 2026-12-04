import type { QueryClient } from '@tanstack/react-query'
import { api } from '../../lib/api'
import { addDays, parseDateOnly, rangesOverlap, toDateInput } from '../../lib/dates'
import type { Messages } from '../../lib/messages'
import { placesNearPhotos } from '../../lib/geo'
import { readPhotoMeta } from '../../lib/images'
import { photoDayRange } from '../../lib/photoDates'
import { keys, settleWithLimit } from '../../lib/queries'
import type { AlbumSummary, DateRecord, Place } from '../../lib/types'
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
  const metas = read.flatMap((r) => (r.status === 'fulfilled' && r.value.takenAt ? [{ day: toDateInput(new Date(r.value.takenAt)), position: r.value.position }] : []))
  const days = metas.map((m) => m.day)
  const today = toDateInput(new Date())
  const range = photoDayRange(days) ?? { from: today, to: today, inRange: 0 }

  const records = await queryClient
    .fetchQuery({
      queryKey: keys.recordRange(range.from, range.to),
      queryFn: () => api.records(parseDateOnly(range.from), addDays(parseDateOnly(range.to), 1)),
    })
    .catch((): DateRecord[] => [])
  const visits = records
    .filter((r) => r.type === 'RECORD' && r.albumId === null)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))

  // Only photos from the album's days point at its places; a stray old photo's spot isn't part of this outing.
  const positions = metas.flatMap((m) => (m.position && m.day >= range.from && m.day <= range.to ? [m.position] : []))
  const visited = new Set(visits.map((r) => r.placeId))
  const nearby = positions.length > 0 ? placesNearPhotos(positions, (await savedPlaces(queryClient)).filter((p) => !visited.has(p.id))) : []
  const placeNames = [...new Set([...visits.map((r) => r.place?.name ?? r.title), ...nearby.map((p) => p.name)])]

  return {
    draft: {
      title: placeNames.length > 0 ? t.albums.placesTitle(placeNames[0]!, placeNames.length - 1) : t.albums.datedTitle(t.dates.monthDay(parseDateOnly(range.from))),
      albumDate: range.from,
      albumEndDate: range.to,
      recordIds: visits.map((r) => r.id),
      placeIds: nearby.map((p) => p.id),
      files,
      otherDays: days.length - range.inRange,
    },
    existing: albums.find((a) => !a.monthly && rangesOverlap(a.albumDate, a.albumEndDate, range.from, range.to)),
  }
}

function savedPlaces(queryClient: QueryClient) {
  return queryClient.fetchQuery({ queryKey: keys.places, queryFn: api.places, staleTime: 60_000 }).catch((): Place[] => [])
}

