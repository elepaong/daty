import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { MonthButton } from '../../components/MonthButton'
import { Field, inputClass } from '../../components/Field'
import { categoryOf } from '../../lib/categories'
import { addDays, addMonths, daysBetween, formatSlashDay, fromInputs, parseDateOnly, rangesOverlap, toDateInput, toTimeInput } from '../../lib/dates'
import { errorMessage } from '../../lib/api'
import { stashUploads } from '../../lib/pendingUploads'
import { useAlbums, usePlaces, useRangeRecords } from '../../lib/queries'
import { useT } from '../../lib/i18n'
import type { Album, Place, PlaceCategory } from '../../lib/types'
import type { NewAlbumDraft } from './CreateAlbumSheet'
import { SavedPlacePicker } from '../records/SavedPlacePicker'

/** Either a day or span of days, or a month for a monthly album. */
export type AlbumFormValues = AlbumFormFields & ({ albumDate: string; albumEndDate: string | null } | { albumMonth: string })

interface AlbumFormFields {
  title: string
  highlightNote: string // trimmed; empty when there is none
  recordIds: number[]
  placeIds: number[]
  visitAt: string
  visitAtByPlace?: Record<number, string>
}

interface Props {
  /** The album being edited; a new album starts empty on today. */
  album?: Album
  /** Starting values for a new album, e.g. from a date just marked as done. */
  draft?: NewAlbumDraft
  submitLabel: string
  isPending: boolean
  error: Error | null
  footer?: ReactNode
  onSubmit: (values: AlbumFormValues) => void
}

