/**
 * Lock in an army.
 *
 * This is the anti-cheat gate for the setup phase. The client sends 21 rank +
 * position pairs; the server re-runs the engine's `validateSetup` for the
 * caller's own colour before persisting anything. A client that sends five
 * generals, or places a piece in the opponent's zone, is rejected here rather
 * than discovered mid-match.
 *
 * The submission is split as it is stored: ranks go to the caller's private
 * document, positions go to the shared one. Neither player can read the other's
 * private document, and the shared document has never held a rank.
 */
import { createServerFn } from '@tanstack/react-start'
import { assertTransition, buildArmy, validateSetup } from '@/game/engine'
import { AppError, handleActionError, logGameEvent } from '../errors'
import {
  applyStateToGameDoc,
  colorOf,
  opponentUid,
  toEventDocs,
  toGameState,
  type RankMap,
} from '../gameState'
import { adminDb, verifyIdToken } from '@/lib/firebase/admin'
import {
  paths,
  submitSetupInput,
  type GameDoc,
  type PrivatePlayerDoc,
  type PublicPiece,
} from '@/lib/contracts'
import type { ArmySetup, PieceId, PieceRank } from '@/game/types'

export interface SubmitSetupResult {
  ready: true
  bothReady: boolean
}

export const submitSetup = createServerFn({ method: 'POST' })
  .validator(submitSetupInput)
  .handler(async ({ data }): Promise<SubmitSetupResult> => {
    try {
      const decoded = await verifyIdToken(data.idToken)
      const uid = decoded.uid
      if (!uid) throw new AppError('UNAUTHENTICATED')

      const now = Date.now()

      const bothReady = await adminDb.runTransaction(async (tx) => {
        const gameRef = adminDb.doc(paths.game(data.gameId))
        const gameSnap = await tx.get(gameRef)
        if (!gameSnap.exists) throw new AppError('GAME_NOT_FOUND')
        const game = gameSnap.data() as GameDoc

        const color = colorOf(game, uid)
        if (game.status !== 'SETUP') throw new AppError('WRONG_PHASE')

        const otherUid = opponentUid(game, uid)
        const selfRef = adminDb.doc(paths.player(data.gameId, uid))
        // Every read happens before the first write: Firestore transactions
        // forbid the other order.
        const selfSnap = await tx.get(selfRef)
        const otherSnap = otherUid ? await tx.get(adminDb.doc(paths.player(data.gameId, otherUid))) : null

        const self = selfSnap.exists ? (selfSnap.data() as PrivatePlayerDoc) : null
        if (self?.ready) throw new AppError('ALREADY_READY')

        // The authority check. `data.placements` is untrusted input up to here.
        const setup: ArmySetup = { color, placements: data.placements }
        if (!validateSetup(setup).valid) throw new AppError('INVALID_SETUP')

        const army = buildArmy(setup)
        const ranks: Record<PieceId, PieceRank> = {}
        for (const piece of army) ranks[piece.id] = piece.rank

        const privateDoc: PrivatePlayerDoc = {
          uid,
          color,
          ready: true,
          ranks,
          submittedAt: now,
        }

        // Replace this colour's positions wholesale; leave the opponent's alone.
        const mine: PublicPiece[] = army.map((piece) => ({
          id: piece.id,
          owner: piece.owner,
          row: piece.position.row,
          col: piece.position.col,
        }))
        const theirs = game.pieces.filter((piece) => piece.owner !== color)
        const pieces = [...theirs, ...mine]

        const other = otherSnap?.exists ? (otherSnap.data() as PrivatePlayerDoc) : null
        const opponentReady = other?.ready === true

        const patch: Partial<GameDoc> = {
          pieces,
          updatedAt: now,
          ...(color === 'RED' ? { redReady: true } : { blueReady: true }),
        }

        if (opponentReady) {
          // Both armies are on the board: this is `createInitialState` with the
          // pieces already built. RED moves first on turn 1.
          assertTransition(game.status, 'PLAYING')

          const redRanks: RankMap = color === 'RED' ? ranks : (other?.ranks ?? {})
          const blueRanks: RankMap = color === 'BLUE' ? ranks : (other?.ranks ?? {})
          const started: GameDoc = {
            ...game,
            pieces,
            status: 'PLAYING',
            turn: 'RED',
            turnNumber: 1,
            pendingFlagRun: null,
          }
          const state = toGameState(started, redRanks, blueRanks)

          Object.assign(patch, applyStateToGameDoc(state, game, now), { startedAt: now })

          const events = toEventDocs([{ type: 'GAME_STARTED', turnNumber: 1 }], game, uid, now)
          for (const event of events) {
            tx.set(adminDb.collection(paths.events(data.gameId)).doc(event.id), event)
          }
        }

        tx.set(selfRef, privateDoc)
        tx.update(gameRef, patch)

        return opponentReady
      })

      logGameEvent('submitSetup', { gameId: data.gameId, uid, bothReady })
      return { ready: true, bothReady }
    } catch (err) {
      handleActionError(err, 'submitSetup')
    }
  })
