import { BOARD_COLS, BOARD_ROWS, SETUP_ZONE_DEPTH } from './constants'
import type { Piece, PlayerColor, Position } from './types'

/**
 * The board model. Game of the Generals has no blocked or restricted cells —
 * every one of the 72 squares is playable — so "valid" here means simply
 * "on the board".
 */

export function isValidPosition(position: Position): boolean {
  return (
    Number.isInteger(position.row) &&
    Number.isInteger(position.col) &&
    position.row >= 0 &&
    position.row < BOARD_ROWS &&
    position.col >= 0 &&
    position.col < BOARD_COLS
  )
}

/**
 * Kept distinct from `isValidPosition` so a future variant can introduce
 * impassable terrain without every caller having to learn about it.
 */
export function isPlayableCell(position: Position): boolean {
  return isValidPosition(position)
}

export function positionsEqual(a: Position, b: Position): boolean {
  return a.row === b.row && a.col === b.col
}

/** A stable string key, for Maps and React keys. */
export function positionKey(position: Position): string {
  return `${position.row},${position.col}`
}

/**
 * BLUE sets up in rows 0-2, RED in rows 5-7.
 */
export function getSetupZoneRows(color: PlayerColor): readonly number[] {
  const rows: number[] = []
  if (color === 'BLUE') {
    for (let row = 0; row < SETUP_ZONE_DEPTH; row += 1) rows.push(row)
  } else {
    for (let row = BOARD_ROWS - SETUP_ZONE_DEPTH; row < BOARD_ROWS; row += 1) rows.push(row)
  }
  return rows
}

export function isInSetupZone(position: Position, color: PlayerColor): boolean {
  if (!isValidPosition(position)) return false
  return getSetupZoneRows(color).includes(position.row)
}

export function getSetupZoneCells(color: PlayerColor): readonly Position[] {
  const cells: Position[] = []
  for (const row of getSetupZoneRows(color)) {
    for (let col = 0; col < BOARD_COLS; col += 1) cells.push({ row, col })
  }
  return cells
}

export function getAllCells(): readonly Position[] {
  const cells: Position[] = []
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    for (let col = 0; col < BOARD_COLS; col += 1) cells.push({ row, col })
  }
  return cells
}

/** Pieces move one step orthogonally. No diagonals, no jumps, no multi-step. */
export const MOVEMENT_DIRECTIONS: readonly Position[] = [
  { row: -1, col: 0 },
  { row: 1, col: 0 },
  { row: 0, col: -1 },
  { row: 0, col: 1 },
]

export function getAdjacentPositions(position: Position): readonly Position[] {
  return MOVEMENT_DIRECTIONS.map((delta) => ({
    row: position.row + delta.row,
    col: position.col + delta.col,
  })).filter(isValidPosition)
}

export function areAdjacent(a: Position, b: Position): boolean {
  const rowDelta = Math.abs(a.row - b.row)
  const colDelta = Math.abs(a.col - b.col)
  return rowDelta + colDelta === 1
}

/** An index from cell key to piece, so lookups during move generation stay O(1). */
export function buildOccupancy(pieces: readonly Piece[]): ReadonlyMap<string, Piece> {
  const occupancy = new Map<string, Piece>()
  for (const piece of pieces) occupancy.set(positionKey(piece.position), piece)
  return occupancy
}

export function getPieceAt(
  pieces: readonly Piece[],
  position: Position,
): Piece | undefined {
  return pieces.find((piece) => positionsEqual(piece.position, position))
}
