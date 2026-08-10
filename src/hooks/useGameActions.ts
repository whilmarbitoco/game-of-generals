/**
 * Named wrappers around the six server actions a player can take.
 *
 * Every call attaches the caller's current ID token, tracks which action is in
 * flight (so buttons can show a busy state and can't double-submit), and
 * surfaces the failure as an `AppErrorCode` from the shared contract. Screens
 * read `error` or `pending`; they never touch Firebase or serialise tokens.
 */
import { useCallback, useState } from 'react'
import type { PieceRank, Position } from '@/game/types'
import {
  makeMove as makeMoveAction,
  requestRematch as requestRematchAction,
  submitSetup as submitSetupAction,
  surrender as surrenderAction,
  type MakeMoveResult,
  type RequestRematchResult,
  type SubmitSetupResult,
  type SurrenderResult,
} from '@/server/actions'
import { getIdTokenOrThrow } from '@/features/auth/authActions'
import { isSerializedAppError, type AppErrorCode } from '@/lib/contracts'

export type GameActionName = 'submitSetup' | 'makeMove' | 'surrender' | 'requestRematch'

/** Reduce anything thrown by an action — server or auth — to a contract code. */
export function errorCodeOf(error: unknown): AppErrorCode {
  if (isSerializedAppError(error)) return error.code
  return 'INTERNAL'
}

export interface UseGameActionsResult {
  /** Lock in an army. Placements are the 21 { rank, position } pairs. */
  readonly submitSetup: (
    gameId: string,
    placements: readonly { readonly rank: PieceRank; readonly position: Position }[],
  ) => Promise<SubmitSetupResult>
  /** Move a piece; the server validates legality and resolves any challenge. */
  readonly makeMove: (
    gameId: string,
    pieceId: string,
    from: Position,
    to: Position,
    expectedTurnNumber: number,
  ) => Promise<MakeMoveResult>
  readonly surrender: (gameId: string) => Promise<SurrenderResult>
  readonly requestRematch: (gameId: string) => Promise<RequestRematchResult>
  /** Which action is currently running, or null. */
  readonly pending: GameActionName | null
  /** The code of the last failure (cleared on the next call). */
  readonly error: AppErrorCode | null
  readonly clearError: () => void
}

export function useGameActions(): UseGameActionsResult {
  const [pending, setPending] = useState<GameActionName | null>(null)
  const [error, setError] = useState<AppErrorCode | null>(null)

  const run = useCallback(async <T>(name: GameActionName, action: () => Promise<T>): Promise<T> => {
    setPending(name)
    setError(null)
    try {
      return await action()
    } catch (err) {
      setError(errorCodeOf(err))
      throw err
    } finally {
      setPending(null)
    }
  }, [])

  const submitSetup = useCallback(
    async (
      gameId: string,
      placements: readonly { readonly rank: PieceRank; readonly position: Position }[],
    ): Promise<SubmitSetupResult> => {
      const idToken = await getIdTokenOrThrow()
      return run('submitSetup', () =>
        submitSetupAction({ data: { idToken, gameId, placements: [...placements] } }),
      )
    },
    [run],
  )

  const makeMove = useCallback(
    async (
      gameId: string,
      pieceId: string,
      from: Position,
      to: Position,
      expectedTurnNumber: number,
    ): Promise<MakeMoveResult> => {
      const idToken = await getIdTokenOrThrow()
      return run('makeMove', () =>
        makeMoveAction({ data: { idToken, gameId, pieceId, from, to, expectedTurnNumber } }),
      )
    },
    [run],
  )

  const surrender = useCallback(
    async (gameId: string): Promise<SurrenderResult> => {
      const idToken = await getIdTokenOrThrow()
      return run('surrender', () => surrenderAction({ data: { idToken, gameId } }))
    },
    [run],
  )

  const requestRematch = useCallback(
    async (gameId: string): Promise<RequestRematchResult> => {
      const idToken = await getIdTokenOrThrow()
      return run('requestRematch', () => requestRematchAction({ data: { idToken, gameId } }))
    },
    [run],
  )

  return {
    submitSetup,
    makeMove,
    surrender,
    requestRematch,
    pending,
    error,
    clearError: useCallback(() => setError(null), []),
  }
}
