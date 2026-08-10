/**
 * Concede the match.
 *
 * The winner is derived from who called, never from the payload — the engine's
 * `applySurrender` takes an actor and computes the rest.
 */
import { createServerFn } from '@tanstack/react-start'
import { applySurrender } from '@/game/engine'
import { AppError, handleActionError, logGameEvent } from '../errors'
import { applyStateToGameDoc, colorOf, toEventDocs, toGameState } from '../gameState'
import { adminDb, verifyIdToken } from '@/lib/firebase/admin'
import { paths, surrenderInput, type GameDoc, type PrivatePlayerDoc } from '@/lib/contracts'

export interface SurrenderResult {
  finished: true
  turnNumber: number
}

export const surrender = createServerFn({ method: 'POST' })
  .validator(surrenderInput)
  .handler(async ({ data }): Promise<SurrenderResult> => {
    try {
      const decoded = await verifyIdToken(data.idToken)
      const uid = decoded.uid
      if (!uid) throw new AppError('UNAUTHENTICATED')

      const now = Date.now()

      const turnNumber = await adminDb.runTransaction(async (tx) => {
        const gameRef = adminDb.doc(paths.game(data.gameId))
        const gameSnap = await tx.get(gameRef)
        if (!gameSnap.exists) throw new AppError('GAME_NOT_FOUND')
        const game = gameSnap.data() as GameDoc

        if (game.status === 'FINISHED') throw new AppError('GAME_ALREADY_FINISHED')
        if (game.status !== 'PLAYING') throw new AppError('WRONG_PHASE')

        const color = colorOf(game, uid)

        const redUid = game.redPlayerId
        const blueUid = game.bluePlayerId
        if (!redUid || !blueUid) throw new AppError('INTERNAL')

        const redRef = adminDb.doc(paths.player(data.gameId, redUid))
        const blueRef = adminDb.doc(paths.player(data.gameId, blueUid))
        const [redSnap, blueSnap] = await tx.getAll(redRef, blueRef)
        if (!redSnap?.exists || !blueSnap?.exists) throw new AppError('INTERNAL')

        const redDoc = redSnap.data() as PrivatePlayerDoc
        const blueDoc = blueSnap.data() as PrivatePlayerDoc

        const state = toGameState(game, redDoc.ranks, blueDoc.ranks)
        const outcome = applySurrender(state, color)

        tx.update(gameRef, applyStateToGameDoc(outcome.state, game, now))
        for (const event of toEventDocs(outcome.events, game, uid, now)) {
          tx.set(adminDb.collection(paths.events(data.gameId)).doc(event.id), event)
        }

        return outcome.state.turnNumber
      })

      logGameEvent('surrender', { gameId: data.gameId, uid, turnNumber })
      return { finished: true, turnNumber }
    } catch (err) {
      handleActionError(err, 'surrender')
    }
  })
