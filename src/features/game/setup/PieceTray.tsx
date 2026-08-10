/**
 * The setup tray: the supply of pieces still waiting to be placed.
 *
 * The tray is the authority on army composition. Every count comes from
 * `ARMY_COMPOSITION`, so the screen can never offer a piece the ruleset does
 * not include, and a rank that runs dry becomes unpickable rather than
 * silently over-placing. That is what makes the arrangement correct by
 * construction — `validateSetup` is still run before Ready, but it should never
 * have anything to complain about.
 *
 * No rank is special-cased here. The tray renders whatever `ARMY_COMPOSITION`
 * contains, in `TRAY_ORDER`.
 */
import { ARMY_COMPOSITION, RANK_LABEL, RANK_SHORT_LABEL } from '@/game/constants'
import type { PieceRank, PlayerColor } from '@/game/types'
import { cn } from '@/utils/cn'

/**
 * Display order: the flag first (the piece that decides the game), then the
 * officer ladder strongest-first, then the rank and file, then the spies.
 *
 * Exported because `SetupScreen` counts the tray in the same order it is drawn;
 * two lists that must agree should be one list.
 */
export const TRAY_ORDER: readonly PieceRank[] = [
  'FLAG',
  'FIVE_STAR_GENERAL',
  'FOUR_STAR_GENERAL',
  'THREE_STAR_GENERAL',
  'TWO_STAR_GENERAL',
  'ONE_STAR_GENERAL',
  'COLONEL',
  'LIEUTENANT_COLONEL',
  'MAJOR',
  'CAPTAIN',
  'FIRST_LIEUTENANT',
  'SECOND_LIEUTENANT',
  'SERGEANT',
  'PRIVATE',
  'SPY',
]

export interface PieceTrayProps {
  /** The viewer's army colour — the tray is always their own pieces. */
  readonly color: PlayerColor
  /** Rank -> how many are still unplaced. */
  readonly counts: Readonly<Record<PieceRank, number>>
  /** The rank currently in hand, or null. */
  readonly brush: PieceRank | null
  /** False once the player is ready, or while a submission is in flight. */
  readonly interactive: boolean
  readonly onPick: (rank: PieceRank) => void
  readonly className?: string
}

export function PieceTray({
  color,
  counts,
  brush,
  interactive,
  onPick,
  className,
}: PieceTrayProps) {
  const remaining = TRAY_ORDER.reduce((total, rank) => total + counts[rank], 0)
  const isRed = color === 'RED'

  return (
    <section
      aria-label="Piece tray"
      className={cn(
        'w-full rounded-lg border border-ground-800 bg-ground-900 p-3 shadow-panel',
        className,
      )}
    >
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-ground-400">
          Your pieces
        </h2>
        <p className="text-xs text-ground-500" aria-live="polite">
          {remaining === 0 ? 'All placed' : `${remaining} left to place`}
        </p>
      </div>

      <ul className="grid grid-cols-4 gap-1.5 sm:grid-cols-5 md:grid-cols-8">
        {TRAY_ORDER.map((rank) => {
          const left = counts[rank]
          const total = ARMY_COMPOSITION[rank]
          const exhausted = left <= 0
          const selected = brush === rank

          return (
            <li key={rank}>
              <button
                type="button"
                // A rank with none left is a dead affordance, not a hidden one:
                // the player still needs to see it exists and is fully placed.
                disabled={!interactive || exhausted}
                aria-pressed={selected}
                aria-label={`${RANK_LABEL[rank]}, ${left} of ${total} left to place`}
                onClick={() => onPick(rank)}
                className={cn(
                  'flex w-full flex-col items-center gap-0.5 rounded-md border p-1.5',
                  'transition-[background-color,border-color,transform] duration-150',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                  'disabled:cursor-default',
                  selected
                    ? 'border-select-strong bg-select-soft ring-2 ring-select'
                    : 'border-ground-700 bg-ground-850 hover:border-ground-600 hover:bg-ground-800',
                  // Exhausted ranks fade rather than vanish, so the tray never
                  // reflows while the player is placing.
                  exhausted && 'opacity-40',
                  !interactive && 'opacity-60',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-7 items-center justify-center border-2 font-mono text-[0.6rem] font-bold leading-none',
                    // Same non-colour shape language as the board: RED is
                    // angular, BLUE is round.
                    isRed
                      ? 'rounded-md border-army-red-ink/35 bg-army-red text-army-red-ink'
                      : 'rounded-full border-army-blue-ink/35 bg-army-blue text-army-blue-ink',
                  )}
                >
                  {RANK_SHORT_LABEL[rank]}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'font-mono text-[0.625rem] font-bold tabular-nums',
                    exhausted ? 'text-ground-500' : 'text-ground-200',
                  )}
                >
                  {left}
                  <span className="text-ground-500">/{total}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <p className="mt-2 text-center text-[0.6875rem] leading-snug text-ground-500">
        {brush === null
          ? 'Pick a piece, then tap a square in your zone.'
          : `Holding ${RANK_LABEL[brush]} — tap a square to place it, or tap the tray again to put it down.`}
      </p>
    </section>
  )
}
