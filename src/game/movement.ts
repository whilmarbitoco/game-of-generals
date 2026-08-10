import { areAdjacent, buildOccupancy, getAdjacentPositions, isValidPosition, positionKey, positionsEqual } from './board'
import { getPieceById } from './pieces'
import type {
  GameState,
  Move,
  MoveValidation,
  PieceId,
  PlayerColor,
  Position,
  VisibleGameState,
  VisiblePiece,
} from './types'

/**
 * Movement rules. Every piece — including the flag and the spy — moves exactly
 * one square orthogonally per turn onto an empty cell or an enemy-occupied cell.
 * There are no immobile pieces in Game of the Generals.
 */

export function getLegalMoves(state: GameState, pieceId: PieceId): readonly Position[] {
  const piece = getPieceById(state.pieces, pieceId)
  if (!piece) return []
  if (state.status !== 'PLAYING') return []

  const occupancy = buildOccupancy(state.pieces)
  return getAdjacentPositions(piece.position).filter((target) => {
    const occupant = occupancy.get(positionKey(target))
    // Empty cell, or an enemy to challenge. Never onto your own piece.
    return occupant === undefined || occupant.owner !== piece.owner
  })
}

/**
 * Legal moves computed from what a player is actually allowed to see.
 *
 * Where a piece may go depends only on occupancy and ownership — both public —
 * never on rank. So a client holding `VisibleGameState`, with every enemy rank
 * nulled out, can still highlight destinations exactly. That is why this can be
 * a projection of `getLegalMoves` rather than a second set of rules.
 *
 * This is a PREVIEW. The server recomputes legality from full state inside the
 * move transaction; nothing here is trusted.
 */
export function getVisibleLegalMoves(
  state: VisibleGameState,
  pieceId: PieceId,
): readonly Position[] {
  if (state.status !== 'PLAYING') return []

  const piece = state.pieces.find((candidate) => candidate.id === pieceId)
  if (!piece) return []

  const occupancy = new Map<string, VisiblePiece>()
  for (const candidate of state.pieces) {
    occupancy.set(positionKey(candidate.position), candidate)
  }

  return getAdjacentPositions(piece.position).filter((target) => {
    const occupant = occupancy.get(positionKey(target))
    return occupant === undefined || occupant.owner !== piece.owner
  })
}

/** Legal moves for every piece a player owns, keyed by piece id. */
export function getAllLegalMoves(
  state: GameState,
  color: PlayerColor,
): ReadonlyMap<PieceId, readonly Position[]> {
  const moves = new Map<PieceId, readonly Position[]>()
  for (const piece of state.pieces) {
    if (piece.owner !== color) continue
    const legal = getLegalMoves(state, piece.id)
    if (legal.length > 0) moves.set(piece.id, legal)
  }
  return moves
}

export function hasAnyLegalMove(state: GameState, color: PlayerColor): boolean {
  const occupancy = buildOccupancy(state.pieces)
  for (const piece of state.pieces) {
    if (piece.owner !== color) continue
    for (const target of getAdjacentPositions(piece.position)) {
      const occupant = occupancy.get(positionKey(target))
      if (occupant === undefined || occupant.owner !== piece.owner) return true
    }
  }
  return false
}

/**
 * The authoritative move check. The server runs this before applying anything;
 * the client runs the same function to disable illegal interactions early.
 *
 * `actor` is the colour of the player who requested the move — always taken
 * from the verified session on the server, never from the request body.
 */
export function validateMove(state: GameState, move: Move, actor: PlayerColor): MoveValidation {
  if (state.status !== 'PLAYING') return { valid: false, code: 'GAME_NOT_ACTIVE' }
  if (state.turn !== actor) return { valid: false, code: 'NOT_YOUR_TURN' }

  const piece = getPieceById(state.pieces, move.pieceId)
  if (!piece) return { valid: false, code: 'PIECE_NOT_FOUND' }
  if (piece.owner !== actor) return { valid: false, code: 'NOT_YOUR_PIECE' }
  if (!positionsEqual(piece.position, move.from)) {
    return { valid: false, code: 'FROM_DOES_NOT_MATCH_PIECE' }
  }
  if (!isValidPosition(move.to)) return { valid: false, code: 'DESTINATION_OFF_BOARD' }
  if (!areAdjacent(move.from, move.to)) return { valid: false, code: 'NOT_ADJACENT' }

  const occupant = buildOccupancy(state.pieces).get(positionKey(move.to))
  if (occupant && occupant.owner === actor) {
    return { valid: false, code: 'DESTINATION_OCCUPIED_BY_ALLY' }
  }

  return { valid: true }
}

export function isLegalDestination(
  state: GameState,
  pieceId: PieceId,
  target: Position,
): boolean {
  return getLegalMoves(state, pieceId).some((position) => positionsEqual(position, target))
}
