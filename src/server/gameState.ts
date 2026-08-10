/**
 * The bridge between Firestore documents and the pure engine.
 *
 * Firestore stores the game split in two: the public `games/{id}` document
 * holds geometry (who is where) and the private `games/{id}/players/{uid}`
 * documents hold ranks. That split is the anti-cheat design — a client that
 * subscribes to everything it is allowed to read still cannot see an enemy
 * rank. Only this module joins the halves back together, and only in server
 * memory, to produce the full-information `GameState` the engine needs.
 *
 * Nothing here writes a rank back into a shared document. `toPublicPieces` and
 * `toEventDocs` are the two functions that cross from full information to
 * public information, and both drop `rank` on the floor.
 */
import { AppError } from './errors'
import type {
  GameEvent,
  GameState,
  Piece,
  PieceId,
  PieceRank,
  PlayerColor,
  VictoryResult,
  WinReason,
  DrawReason,
} from '@/game/types'
import type { GameDoc, GameEventDoc, PublicPiece } from '@/lib/contracts'

export type RankMap = Readonly<Record<PieceId, PieceRank>>

/** Which side a uid is playing. Never taken from the request body. */
export function colorOf(game: GameDoc, uid: string): PlayerColor {
  if (game.redPlayerId === uid) return 'RED'
  if (game.bluePlayerId === uid) return 'BLUE'
  throw new AppError('NOT_A_PARTICIPANT')
}

/** The uid seated on a colour, or null while the seat is empty. */
export function uidOfColor(game: GameDoc, color: PlayerColor): string | null {
  return color === 'RED' ? game.redPlayerId : game.bluePlayerId
}

export function opponentUid(game: GameDoc, uid: string): string | null {
  return game.redPlayerId === uid ? game.bluePlayerId : game.redPlayerId
}

/**
 * Join public positions with private ranks.
 *
 * A position without a matching rank means the two halves have drifted, which
 * is a server bug rather than anything the caller did — hence `INTERNAL`. It is
 * fatal on purpose: guessing a rank would silently corrupt the match.
 */
export function toGameState(game: GameDoc, redRanks: RankMap, blueRanks: RankMap): GameState {
  const pieces: Piece[] = game.pieces.map((piece) => {
    const ranks = piece.owner === 'RED' ? redRanks : blueRanks
    const rank = ranks[piece.id]
    if (!rank) throw new AppError('INTERNAL')
    return {
      id: piece.id,
      owner: piece.owner,
      rank,
      position: { row: piece.row, col: piece.col },
    }
  })

  return {
    status: game.status,
    // `turn` is null before play begins; the engine's type is total, and no
    // caller reads it outside PLAYING.
    turn: game.turn ?? 'RED',
    turnNumber: game.turnNumber,
    pieces,
    pendingFlagRun: game.pendingFlagRun,
    result: toVictoryResult(game),
  }
}

/** Rebuild the engine's result from the flattened fields on the game document. */
export function toVictoryResult(game: GameDoc): VictoryResult | null {
  if (game.status !== 'FINISHED' || game.winReason === null) return null
  if (game.isDraw) return { outcome: 'DRAW', reason: game.winReason as DrawReason }
  if (game.winnerId === null || game.loserId === null) return null
  return {
    outcome: 'WIN',
    winner: colorOf(game, game.winnerId),
    loser: colorOf(game, game.loserId),
    reason: game.winReason as WinReason,
  }
}

/** Strip ranks. This is the only shape allowed into the shared game document. */
export function toPublicPieces(state: GameState): PublicPiece[] {
  return state.pieces.map((piece) => ({
    id: piece.id,
    owner: piece.owner,
    row: piece.position.row,
    col: piece.position.col,
  }))
}

/**
 * Project an engine state onto the fields of the public document it owns.
 *
 * Returns a patch rather than a whole document so identity fields (players,
 * invite code, rematch links) can never be clobbered by a move.
 */
export function applyStateToGameDoc(
  state: GameState,
  game: GameDoc,
  now: number,
): Partial<GameDoc> {
  const patch: Partial<GameDoc> = {
    status: state.status,
    turn: state.turn,
    turnNumber: state.turnNumber,
    pieces: toPublicPieces(state),
    pendingFlagRun: state.pendingFlagRun,
    updatedAt: now,
  }

  if (state.status !== 'FINISHED' || state.result === null) return patch

  const result = state.result
  patch.finishedAt = now
  patch.winReason = result.reason
  if (result.outcome === 'DRAW') {
    patch.isDraw = true
    patch.winnerId = null
    patch.loserId = null
  } else {
    patch.isDraw = false
    patch.winnerId = uidOfColor(game, result.winner)
    patch.loserId = uidOfColor(game, result.loser)
  }

  return patch
}

/**
 * Turn engine events into public log documents.
 *
 * `GameEvent` carries no rank by construction, and this mapping adds none.
 * Combat results and victory results reference piece ids only, which both
 * players can already see appear and vanish on the board.
 *
 * Ids are derived from the turn number and the event's index within its batch.
 * A turn only ever advances once, so re-running a transaction attempt writes
 * the same document ids instead of duplicating the log.
 */
export function toEventDocs(
  events: readonly GameEvent[],
  game: GameDoc,
  uid: string,
  now: number,
): GameEventDoc[] {
  return events.map((event, index) => {
    const base: GameEventDoc = {
      id: eventId(event.turnNumber, index, event.type),
      type: event.type,
      turnNumber: event.turnNumber,
      player: null,
      playerId: null,
      from: null,
      to: null,
      pieceId: null,
      combat: null,
      result: null,
      createdAt: now,
    }

    switch (event.type) {
      case 'GAME_STARTED':
        return base
      case 'MOVE':
        return {
          ...base,
          player: event.player,
          playerId: uidOfColor(game, event.player) ?? uid,
          from: event.from,
          to: event.to,
          pieceId: event.pieceId,
        }
      case 'CHALLENGE':
        return {
          ...base,
          player: event.player,
          playerId: uidOfColor(game, event.player) ?? uid,
          from: event.from,
          to: event.to,
          // The attacker's id is already implied by `from`; the outcome names
          // winner and loser ids. No rank is derivable from either.
          combat: event.result,
        }
      case 'FLAG_RUN_DECLARED':
        return {
          ...base,
          player: event.player,
          playerId: uidOfColor(game, event.player) ?? uid,
          pieceId: event.pieceId,
        }
      case 'SURRENDER':
        return {
          ...base,
          player: event.player,
          playerId: uidOfColor(game, event.player) ?? uid,
        }
      case 'GAME_FINISHED':
        return { ...base, result: event.result }
    }
  })
}

function eventId(turnNumber: number, index: number, type: string): string {
  return `${String(turnNumber).padStart(5, '0')}-${String(index).padStart(2, '0')}-${type}`
}