/** Album name, its day, span of days or month, the visits it bundles and its highlight — shared by the create and edit sheets. */
export function AlbumForm({ album, draft, submitLabel, isPending, error, footer, onSubmit }: Props) {
  const t = useT()
  const [title, setTitle] = useState(album?.title ?? draft?.title ?? '')
  // A monthly album keeps a month of everyday photos (home, usual spots) beside the date albums.
  const [monthly, setMonthly] = useState(album?.monthly ?? false)
  const [date, setDate] = useState(album && !album.monthly ? album.albumDate : (draft?.albumDate ?? toDateInput(new Date())))
  const [endDate, setEndDate] = useState(album && !album.monthly ? album.albumEndDate : (draft?.albumEndDate ?? date))
  const [month, setMonth] = useState(() => parseDateOnly((album?.albumDate ?? date).slice(0, 7) + '-01'))
  const [highlight, setHighlight] = useState(album?.highlightNote ?? '')
  const [picked, setPicked] = useState<Set<number>>(new Set(album?.recordIds ?? draft?.recordIds))
  // A null entry is a manual choice. A photo suggestion only applies while its day is in range.
  const [selected, setSelected] = useState<Record<number, string | null>>(draft?.visitAtByPlace ?? {})
  const [choosingPlaces, setChoosingPlaces] = useState(false)
  const { data: places = [] } = usePlaces()
  const { data: albums = [] } = useAlbums()
  const multiDay = date !== '' && endDate > date
  const days = multiDay ? daysBetween(parseDateOnly(date), parseDateOnly(endDate)) + 1 : 1
  // One album per day: point at the album already holding one of these days instead of starting another.
  const dayAlbum =
    !monthly && date
      ? albums.find((a) => a.id !== album?.id && !a.monthly && rangesOverlap(a.albumDate, a.albumEndDate, date, endDate))
      : undefined

  // Offer the visits on the chosen days (or the whole month) so the album shows where it was taken.
  const from = monthly ? toDateInput(month) : date || toDateInput(new Date())
  const to = monthly ? toDateInput(addDays(addMonths(month, 1), -1)) : multiDay ? endDate : from
  const spansDays = monthly || multiDay
  const { data: rangeRecords = [] } = useRangeRecords(from, to)
  const dayRecords = rangeRecords.filter((r) => {
    const day = toDateInput(new Date(r.scheduledAt))
    return r.type === 'RECORD' && (r.albumId === null || r.albumId === album?.id) && day >= from && day <= to
  })
  // Manual picks share a day. Photo suggestions keep their individual capture times.
  const today = toDateInput(new Date())
  const [visitDay, setVisitDay] = useState('')
  const newVisitDay = monthly ? (visitDay >= from && visitDay <= to ? visitDay : today >= from && today <= to ? today : from) : date

  // A place already visited in a checked record doesn't need another visit.
  const visitedPlaceIds = new Set(dayRecords.filter((r) => picked.has(r.id)).map((r) => r.placeId))
  const pickable = places.filter((p) => !visitedPlaceIds.has(p.id))
  function inRange(time: string) {
    const day = time.slice(0, 10)
    return day >= from && day <= to
  }
  const visitAtByPlace: Record<number, string> = {}
  const addedPlaces: (Place & { captured: Date | null })[] = []
  for (const place of pickable) {
    const time = selected[place.id]
    if (time === undefined || (time && !inRange(time))) continue
    if (time) visitAtByPlace[place.id] = time
    addedPlaces.push({ ...place, captured: time ? new Date(time) : null })
  }
  addedPlaces.sort((a, b) => (a.captured?.getTime() ?? Number.MAX_SAFE_INTEGER) - (b.captured?.getTime() ?? Number.MAX_SAFE_INTEGER))
  const photoPlaceCount = Object.keys(visitAtByPlace).length
  const hasManualPlaces = addedPlaces.length > photoPlaceCount

  const canSave = title.trim() !== '' && (monthly || date !== '') && !dayAlbum && !isPending

  function toggle(id: number) {
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function togglePlace(id: number) {
    const next = { ...selected }
    if (addedPlaces.some((p) => p.id === id)) delete next[id]
    else {
      const time = draft?.visitAtByPlace?.[id]
      next[id] = time && inRange(time) ? time : null
    }
    setSelected(next)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!canSave) return
    const visits = {
      highlightNote: highlight.trim(),
      recordIds: [...picked].filter((id) => dayRecords.some((r) => r.id === id)),
      placeIds: addedPlaces.map((p) => p.id),
      visitAt: fromInputs(newVisitDay, '12:00').toISOString(),
      visitAtByPlace: photoPlaceCount ? visitAtByPlace : undefined,
    }
    if (monthly) {
      onSubmit({ title: title.trim(), albumMonth: from.slice(0, 7), ...visits })
      return
    }
    onSubmit({ title: title.trim(), albumDate: date, albumEndDate: multiDay ? endDate : null, ...visits })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label={t.albums.name}>
        <input required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t.albums.namePlaceholder} className={inputClass} />
      </Field>
      {/* A day, a span of days for a trip (the end follows the start until it's moved on its own), or a month. */}
      <div className="flex flex-col gap-1">
        <span className="flex min-h-11 items-center gap-2 text-[12px] leading-normal font-semibold text-muted">
          {t.albums.period}
          <span className="ui-badge">{monthly ? t.albums.wholeMonth : multiDay ? t.albums.tripLength(days - 1, days) : t.albums.oneDay}</span>
          <span className="ml-auto flex gap-3">
            {multiDay && !monthly && (
              <button type="button" onClick={() => setEndDate(date)} className="ui-hit-y text-[12px] font-semibold text-brand-text">
                {t.albums.makeOneDay}
              </button>
            )}
            <button type="button" onClick={() => setMonthly(!monthly)} className="ui-hit-y text-[12px] font-semibold text-brand-text">
              {monthly ? t.albums.byDate : t.albums.byMonth}
            </button>
          </span>
        </span>
        {monthly ? (
          <>
            <div className="flex items-center gap-2" role="group" aria-label={t.albums.month}>
              <MonthButton direction="left" label={t.albums.prevMonth} onClick={() => setMonth(addMonths(month, -1))} />
              <span className={`${inputClass} flex min-w-0 flex-1 items-center justify-center font-semibold`}>{t.dates.yearMonth(month)}</span>
              <MonthButton direction="right" label={t.albums.nextMonth} onClick={() => setMonth(addMonths(month, 1))} />
            </div>
            <p className="rounded-xl bg-sand-soft px-3 py-2 text-[12px] text-muted">{t.albums.monthlyHint}</p>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <input
              required
              type="date"
              aria-label={t.common.date}
              value={date}
              onChange={(e) => {
                const next = e.target.value
                if (!multiDay || endDate < next) setEndDate(next)
                setDate(next)
                setPicked(new Set())
              }}
              className={`${inputClass} min-w-0 flex-1`}
            />
            <span className="text-muted">~</span>
            <input
              type="date"
              aria-label={t.albums.period}
              value={endDate}
              min={date}
              onChange={(e) => setEndDate(e.target.value && e.target.value >= date ? e.target.value : date)}
              className={`${inputClass} min-w-0 flex-1`}
            />
          </div>
        )}
      </div>
      {dayAlbum && (
        <p className="-mt-2 flex flex-col gap-1 rounded-xl bg-coral-soft px-3 py-2 text-[12px] text-coral-strong">
          {multiDay ? t.albums.periodTaken : t.albums.dayTaken}
          <Link
            to={`/albums/${dayAlbum.id}`}
            // Photos picked first go into that album instead of being dropped with the form.
            onClick={() => {
              if (draft?.files?.length) stashUploads(dayAlbum.id, draft.files)
            }}
            className="self-start font-semibold text-brand-text"
          >
            {t.albums.openDayAlbum(dayAlbum.title)}
          </Link>
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] leading-normal font-semibold text-muted">
          {monthly ? t.albums.monthRecords : multiDay ? t.albums.periodRecords : t.albums.dayRecords}
        </span>
        {dayRecords.length === 0 && addedPlaces.length === 0 && (
          <p className="text-[12px] text-muted">{monthly ? t.albums.noMonthRecords : multiDay ? t.albums.noPeriodRecords : t.albums.noDayRecords}</p>
        )}
        {dayRecords.map((r) => (
          <label key={r.id} className="flex items-center gap-2 rounded-xl border border-field-border bg-field px-3 py-2.5 text-[14px]">
            <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)} className="accent-brand" />
            <span className="text-muted">
              {spansDays && `${formatSlashDay(new Date(r.scheduledAt))} `}
              {toTimeInput(new Date(r.scheduledAt))}
            </span>
            <CategoryIcon category={r.category} />
            {r.place?.name ?? r.title}
          </label>
        ))}
        {addedPlaces.map((p) => (
          <div key={p.id} className="flex items-center gap-2 rounded-xl border border-brand bg-brand-soft px-3 py-2.5 text-[14px]">
            <CategoryIcon category={p.category} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[11px] font-semibold text-brand-text">
                {p.captured ? `${t.albums.photoSpot} · ${formatSlashDay(p.captured)} ${toTimeInput(p.captured)}` : t.albums.newVisit}
              </span>
              <span className="truncate">{p.name}</span>
            </span>
            <button type="button" onClick={() => togglePlace(p.id)} className="ui-hit min-w-11 text-[12px] font-semibold text-muted">
              {t.albums.removePlace}
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={() => setChoosingPlaces((on) => !on)}
          className="ui-hit-y h-9 self-start rounded-full bg-sand-soft px-3 text-[12px] font-semibold text-brand-text"
        >
          {choosingPlaces ? t.albums.closePlaces : t.albums.addPlaces}
        </button>
        {choosingPlaces && (
          <SavedPlacePicker places={pickable} selectedIds={addedPlaces.map((p) => p.id)} onSelect={(place) => togglePlace(place.id)} />
        )}
        {photoPlaceCount > 0 && <p className="text-[11px] text-brand-text">{t.albums.photoVisitHint}</p>}
        {hasManualPlaces && monthly && (
          <Field label={t.albums.newVisitDay}>
            <input
              type="date"
              value={newVisitDay}
              min={from}
              max={to}
              onChange={(e) => setVisitDay(e.target.value)}
              className={inputClass}
            />
          </Field>
        )}
        {hasManualPlaces && (
          <p className="text-[11px] text-brand-text">
            {monthly ? t.albums.newVisitHintMonth : multiDay ? t.albums.newVisitHintPeriod : t.albums.newVisitHint}
          </p>
        )}
      </div>

      <Field label={t.common.mustSee}>
        <input maxLength={300} value={highlight} onChange={(e) => setHighlight(e.target.value)} placeholder={t.albums.highlightPlaceholder} className={inputClass} />
      </Field>

      {footer}

      {error && <p className="text-[12px] text-coral-strong">{t.common.saveFailed}: {errorMessage(error, t)}</p>}

      <button
        type="submit"
        disabled={!canSave}
        className="ui-btn h-12 w-full rounded-2xl bg-brand-strong text-[16px] font-semibold text-white shadow-cta disabled:opacity-50 disabled:shadow-none retro:mb-1.5 retro:text-[14px]"
      >
        {isPending ? t.common.saving : submitLabel}
      </button>
    </form>
  )
}

function CategoryIcon({ category }: { category: PlaceCategory }) {
  const { Icon } = categoryOf(category)
  return <Icon size={14} strokeWidth={1.75} className="shrink-0 text-brand-text" />
}
