import type { ComponentProps, ReactNode } from 'react'
import type { Position } from '@/game/types'
import { cn } from '@/utils/cn'

export interface BoardCellProps
  extends Omit<ComponentProps<'button'>, 'onClick' | 'children' | 'aria-label' | 'type'> {
  readonly position: Position
  /** Full sentence describing the square and its occupant. Never omit it. */
  readonly label: string
  /** Checkerboard tint. Derived by the parent so cells stay dumb. */
  readonly isDark: boolean
  readonly isSelected?: boolean
  readonly isLegalMove?: boolean
  readonly isOccupied?: boolean
  readonly isLastMoveFrom?: boolean
  readonly isLastMoveTo?: boolean
  /** Marks this cell as the viewer's own half / setup zone. */
  readonly isOwnZone?: boolean
  /** Renders the cell inert and greyed: outside the setup zone, spectating, etc. */
  readonly isDimmed?: boolean
  /** A live drag is hovering this cell. */
  readonly isDropTarget?: boolean
  /** When false the cell is still focusable and readable, but never fires. */
  readonly interactive?: boolean
  readonly onActivate?: (position: Position) => void
  readonly children?: ReactNode
}

/**
 * One of the 72 squares.
 *
 * Always a real `<button>` — focusable, Enter/Space for free, announced as
 * actionable. The `role="gridcell"` wrapper uses `display: contents` so the
 * button itself stays the grid item AND keeps its button role; putting
 * `gridcell` on the button would strip that role away.
 *
 * A non-interactive cell is `aria-disabled`, not `disabled`: a disabled button
 * leaves the tab order, which would make a board unreadable by keyboard while
 * it is the opponent's turn.
 */
export function BoardCell({
  position,
  label,
  isDark,
  isSelected = false,
  isLegalMove = false,
  isOccupied = false,
  isLastMoveFrom = false,
  isLastMoveTo = false,
  isOwnZone = false,
  isDimmed = false,
  isDropTarget = false,
  interactive = true,
  onActivate,
  children,
  className,
  ...rest
}: BoardCellProps) {
  const isTrail = isLastMoveFrom || isLastMoveTo

  return (
    <span role="gridcell" aria-selected={isSelected || undefined} className="contents">
      <button
        type="button"
        data-cell={`${position.row},${position.col}`}
        data-row={position.row}
        data-col={position.col}
        data-selected={isSelected ? 'true' : undefined}
        data-legal={isLegalMove ? 'true' : undefined}
        data-last-move={isLastMoveFrom ? 'from' : isLastMoveTo ? 'to' : undefined}
        aria-label={label}
        aria-disabled={interactive ? undefined : true}
        onClick={() => {
          if (!interactive) return
          onActivate?.(position)
        }}
        className={cn(
          'group relative flex aspect-square min-h-0 min-w-0 items-center justify-center',
          'border border-board-line/45 p-0',
          'transition-[background-color,box-shadow] duration-150',
          'focus-visible:z-20 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus',
          isDark ? 'bg-board-dark' : 'bg-board-light',
          isOwnZone && 'bg-board-zone/45',
          isTrail && (isLastMoveTo ? 'bg-trail-soft/70' : 'bg-trail-soft/45'),
          isSelected && 'z-10 ring-2 ring-inset ring-select',
          isLegalMove && isOccupied && 'ring-2 ring-inset ring-legal',
          isDropTarget && 'z-10 bg-select-soft/40 ring-2 ring-inset ring-select',
          interactive && !isDimmed && 'cursor-pointer hover:brightness-125',
          isDimmed && 'cursor-not-allowed opacity-40 saturate-50',
          className,
        )}
        {...rest}
      >
        {/* Last-move trail: a corner tick, so the highlight survives greyscale. */}
        {isTrail ? (
          <span
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute left-0 top-0 size-1.5 border-l-2 border-t-2 border-trail',
              isLastMoveFrom && 'border-dashed opacity-70',
            )}
          />
        ) : null}

        {/* Legal destination on an empty square: the classic centred dot. */}
        {isLegalMove && !isOccupied ? (
          <span
            aria-hidden="true"
            data-testid="legal-dot"
            className="pointer-events-none absolute size-[26%] rounded-full bg-legal shadow-[0_0_0_2px_var(--color-legal-soft)]"
          />
        ) : null}

        {children}
      </button>
    </span>
  )
}
