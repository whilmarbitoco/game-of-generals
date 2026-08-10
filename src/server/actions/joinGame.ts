/**
 * Redeem an invite code and take the BLUE seat.
 *
 * The code -> game mapping lives in a collection no client can read, so this
 * handler is the only path from a six-character string to a game id.
 */
import { createServerFn } from '@tanstack/react-start'
import { assertTransition } from '@/game/engine'
import { AppError, handleActionError, logGameEvent } from '../errors'
import { adminDb, verifyIdToken } from '@/lib/firebase/admin'
import { joinGameInput, paths, type GameDoc, type InviteCodeDoc } from '@/lib/contracts'

export interface JoinGameResult {
  gameId: string
}

export const joinGame = createServerFn({ method: 'POST' })
  .validator(joinGameInput)
  .handler(async ({ data }): Promise<JoinGameResult> => {
    try {
      const decoded = await verifyIdToken(data.idToken)
      const uid = decoded.uid
      if (!uid) throw new AppError('UNAUTHENTICATED')

      const now = Date.now()

      const gameId = await adminDb.runTransaction(async (tx) => {
        const codeRef = adminDb.doc(paths.inviteCode(data.code))
        const codeSnap = await tx.get(codeRef)
        if (!codeSnap.exists) throw new AppError('INVALID_INVITE_CODE')

        const invite = codeSnap.data() as InviteCodeDoc
        const gameRef = adminDb.doc(paths.game(invite.gameId))
        const gameSnap = await tx.get(gameRef)
        if (!gameSnap.exists) throw new AppError('GAME_NOT_FOUND')

        const game = gameSnap.data() as GameDoc

        // Distinguish "this is your own table" from "this table is full" so the
        // lobby can offer the right next step rather than a generic refusal.
        if (game.redPlayerId === uid) throw new AppError('ALREADY_IN_GAME')
        if (game.bluePlayerId !== null) {
          throw new AppError(game.bluePlayerId === uid ? 'ALREADY_IN_GAME' : 'GAME_FULL')
        }
        if (game.status !== 'WAITING') throw new AppError('WRONG_PHASE')

        // The engine owns the lifecycle graph; the server never invents one.
        assertTransition(game.status, 'SETUP')

        const patch: Partial<GameDoc> = {
          bluePlayerId: uid,
          status: 'SETUP',
          updatedAt: now,
        }
        tx.update(gameRef, patch)

        return invite.gameId
      })

      logGameEvent('joinGame', { gameId, uid })
      return { gameId }
    } catch (err) {
      handleActionError(err, 'joinGame')
    }
  })
