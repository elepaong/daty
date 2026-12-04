import { Star } from 'lucide-react'
import { useT } from '../lib/i18n'
import { useIsRetro } from '../lib/theme'
import { PixelSprite } from './PixelSprite'

/** Row of five tappable stars for a 1–5 rating; `null` shows none lit. */
export function StarPicker({ value, onChange }: { value: number | null; onChange: (value: number) => void }) {
  const t = useT()
  const retro = useIsRetro()
  const lit = (n: number) => value !== null && n <= value

  return (
    <div className="flex gap-1" role="radiogroup" aria-label={t.common.rating}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={t.common.points(n)}
          onClick={() => onChange(n)}
          className={`ui-pop ${lit(n) ? 'text-amber' : 'text-chip-border'}`}
        >
          {retro ? (
            <PixelSprite name={lit(n) ? 'star' : 'starOff'} scale={3} />
          ) : (
            <Star size={26} strokeWidth={1.5} fill={lit(n) ? 'currentColor' : 'none'} />
          )}
        </button>
      ))}
    </div>
  )
}
