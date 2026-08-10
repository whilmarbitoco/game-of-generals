/**
 * Open a new table and hand back a code to share.
 *
 * The creator always takes RED, which is the side that moves first. A rematch
 * swaps that (see `requestRematch`), so the advantage alternates.
 */
import { createServerFn } from '@tanstack/react-start'
import { AppError, handleActionError, logGameEvent } from '../errors'
import { createUniqueInviteCode } from '../inviteCode'
import { adminDb, verifyIdToken } from '@/lib/firebase/admin'
import { COLLECTIONS, createGameInput, type GameDoc } from '@/lib/contracts'

export interface CreateGameResult {
  gameId: string
  inviteCode: string
}

export const createGame = createServerFn({ method: 'POST' })
  .validator(createGameInput)
  .handler(async ({ data }): Promise<CreateGameResult> => {
    try {
      const decoded = await verifyIdToken(data.idToken)
      const uid = decoded.uid
      if (!uid) throw new AppError('UNAUTHENTICATED')

      const now = Date.now()
      // Allocate the id up front so the invite-code document can point at the
      // game inside the same transaction that creates it.
      const gameRef = adminDb.collection(COLLECTIONS.games).doc()
      const gameId = gameRef.id

      const inviteCode = await adminDb.runTransaction(async (tx) => {
        const code = await createUniqueInviteCode(tx, gameId, now)

        const game: GameDoc = {
          id: gameId,
          inviteCode: code,
          status: 'WAITING',
          redPlayerId: uid,
          bluePlayerId: null,
          redReady: false,
          blueReady: false,
          turn: null,
          turnNumber: 0,
          pieces: [],
          pendingFlagRun: null,
          winnerId: null,
          loserId: null,
          winReason: null,
          isDraw: false,
          createdAt: now,
          updatedAt: now,
          startedAt: null,
          finishedAt: null,
          createdBy: uid,
          rematchGameId: null,
          rematchRequestedBy: null,
          rematchOf: null,
        }

        // `create` rather than `set`: a generated id must never overwrite.
        tx.create(gameRef, game)
        return code
      })

      logGameEvent('createGame', { gameId, uid })
      return { gameId, inviteCode }
    } catch (err) {
      handleActionError(err, 'createGame')
    }
  })
