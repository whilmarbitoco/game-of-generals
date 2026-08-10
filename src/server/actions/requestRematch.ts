/**
 * Start a fresh game between the same two players, colours swapped.
 *
 * The finished game is a record: its result, timestamps and piece positions are
 * never touched. The only fields written back are the two pointers that link it
 * to its successor, so a replay of the old match still reads exactly as it did
 * when it ended.
 */
import { createServerFn } from '@tanstack/react-start'
import { AppError, handleActionError, logGameEvent } from '../errors'
import { createUniqueInviteCode } from '../inviteCode'
import { colorOf } from '../gameState'
import { adminDb, verifyIdToken } from '@/lib/firebase/admin'
import { COLLECTIONS, paths, rematchInput, type GameDoc } from '@/lib/contracts'

export interface RequestRematchResult {
  gameId: string
}

export const requestRematch = createServerFn({ method: 'POST' })
  .validator(rematchInput)
  .handler(async ({ data }): Promise<RequestRematchResult> => {
    try {
      const decoded = await verifyIdToken(data.idToken)
      const uid = decoded.uid
      if (!uid) throw new AppError('UNAUTHENTICATED')

      const now = Date.now()
      const nextRef = adminDb.collection(COLLECTIONS.games).doc()
      const nextGameId = nextRef.id

      const gameId = await adminDb.runTransaction(async (tx) => {
        const previousRef = adminDb.doc(paths.game(data.gameId))
        const previousSnap = await tx.get(previousRef)
        if (!previousSnap.exists) throw new AppError('GAME_NOT_FOUND')
        const previous = previousSnap.data() as GameDoc

        // Membership first: a stranger must not learn whether a game finished.
        colorOf(previous, uid)
        if (previous.status !== 'FINISHED') throw new AppError('WRONG_PHASE')

        // Whoever asks second joins the rematch that already exists rather than
        // creating a second one; the transaction makes the race safe.
        if (previous.rematchGameId !== null) throw new AppError('REMATCH_ALREADY_CREATED')

        const previousRed = previous.redPlayerId
        const previousBlue = previous.bluePlayerId
        if (!previousRed || !previousBlue) throw new AppError('INTERNAL')

        const inviteCode = await createUniqueInviteCode(tx, nextGameId, now)

        // Colours swap so the first-move advantage alternates. Both seats are
        // already filled, so the new game opens straight into SETUP.
        const next: GameDoc = {
          id: nextGameId,
          inviteCode,
          status: 'SETUP',
          redPlayerId: previousBlue,
          bluePlayerId: previousRed,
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
          rematchOf: previous.id,
        }
        tx.create(nextRef, next)

        // The only mutation the finished game ever receives.
        const link: Partial<GameDoc> = {
          rematchGameId: nextGameId,
          rematchRequestedBy: uid,
        }
        tx.update(previousRef, link)

        return nextGameId
      })

      logGameEvent('requestRematch', { gameId, uid, rematchOf: data.gameId })
      return { gameId }
    } catch (err) {
      handleActionError(err, 'requestRematch')
    }
  })
