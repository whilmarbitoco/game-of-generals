/**
 * A player's past games.
 *
 * History is not realtime — a finished game never changes again — so it belongs
 * in TanStack Query rather than in an `onSnapshot` subscription. That keeps the
 * number of live listeners proportional to what is actually live.
 */
import { useQuery } from '@tanstack/react-query'
import { getDocs } from 'firebase/firestore'
import { gamesForSeatQuery, HISTORY_PAGE_SIZE } from '@/lib/firebase/converters'
import type { GameDoc } from '@/lib/contracts'
import type { PlayerColor } from '@/game/types'
import { queryKeys } from './keys'

export interface HistoryEntry {
  readonly game: GameDoc
  /** Which side the viewer played. */
  readonly color: PlayerColor
  readonly outcome: 'WIN' | 'LOSS' | 'DRAW' | 'UNFINISHED'
  readonly opponentId: string | null
}

export interface UseGameHistoryResult {
  readonly entries: readonly HistoryEntry[]
  readonly loading: boolean
  readonly error: Error | null
}

function toEntry(game: GameDoc, uid: string): HistoryEntry {
  const color: PlayerColor = game.redPlayerId === uid ? 'RED' : 'BLUE'
  const opponentId = color === 'RED' ? game.bluePlayerId : game.redPlayerId

  const outcome: HistoryEntry['outcome'] =
    game.status !== 'FINISHED'
      ? 'UNFINISHED'
      : game.isDraw
        ? 'DRAW'
        : game.winnerId === uid
          ? 'WIN'
          : 'LOSS'

  return { game, color, outcome, opponentId }
}

export function useGameHistory(uid: string | null): UseGameHistoryResult {
  const query = useQuery({
    queryKey: queryKeys.gameHistory(uid ?? '__none__'),
    queryFn: async (): Promise<readonly HistoryEntry[]> => {
      if (uid === null) return []

      // Two seat queries instead of one `or()` — see `gamesForSeatQuery` for
      // why the read rule makes that the honest shape.
      const [red, blue] = await Promise.all([
        getDocs(gamesForSeatQuery('redPlayerId', uid)),
        getDocs(gamesForSeatQuery('bluePlayerId', uid)),
      ])

      return [...red.docs, ...blue.docs]
        .map((snapshot) => toEntry(snapshot.data(), uid))
        .sort((a, b) => b.game.createdAt - a.game.createdAt)
        .slice(0, HISTORY_PAGE_SIZE)
    },
    enabled: uid !== null,
    staleTime: 30_000,
  })

  return {
    entries: query.data ?? [],
    loading: query.isPending,
    error: query.error,
  }
}
