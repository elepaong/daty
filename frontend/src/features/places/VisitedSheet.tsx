import { useState, type FormEvent } from 'react'
import calendarDaysIcon from '../../assets/icons/calendar-days.svg'
import { BottomSheet } from '../../components/BottomSheet'
import { Field, inputClass } from '../../components/Field'
import { MemoInput } from '../../components/Memo'
import { StarPicker } from '../../components/StarPicker'
import { errorMessage } from '../../lib/api'
import { fromInputs, toDateInput, toTimeInput } from '../../lib/dates'
import { useT } from '../../lib/i18n'
import { encodeMemo } from '../../lib/memo'
import { useCreateRecord } from '../../lib/queries'
import type { DateRecord, PlaceDetail } from '../../lib/types'

/** Log a visit to a place in one step: its day, a rating and a memo. The place becomes visited. */
export function VisitedSheet({
  place,
  onClose,
  onSaved,
}: {
  place: PlaceDetail
  onClose: () => void
  onSaved: (record: DateRecord) => void
}) {
  const t = useT()
  const createRecord = useCreateRecord()
  const today = toDateInput(new Date())
  const [date, setDate] = useState(today)
  const [rating, setRating] = useState(5)
  const [memo, setMemo] = useState('')
  const canSave = date !== '' && !createRecord.isPending

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!canSave) return
    // Today's visit keeps the current time; an earlier day sits at noon, like a first visit set on the edit screen.
    const time = date === today ? toTimeInput(new Date()) : '12:00'
    createRecord.mutate(
      {
        type: 'RECORD',
        scheduledAt: fromInputs(date, time).toISOString(),
        category: place.category,
        placeId: place.id,
        rating,
        memo: encodeMemo(memo) || undefined,
      },
      { onSuccess: onSaved },
    )
  }

  return (
    <BottomSheet title={t.visited.title(place.name)} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label={t.visited.date}>
          <div className={`${inputClass} flex items-center gap-2 focus-within:border-brand`}>
            <input
              required
              type="date"
              max={today}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              onClick={(e) => e.currentTarget.showPicker?.()}
              className="min-w-0 flex-1 bg-transparent outline-none [&::-webkit-calendar-picker-indicator]:hidden"
            />
            <img src={calendarDaysIcon} alt="" width={16} height={16} className="pointer-events-none" />
          </div>
        </Field>

        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] leading-normal font-semibold text-muted">{t.common.rating}</span>
          <StarPicker value={rating} onChange={setRating} />
        </div>

        <MemoInput label={t.schedule.memo} value={memo} onChange={setMemo} placeholder={t.visited.memoPlaceholder} maxLength={1000} />

        {createRecord.error && (
          <p className="text-[12px] text-coral-strong">
            {t.common.saveFailed}: {errorMessage(createRecord.error, t)}
          </p>
        )}

        <button
          type="submit"
          disabled={!canSave}
          className="ui-btn mt-1 h-12 w-full rounded-2xl bg-brand-strong text-[16px] font-semibold text-white shadow-cta disabled:opacity-50 disabled:shadow-none retro:mb-1.5 retro:text-[14px]"
        >
          {createRecord.isPending ? t.common.saving : t.visited.save}
        </button>
      </form>
    </BottomSheet>
  )
}
