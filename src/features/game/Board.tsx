import { type KeyboardEvent, useCallback, useMemo, useRef, useState } from 'react'
import { positionKey } from '@/game/board'
import { BOARD_COLS, BOARD_ROWS, RANK_LABEL } from '@/game/constants'
import type { PieceId, PlayerColor, Position, VisibleGameState, VisiblePiece } from '@/game/types'
import { cn } from '@/utils/cn'
import { BoardCell } from './BoardCell'
import { PieceToken } from './PieceToken'

export interface BoardLastMove {
  readonly from: Position
  readonly to: Position
}

export interface BoardProps {
  readonly state: VisibleGameState
  readonly selectedPieceId: PieceId | null
  readonly legalMoves: readonly Position[]
  readonly lastMove: BoardLastMove | null
  /** False while it is the opponent's turn, during reconnects, or spectating. */
  readonly interactive: boolean
  readonly onSelectPiece: (id: PieceId) => void
  readonly onMoveTo: (pos: Position) => void
  /** Fired on Escape. Optional: a board with no selection has nothing to clear. */
  readonly onClearSelection?: () => void
  readonly className?: string
}

const ROWS = Array.from({ length: BOARD_ROWS }, (_, index) => index)
const COLS = Array.from({ length: BOARD_COLS }, (_, index) => index)

function describeOccupant(piece: VisiblePiece | undefined, viewer: PlayerColor): string {
  if (!piece) return 'empty'
  if (piece.owner === viewer) {
    // Only our own ranks are ever knowable.
    return piece.rank === null ? 'your piece' : `your ${RANK_LABEL[piece.rank]}`
  }
  // PRIVACY: never touches `piece.rank`. `isRevealed` is the one public reveal.
  if (piece.isRevealed) return 'enemy flag, revealed'
  return 'enemy piece'
}

function clamp(value: number, max: number): number {
  return Math.min(Math.max(value, 0), max)
}

/**
 * The board.
 *
 * ORIENTATION -- the single most-broken thing in this genre. Board coordinates
 * are absolute and never change: row 0 is BLUE's home row, row 7 is RED's.
 * The *display* order is what flips. RED views the board as stored (row 0 at
 * the top, so RED's own row 7 lands at the bottom of the screen); BLUE views
 * both axes reversed, which puts BLUE's row 0 at the bottom and mirrors the
 * columns, so the board is rotated 180 degrees rather than mirrored. Either
 * way "my army is at the bottom, forward is up" holds for both players.
 *
 * SIZING -- the grid declares nine equal `minmax(0, 1fr)` columns and lets
 * square cells set the height. There is no fixed pixel anywhere, so the board
 * cannot overflow a 360px viewport.
 *
 * KEYBOARD -- a roving-tabindex 2D grid. Exactly one cell holds `tabIndex=0`;
 * arrows move focus in *visual* space (arrow-up always means "towards the
 * enemy"), Enter/Space activate via native button behaviour, Escape clears.
 */
