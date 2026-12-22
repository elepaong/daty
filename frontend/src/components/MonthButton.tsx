import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useIsRetro } from '../lib/theme'
import { PixelSprite } from './PixelSprite'

interface Props {
  direction: 'left' | 'right'
  label: string
  onClick: () => void
}

export function MonthButton({ direction, label, onClick }: Props) {
  const retro = useIsRetro()
  const Icon = direction === 'left' ? ChevronLeft : ChevronRight
  return (
    <button type="button" onClick={onClick} className="ui-icon-button min-h-11 min-w-11 bg-surface text-ink" aria-label={label}>
      {retro ? <PixelSprite name={direction} colors={{ k: 'currentColor' }} /> : <Icon size={20} aria-hidden="true" />}
    </button>
  )
}
