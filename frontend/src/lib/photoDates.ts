import { daysBetween, parseDateOnly } from './dates'

/** Days with no photos allowed inside one outing: a trip's quiet day in the middle doesn't split it. */
const MAX_GAP_DAYS = 1

export interface PhotoDayRange {
  from: string // YYYY-MM-DD
  to: string
  /** How many of the photos fall on these days; the rest were taken on other days. */
  inRange: number
}

/**
 * The days an album made from these photos should cover: the run of days (allowing a one-day gap) that holds
 * the most photos, the latest run on a tie. A few stray old photos in the pick don't stretch the album over months.
 * `days` are the photos' capture days (YYYY-MM-DD, repeats welcome); `null` when none is known.
 */
export function photoDayRange(days: string[]): PhotoDayRange | null {
  const counts = new Map<string, number>()
  for (const day of days) counts.set(day, (counts.get(day) ?? 0) + 1)
  const sorted = [...counts.keys()].sort()
  if (sorted.length === 0) return null

  let best: PhotoDayRange | null = null
  let run: PhotoDayRange = { from: sorted[0]!, to: sorted[0]!, inRange: 0 }
  for (const day of sorted) {
    if (daysBetween(parseDateOnly(run.to), parseDateOnly(day)) > MAX_GAP_DAYS + 1) {
      if (!best || run.inRange >= best.inRange) best = run
      run = { from: day, to: day, inRange: 0 }
    }
    run.to = day
    run.inRange += counts.get(day)!
  }
  // `>=` so the latest run wins a tie.
  return !best || run.inRange >= best.inRange ? run : best
}
