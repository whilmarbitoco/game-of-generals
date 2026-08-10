import { Flag } from 'lucide-react'
import { RANK_SHORT_LABEL } from '@/game/constants'
import type { PlayerColor, VisiblePiece } from '@/game/types'
import { cn } from '@/utils/cn'

export type PieceTokenSize = 'sm' | 'md'

export interface PieceTokenProps {
  readonly piece: VisiblePiece
  /** The colour the local player is playing. Decides "mine" vs "theirs". */
  readonly viewer: PlayerColor
  readonly isSelected: boolean
  readonly size?: PieceTokenSize
  readonly className?: string
}

/**
 * A single army token.
 *
 * PRIVACY: the enemy branch never reads `piece.rank`. `VisibleGameState`
 * already nulls it out, but the point of writing it this way is that a future
 * regression in the projection layer still cannot leak a rank through the UI —
 * there is no code path here that could render one.
 *
 * COLOUR IS NEVER THE ONLY CHANNEL: RED tokens are angular (`rounded-md`),
 * BLUE tokens are circular, and both carry a literal "R"/"B" letter. The board
 * stays readable in greyscale and for dichromatic players.
 */
export function PieceToken({
  piece,
  viewer,
  isSelected,
  size = 'md',
  className,
}: PieceTokenProps) {
  const isOwn = piece.owner === viewer
  const isRed = piece.owner === 'RED'
  // Only ever true for a flag that has publicly declared a home run.
  const isRevealedEnemy = !isOwn && piece.isRevealed

  return (
    <span
      data-testid="piece-token"
      data-owner={piece.owner}
      data-own={isOwn ? 'true' : 'false'}
      data-revealed={piece.isRevealed ? 'true' : 'false'}
      className={cn(
        'relative flex select-none items-center justify-center',
        'font-mono font-bold leading-none tracking-tight',
        'border-2 transition-[transform,box-shadow,background-color] duration-150',
        size === 'md'
          ? 'size-[86%] text-[clamp(0.5rem,2.1cqw,0.95rem)]'
          : 'size-[80%] text-[clamp(0.4375rem,1.7cqw,0.75rem)]',
        // Shape is the primary non-colour signal for which army a token belongs to.
        isRed ? 'rounded-md' : 'rounded-full',
        isOwn
          ? isRed
            ? 'border-army-red-ink/35 bg-army-red text-army-red-ink shadow-token'
            : 'border-army-blue-ink/35 bg-army-blue text-army-blue-ink shadow-token'
          : isRed
            ? 'border-army-red bg-army-red-soft text-army-red-ink/90'
            : 'border-army-blue bg-army-blue-soft text-army-blue',
        isRevealedEnemy &&
          'animate-pulse border-select-strong bg-select text-select-ink shadow-token',
        isSelected && 'scale-[1.06] ring-2 ring-select ring-offset-1 ring-offset-ground-900',
        className,
      )}
    >
      {isOwn ? (
        <span data-testid="piece-rank">{piece.rank === null ? '--' : RANK_SHORT_LABEL[piece.rank]}</span>
      ) : isRevealedEnemy ? (
        <span className="flex items-center justify-center gap-px">
          <Flag aria-hidden="true" className="size-[1.1em]" />
          <span className="text-[0.72em]">RUN</span>
        </span>
      ) : (
        <span data-testid="piece-hidden" aria-hidden="true">
          ?
        </span>
      )}

      {/* The literal army letter: the third, text-only channel. */}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute -bottom-px right-0.5 text-[0.5em] font-black opacity-70',
          isRevealedEnemy && 'opacity-90',
        )}
      >
        {isRed ? 'R' : 'B'}
      </span>
    </span>
  )
}
