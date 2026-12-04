import { useNavigate } from 'react-router'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { errorMessage } from '../../lib/api'
import { toDateInput } from '../../lib/dates'
import { useT } from '../../lib/i18n'
import { useAddRecordToAlbum, useAlbums } from '../../lib/queries'
import type { DateRecord } from '../../lib/types'
import type { NewAlbumDraft } from './CreateAlbumSheet'

/**
 * After a date is done: offer to add it to the album its day already has, or to start one named after its place.
 * Render it inside `AnimatePresence`.
 */
export function AlbumPrompt({ record, onClose }: { record: DateRecord; onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const { data: albums = [] } = useAlbums()
  const addToAlbum = useAddRecordToAlbum()
  const day = toDateInput(new Date(record.scheduledAt))
  // A day keeps one album: a finished date joins the album its day already has.
  const dayAlbum = albums.find((a) => !a.monthly && a.albumDate <= day && day <= a.albumEndDate)
  const placeName = record.place?.name ?? record.title

  function confirm() {
    if (dayAlbum) {
      addToAlbum.mutate({ album: dayAlbum, recordId: record.id }, { onSuccess: () => navigate(`/albums/${dayAlbum.id}`) })
      return
    }
    const draft: NewAlbumDraft = { title: placeName, albumDate: day, recordIds: [record.id] }
    navigate('/albums', { state: { newAlbum: draft } })
  }

  return (
    <ConfirmDialog
      title={t.calendar.askAlbumTitle}
      message={dayAlbum ? t.calendar.askAlbumAddBody(placeName, dayAlbum.title) : t.calendar.askAlbumBody(placeName)}
      confirmLabel={addToAlbum.isPending ? t.common.saving : dayAlbum ? t.calendar.askAlbumAddConfirm : t.calendar.askAlbumConfirm}
      error={addToAlbum.error && `${t.common.saveFailed}: ${errorMessage(addToAlbum.error, t)}`}
      busy={addToAlbum.isPending}
      cancelLabel={t.calendar.askAlbumLater}
      onConfirm={confirm}
      onCancel={onClose}
    />
  )
}
