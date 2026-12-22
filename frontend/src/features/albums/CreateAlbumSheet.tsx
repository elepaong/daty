import { useNavigate } from 'react-router'
import { BottomSheet } from '../../components/BottomSheet'
import { stashUploads } from '../../lib/pendingUploads'
import { useCreateAlbum } from '../../lib/queries'
import { useT } from '../../lib/i18n'
import { AlbumForm } from './AlbumForm'

/**
 * What the form starts from: a finished date fills in its place, day and visit; picked photos fill in the days
 * they were taken, that time's visits and a title, and are uploaded once the album exists.
 */
export interface NewAlbumDraft {
  title: string
  albumDate: string
  albumEndDate?: string
  recordIds: number[]
  /** Saved places the photos were taken at, by their location, to add as visits. */
  visitAtByPlace?: Record<number, string>
  files?: File[]
  /** Picked files taken on days outside the album's; they're uploaded with the rest. */
  otherDays?: number
}

export function CreateAlbumSheet({
  draft,
  onClose,
  onPickPhotos,
}: {
  draft?: NewAlbumDraft
  onClose: () => void
  /** Start over from photos: pick them and fill the form from their dates. */
  onPickPhotos?: () => void
}) {
  const createAlbum = useCreateAlbum()
  const t = useT()
  const navigate = useNavigate()
  const files = draft?.files ?? []

  return (
    <BottomSheet title={t.albums.newAlbum} onClose={onClose}>
      {onPickPhotos && files.length === 0 && (
        <button
          type="button"
          onClick={onPickPhotos}
          className="ui-btn-thin mb-4 flex w-full flex-col items-start gap-0.5 rounded-xl border border-dashed border-brand/50 bg-brand-soft/50 px-3 py-2.5 text-left"
        >
          <span className="text-[13px] font-semibold text-brand-text">{t.albums.fromPhotos}</span>
          <span className="text-[11px] leading-normal text-muted">{t.albums.fromPhotosHint}</span>
        </button>
      )}
      <AlbumForm
        draft={draft}
        submitLabel={t.albums.create}
        isPending={createAlbum.isPending}
        error={createAlbum.error}
        footer={
          <p className="rounded-xl bg-sand-soft px-3 py-2 text-[12px] text-muted">
            {files.length > 0 ? t.albums.pickedPhotos(files.length) : t.albums.uploadHint}
            {draft?.otherDays ? (
              <>
                <br />
                {t.albums.otherDays(draft.otherDays)}
              </>
            ) : null}
          </p>
        }
        onSubmit={({ highlightNote, ...values }) =>
          createAlbum.mutate(
            { ...values, highlightNote: highlightNote || undefined },
            {
              onSuccess: (album) => {
                // Picked photos go up on the album's screen, where the progress shows; otherwise it opens the picker.
                if (files.length > 0) {
                  stashUploads(album.id, files)
                  navigate(`/albums/${album.id}`)
                } else {
                  navigate(`/albums/${album.id}`, { state: { pickPhotos: true } })
                }
              },
            },
          )
        }
      />
    </BottomSheet>
  )
}
