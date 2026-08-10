/**
 * The setup grid: all 72 squares, oriented for the viewer like the play board,
 * with only the viewer's own setup zone interactive.
 *
 * Reuses `BoardCell` (which already speaks setup: `isOwnZone`, `isDimmed`,
 * `isDropTarget`) and `PieceToken` so the setup screen and the play screen
 * share one visual language and one a11y surface.
 */
import { useMemo } from 'react'
import { BOARD_COLS, BOARD_ROWS, RANK_LABEL } from '@/game/constants'
import { isInSetupZone, positionKey } from '@/game/board'
import type { PieceRank, PlayerColor, Position } from '@/game/types'
import { cn } from '@/utils/cn'
import { BoardCell } from '../BoardCell'
import { PieceToken } from '../PieceToken'

const ROWS = Array.from({ length: BOARD_ROWS }, (_, index) => index)
const COLS = Array.from({ length: BOARD_COLS }, (_, index) => index)

export interface SetupBoardProps {
  readonly viewer: PlayerColor
  /** position-key -> rank for the pieces currently on the board. */
  readonly placed: Readonly<Record<string, PieceRank>>
  /** False once the player has locked in, or while a submission is pending. */
  readonly interactive: boolean
  /** The tray rank currently in hand; highlights valid landing cells. */
  readonly brush: PieceRank | null
  readonly onPlace: (position: Position) => void
}

export function SetupBoard({ viewer, placed, interactive, brush, onPlace }: SetupBoardProps) {
  const isFlipped = viewer === 'BLUE'
  const rowOrder = useMemo(() => (isFlipped ? [...ROWS].reverse() : ROWS), [isFlipped])
  const colOrder = useMemo(() => (isFlipped ? [...COLS].reverse() : COLS), [isFlipped])

  return (
    <div className="mx-auto w-full max-w-[min(100%,44rem)]">
      <div
        role="grid"
        aria-label={`Setup board, ${BOARD_ROWS} rows by ${BOARD_COLS} columns, oriented for ${viewer === 'RED' ? 'red' : 'blue'}`}
        aria-rowcount={BOARD_ROWS}
        aria-colcount={BOARD_COLS}
        className={cn(
          '@container/board grid w-full overflow-hidden rounded-lg',
          'border-2 border-board-line bg-ground-950 shadow-panel',
        )}
        style={{ gridTemplateColumns: `repeat(${BOARD_COLS}, minmax(0, 1fr))` }}
      >
        {rowOrder.map((row, displayRow) => (
          <div key={row} role="row" aria-rowindex={displayRow + 1} className="contents">
            {colOrder.map((col, displayCol) => {
              const position: Position = { row, col }
              const key = positionKey(position)
              const rank = placed[key] ?? null
              const ownZone = isInSetupZone(position, viewer)
              const canAct = interactive && ownZone

              const parts = [
                `Row ${row + 1} column ${col + 1}`,
                rank !== null ? `your ${RANK_LABEL[rank]}` : ownZone ? 'your setup zone, empty' : 'outside your setup zone',
              ]
              if (brush !== null && rank === null && ownZone) parts.push('drop target')

              return (
                <BoardCell
                  key={key}
                  position={position}
                  label={parts.join(', ')}
                  isDark={(row + col) % 2 === 0}
                  isOwnZone={ownZone}
                  isDimmed={!ownZone}
                  isDropTarget={canAct && brush !== null && rank === null}
                  interactive={canAct}
                  onActivate={onPlace}
                  data-display={`${displayRow},${displayCol}`}
                  aria-colindex={displayCol + 1}
                >
                  {rank !== null ? (
                    <PieceToken
                      piece={{
                        id: `setup-${key}-${rank}`,
                        owner: viewer,
                        position,
                        rank,
                        isRevealed: true,
                      }}
                      viewer={viewer}
                      isSelected={false}
                      size="md"
                    />
                  ) : null}
                </BoardCell>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
