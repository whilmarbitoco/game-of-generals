/**
 * TanStack Query keys.
 *
 * Only non-realtime, server-backed data belongs in Query. Active-game state
 * arrives through Firestore `onSnapshot` subscriptions instead — forcing a live
 * listener through a cache would add a layer that buys nothing.
 */
export const queryKeys = {
  player: (uid: string) => ['player', uid] as const,
  gameHistory: (uid: string) => ['game-history', uid] as const,
  gameMetadata: (gameId: string) => ['game-metadata', gameId] as const,
  leaderboard: () => ['leaderboard'] as const,
} as const

export type QueryKeys = typeof queryKeys
