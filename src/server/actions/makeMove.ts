/**
 * The move handler: the only place the board ever changes during play.
 *
 * Everything that decides the outcome is derived server-side. The request body
 * says which piece to move and where; it does not say whose turn it is, who
 * won the challenge, or whether the game is over. Those come from the engine,
 * run against state the client cannot see.
 *
 * Concurrency: the whole read-decide-write cycle runs in one Firestore
 * transaction. If two moves arrive at once, one commits and the other is
 * retried against the new snapshot, where `expectedTurnNumber` no longer
 * matches (STALE_TURN) or the turn now belongs to the opponent (NOT_YOUR_TURN).
 * Exactly one state transition happens either way.
 */
import { createServerFn } from '@tanstack/react-start'
import { applyMove, IllegalMoveError } from '@/game/engine'
import { AppError, handleActionError, logGameEvent } from '../errors'
import { applyStateToGameDoc, colorOf, toEventDocs, toGameState } from '../gameState'
import { adminDb, verifyIdToken } from '@/lib/firebase/admin'
import {
  makeMoveInput,
  paths,
  type GameDoc,
  type PrivatePlayerDoc,
} from '@/lib/contracts'
import type {
  CombatResult,
  GameState,
  Move,
  MoveOutcome,
  PieceId,
  PieceRank,
  PlayerColor,
} from '@/game/types'

export interface MakeMoveResult {
  turnNumber: number
  /** Piece ids only — safe to return, because it names no rank. */
  combat: CombatResult | null
  finished: boolean
}

export const makeMove = createServerFn({ method: 'POST' })
  .validator(makeMoveInput)
  .handler(async ({ data }): Promise<MakeMoveResult> => {
    try {
      const decoded = await verifyIdToken(data.idToken)
      const uid = decoded.uid
      if (!uid) throw new AppError('UNAUTHENTICATED')

      const now = Date.now()

      const result = await adminDb.runTransaction(async (tx): Promise<MakeMoveResult> => {
        const gameRef = adminDb.doc(paths.game(data.gameId))
        const gameSnap = await tx.get(gameRef)
        if (!gameSnap.exists) throw new AppError('GAME_NOT_FOUND')
        const game = gameSnap.data() as GameDoc

        if (game.status === 'FINISHED') throw new AppError('GAME_ALREADY_FINISHED')
        if (game.status !== 'PLAYING') throw new AppError('WRONG_PHASE')

        // Colour comes from the seat, never from the payload.
        const color = colorOf(game, uid)

        /**
         * The turn precondition. Without it a double-submitted move (a
         * double-click, a retried request, a reconnect replay) would apply
         * twice: the second copy would still be legal on the new board and
         * would move the same piece a second time. Comparing against the turn
         * the client believed it was acting on turns that into one clean error.
         */
        if (data.expectedTurnNumber !== game.turnNumber) throw new AppError('STALE_TURN')

        const redUid = game.redPlayerId
        const blueUid = game.bluePlayerId
        if (!redUid || !blueUid) throw new AppError('INTERNAL')

        const redRef = adminDb.doc(paths.player(data.gameId, redUid))
        const blueRef = adminDb.doc(paths.player(data.gameId, blueUid))
        const [redSnap, blueSnap] = await tx.getAll(redRef, blueRef)
        if (!redSnap?.exists || !blueSnap?.exists) throw new AppError('INTERNAL')

        const redDoc = redSnap.data() as PrivatePlayerDoc
        const blueDoc = blueSnap.data() as PrivatePlayerDoc

        // Full information exists only here, in server memory, for the length
        // of this transaction.
        const state = toGameState(game, redDoc.ranks, blueDoc.ranks)

        const move: Move = { pieceId: data.pieceId, from: data.from, to: data.to }
        const outcome = runMove(state, move, color)

        // Any piece that is no longer on the board was eliminated this turn.
        // Its rank must leave the private document too: a rank map that keeps
        // growing is both a slow leak of the army's original composition and a
        // document that only ever gets bigger.
        const survivors = new Set(outcome.state.pieces.map((piece) => piece.id))
        const removedRed = pruneRanks(redDoc.ranks, survivors)
        const removedBlue = pruneRanks(blueDoc.ranks, survivors)
        if (removedRed) tx.update(redRef, { ranks: removedRed })
        if (removedBlue) tx.update(blueRef, { ranks: removedBlue })

        tx.update(gameRef, applyStateToGameDoc(outcome.state, game, now))

        for (const event of toEventDocs(outcome.events, game, uid, now)) {
          tx.set(adminDb.collection(paths.events(data.gameId)).doc(event.id), event)
        }

        return {
          turnNumber: outcome.state.turnNumber,
          combat: outcome.combat,
          finished: outcome.state.status === 'FINISHED',
        }
      })

      logGameEvent('makeMove', {
        gameId: data.gameId,
        uid,
        turnNumber: result.turnNumber,
        challenged: result.combat !== null,
        finished: result.finished,
      })
      return result
    } catch (err) {
      handleActionError(err, 'makeMove')
    }
  })

/** Run the engine and translate its failure vocabulary into app error codes. */
function runMove(state: GameState, move: Move, color: PlayerColor): MoveOutcome {
  try {
    return applyMove(state, move, color)
  } catch (err) {
    if (err instanceof IllegalMoveError) {
      throw new AppError(err.code === 'NOT_YOUR_TURN' ? 'NOT_YOUR_TURN' : 'ILLEGAL_MOVE')
    }
    throw err
  }
}

/**
 * Return a copy of `ranks` without the dead pieces, or null when nothing died.
 *
 * The map is rewritten whole rather than patched with `FieldValue.delete()`
 * because piece ids contain hyphens, which are awkward inside a field path;
 * with at most 21 entries a full rewrite costs nothing.
 */
function pruneRanks(
  ranks: Readonly<Record<PieceId, PieceRank>>,
  survivors: ReadonlySet<PieceId>,
): Record<PieceId, PieceRank> | null {
  const kept: Record<PieceId, PieceRank> = {}
  let removed = false
  for (const [pieceId, rank] of Object.entries(ranks)) {
    if (survivors.has(pieceId)) kept[pieceId] = rank
    else removed = true
  }
  return removed ? kept : null
}
