import { Check, Heart, Map, MapPin } from 'lucide-react'
import { AnimatePresence } from 'motion/react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CategoryIcon } from '../../components/CategoryIcon'
import { QueryState } from '../../components/Field'
import { PhotoTile } from '../../components/PhotoTile'
import { HeaderAction, SubHeader } from '../../components/SubHeader'
import { categoryOf } from '../../lib/categories'
import { albumHeading } from '../../lib/dates'
import { usePlace } from '../../lib/queries'
import type { DateRecord, Place } from '../../lib/types'
import { useT } from '../../lib/i18n'
import { webLink } from '../../lib/links'
import { PlaceHero } from './PlaceHero'
import { PlaceVisits } from './PlaceVisits'
import { PlaceNotes } from './PlaceNotes'
import { VisitedSheet } from './VisitedSheet'
import { AlbumPrompt } from '../albums/AlbumPrompt'

export function PlaceDetailPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const t = useT()
  const { data: place, isLoading, error } = usePlace(id)
  const edit = () => navigate(`/places/${id}/edit`)
  const [logging, setLogging] = useState(false)
  // The visit just logged, to offer an album for its day.
  const [logged, setLogged] = useState<DateRecord | null>(null)

  if (!place) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <SubHeader eyebrow={t.place.eyebrow} title={t.place.title} fallback="/" />
        <QueryState isLoading={isLoading} error={error} />
      </div>
    )
  }

  const visited = place.status === 'VISITED'
  const category = categoryOf(place.category)
  const album = place.albums[0]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubHeader
        eyebrow={`${t.place.eyebrow} · ${t.status[place.status]}`}
        title={t.place.title}
        fallback="/"
        action={<HeaderAction onClick={edit}>{t.common.edit}</HeaderAction>}
      />

      {/* The pixel outlines sit outside the boxes, so the column gets a few px of room in that design. */}
      <div className="scrollbar-none flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 retro:gap-4 retro:pt-1">
        <div className="ui-box relative h-48 shrink-0">
          <PlaceHero
            googlePlaceId={place.googlePlaceId}
            fallbackSrc={album?.coverPhoto?.thumbnailUrl}
            category={place.category}
            className="size-full rounded-xl"
          />
          <span className={`absolute top-3 left-3 flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[11px] font-semibold ${visited ? 'text-brand-text' : 'text-coral-strong'}`}>
            {visited ? <Check size={12} strokeWidth={1.75} /> : <Heart size={12} strokeWidth={1.75} />} {t.place.badge[place.status]}
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <h2 className="font-display text-[26px] leading-[1.25] retro:font-pixel retro:text-[24px] retro:pixel-crisp">{place.name}</h2>
          <div className="flex items-center gap-2 text-[12px]">
            <span className="flex shrink-0 items-center gap-1 rounded-md bg-brand-soft px-2 py-[3px] font-semibold text-brand-text">
              <CategoryIcon category={category.value} size={12} /> {t.categories[category.value]}
            </span>
            {place.address && (
              <span className="flex min-w-0 items-center gap-1 text-muted">
                <MapPin size={12} strokeWidth={1.75} className="shrink-0" /> {place.address}
              </span>
            )}
          </div>
        </div>

        <PlaceVisits place={place} />

        <PlaceNotes placeId={place.id} notes={place.notes} />

        {album && (
          <section className="ui-box-thin flex flex-col gap-2 rounded-2xl bg-surface p-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[18px]">{t.place.photos}</h3>
              <Link to={`/albums/${album.id}`} className="text-[11px] font-semibold text-brand-text">
                {t.place.viewAlbum}
              </Link>
            </div>
            <div className="flex gap-1.5">
              {[0, 1, 2].map((i) => (
                <PhotoTile
                  key={i}
                  src={album.photos[i]?.thumbnailUrl}
                  category={place.category}
                  className="h-[66px] min-w-0 flex-1 rounded-xl"
                  iconSize={22}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">
                {albumHeading(album, t.dates.yearMonth)}
              </span>
              <span className="text-[11px] text-muted">{t.common.photoCount(album.photoCount)}</span>
            </div>
          </section>
        )}

        <div className="mt-auto pt-4">
          <a
            href={googleMapsLink(place)}
            target="_blank"
            rel="noreferrer"
            className="ui-btn flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-brand bg-surface text-[16px] font-semibold text-brand-text retro:mb-1.5 retro:text-[14px] retro:text-brand-text"
          >
            <Map size={18} strokeWidth={1.75} />
            {t.place.openGoogleMaps}
          </a>
        </div>
        {/* Pinned to the bottom so a visit can be logged without scrolling past the memos. */}
        <div className="sticky bottom-0 z-10 -mx-5 bg-linear-to-t from-cream from-75% to-transparent px-5 pt-5 pb-5">


          <button
            type="button"
            onClick={() => setLogging(true)}
            className="ui-btn flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-strong text-[16px] font-semibold text-white shadow-cta retro:mb-1.5 retro:text-[14px]"
          >
            <Check size={18} strokeWidth={2} />
            {visited ? t.visited.again : t.visited.button}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {logging && (
          <VisitedSheet
            place={place}
            onClose={() => setLogging(false)}
            onSaved={(record) => {
              setLogging(false)
              setLogged(record)
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>{logged && <AlbumPrompt record={logged} onClose={() => setLogged(null)} />}</AnimatePresence>
    </div>
  )
}

/** The place's own Google Maps page when we have it, otherwise a Maps search that lands on it. */
function googleMapsLink(place: Place) {
  const saved = webLink(place.googleMapsUrl)
  if (saved) return saved
  const params = new URLSearchParams({ api: '1' })
  if (place.googlePlaceId) {
    params.set('query', place.name)
    params.set('query_place_id', place.googlePlaceId)
  } else if (place.latitude !== null && place.longitude !== null) {
    params.set('query', `${place.latitude},${place.longitude}`)
  } else {
    params.set('query', [place.name, place.address].filter(Boolean).join(' '))
  }
  return `https://www.google.com/maps/search/?${params}`
}
