import type { GameState, PlayerColor, VisibleGameState, VisiblePiece } from './types'

/**
 * The single privacy chokepoint of the entire application.
 *
 * Every path that carries game state toward a browser goes through this
 * function. If an enemy rank is ever visible in a client, the bug is here or in
 * a path that bypassed this function — nowhere else.
 *
 * In the authentic ruleset a challenge is adjudicated privately and no rank is
 * ever announced, so there is exactly one legitimate reveal: a flag that has
 * reached the opponent's back row and declared a home run. Both players must
 * see it to make the "challenge it or lose" decision meaningful.
 */
export function toVisibleState(state: GameState, viewer: PlayerColor): VisibleGameState {
  return {
    status: state.status,
    turn: state.turn,
    turnNumber: state.turnNumber,
    pieces: state.pieces.map((piece) => toVisiblePiece(piece, viewer, state)),
    pendingFlagRun: state.pendingFlagRun,
    result: state.result,
    viewer,
  }
}

function toVisiblePiece(
  piece: GameState['pieces'][number],
  viewer: PlayerColor,
  state: GameState,
): VisiblePiece {
  if (piece.owner === viewer) {
    return {
      id: piece.id,
      owner: piece.owner,
      position: piece.position,
      rank: piece.rank,
      isRevealed: true,
    }
  }

  // A declared flag run is public knowledge by rule.
  const declaredFlag = state.pendingFlagRun?.pieceId === piece.id
  return {
    id: piece.id,
    owner: piece.owner,
    position: piece.position,
    rank: declaredFlag ? 'FLAG' : null,
    isRevealed: declaredFlag,
  }
}

/**
 * Once a game is over, both armies become public — there is nothing left to
 * protect, and players want to see what they were up against.
 */
export function toFinalVisibleState(
  state: GameState,
  viewer: PlayerColor,
): VisibleGameState {
  if (state.status !== 'FINISHED') return toVisibleState(state, viewer)
  return {
    status: state.status,
    turn: state.turn,
    turnNumber: state.turnNumber,
    pieces: state.pieces.map((piece) => ({
      id: piece.id,
      owner: piece.owner,
      position: piece.position,
      rank: piece.rank,
      isRevealed: true,
    })),
    pendingFlagRun: state.pendingFlagRun,
    result: state.result,
    viewer,
  }
}