export function Board({
  state,
  selectedPieceId,
  legalMoves,
  lastMove,
  interactive,
  onSelectPiece,
  onMoveTo,
  onClearSelection,
  className,
}: BoardProps) {
  const { viewer, pieces } = state
  const isFlipped = viewer === 'BLUE'

  const rowOrder = useMemo(() => (isFlipped ? [...ROWS].reverse() : ROWS), [isFlipped])
  const colOrder = useMemo(() => (isFlipped ? [...COLS].reverse() : COLS), [isFlipped])

  const occupancy = useMemo(() => {
    const map = new Map<string, VisiblePiece>()
    for (const piece of pieces) map.set(positionKey(piece.position), piece)
    return map
  }, [pieces])

  const legalKeys = useMemo(
    () => new Set(legalMoves.map((position) => positionKey(position))),
    [legalMoves],
  )

  const selectedPiece = useMemo(
    () =>
      selectedPieceId === null
        ? null
        : (pieces.find((piece) => piece.id === selectedPieceId) ?? null),
    [pieces, selectedPieceId],
  )
  const selectedKey = selectedPiece ? positionKey(selectedPiece.position) : null

  const gridRef = useRef<HTMLDivElement | null>(null)
  // Focus is tracked in DISPLAY coordinates so arrow keys mean what they look
  // like. Start on the viewer's own back rank, which is always the last row.
  const [focusCell, setFocusCell] = useState({
    r: BOARD_ROWS - 1,
    c: Math.floor(BOARD_COLS / 2),
  })

  const moveFocus = useCallback((r: number, c: number) => {
    const nextR = clamp(r, BOARD_ROWS - 1)
    const nextC = clamp(c, BOARD_COLS - 1)
    setFocusCell({ r: nextR, c: nextC })
    gridRef.current
      ?.querySelector<HTMLButtonElement>(`[data-display="${nextR},${nextC}"]`)
      ?.focus()
  }, [])

  const handleActivate = useCallback(
    (position: Position) => {
      if (!interactive) return
      const key = positionKey(position)
      // A legal destination wins over selection: it may hold an enemy piece
      // (a challenge), but it can never hold one of ours.
      if (legalKeys.has(key)) {
        onMoveTo(position)
        return
      }
      const piece = occupancy.get(key)
      if (piece && piece.owner === viewer) onSelectPiece(piece.id)
    },
    [interactive, legalKeys, occupancy, onMoveTo, onSelectPiece, viewer],
  )

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const { r, c } = focusCell
      switch (event.key) {
        case 'ArrowUp':
          event.preventDefault()
          moveFocus(r - 1, c)
          break
        case 'ArrowDown':
          event.preventDefault()
          moveFocus(r + 1, c)
          break
        case 'ArrowLeft':
          event.preventDefault()
          moveFocus(r, c - 1)
          break
        case 'ArrowRight':
          event.preventDefault()
          moveFocus(r, c + 1)
          break
        case 'Home':
          event.preventDefault()
          moveFocus(event.ctrlKey ? 0 : r, 0)
          break
        case 'End':
          event.preventDefault()
          moveFocus(event.ctrlKey ? BOARD_ROWS - 1 : r, BOARD_COLS - 1)
          break
        case 'PageUp':
          event.preventDefault()
          moveFocus(0, c)
          break
        case 'PageDown':
          event.preventDefault()
          moveFocus(BOARD_ROWS - 1, c)
          break
        case 'Escape':
          if (selectedPieceId !== null) {
            event.preventDefault()
            onClearSelection?.()
          }
          break
        default:
          break
      }
    },
    [focusCell, moveFocus, onClearSelection, selectedPieceId],
  )

  const moveWord = legalMoves.length === 1 ? 'move' : 'moves'
  const selectionAnnouncement = selectedPiece
    ? `Selected ${describeOccupant(selectedPiece, viewer)} on row ${
        selectedPiece.position.row + 1
      }, column ${selectedPiece.position.col + 1}. ${legalMoves.length} legal ${moveWord}.`
    : 'No piece selected.'

  return (
    <div className={cn('mx-auto w-full max-w-[min(100%,52rem)]', className)}>
      <div
        ref={gridRef}
        role="grid"
        aria-label={`Game board, ${BOARD_ROWS} rows by ${BOARD_COLS} columns, oriented for ${
          viewer === 'RED' ? 'red' : 'blue'
        }`}
        aria-rowcount={BOARD_ROWS}
        aria-colcount={BOARD_COLS}
        aria-disabled={interactive ? undefined : true}
        data-viewer={viewer}
        data-flipped={isFlipped ? 'true' : 'false'}
        onKeyDown={handleKeyDown}
        className={cn(
          '@container/board grid w-full overflow-hidden rounded-lg',
          'border-2 border-board-line bg-ground-950 shadow-panel',
          !interactive && 'opacity-90',
        )}
        style={{ gridTemplateColumns: `repeat(${BOARD_COLS}, minmax(0, 1fr))` }}
      >
        {rowOrder.map((row, displayRow) => (
          <div key={row} role="row" aria-rowindex={displayRow + 1} className="contents">
            {colOrder.map((col, displayCol) => {
              const position: Position = { row, col }
              const key = positionKey(position)
              const piece = occupancy.get(key)
              const isLegal = legalKeys.has(key)
              const isSelected = selectedKey === key
              const isFrom = lastMove ? positionKey(lastMove.from) === key : false
              const isTo = lastMove ? positionKey(lastMove.to) === key : false

              const parts = [`Row ${row + 1} column ${col + 1}`, describeOccupant(piece, viewer)]
              if (isLegal) parts.push('legal move')
              if (isSelected) parts.push('selected')
              if (isTo) parts.push('last move destination')
              else if (isFrom) parts.push('last move origin')

              return (
                <BoardCell
                  key={key}
                  position={position}
                  label={parts.join(', ')}
                  isDark={(row + col) % 2 === 0}
                  isSelected={isSelected}
                  isLegalMove={isLegal}
                  isOccupied={piece !== undefined}
                  isLastMoveFrom={isFrom}
                  isLastMoveTo={isTo}
                  interactive={interactive}
                  onActivate={handleActivate}
                  data-display={`${displayRow},${displayCol}`}
                  aria-colindex={displayCol + 1}
                  tabIndex={focusCell.r === displayRow && focusCell.c === displayCol ? 0 : -1}
                  onFocus={() => setFocusCell({ r: displayRow, c: displayCol })}
                >
                  {piece ? (
                    <PieceToken piece={piece} viewer={viewer} isSelected={isSelected} size="md" />
                  ) : null}
                </BoardCell>
              )
            })}
          </div>
        ))}
      </div>

      <p aria-live="polite" className="sr-only">
        {selectionAnnouncement}
      </p>
    </div>
  )
}
