/**
 * TanStack Query data access.
 *
 * Only non-realtime data lives in Query; live game state goes through Firestore
 * `onSnapshot` subscriptions (`useActiveGame`). User profiles are read with a
 * single document read each time they are needed, which is cheap and cacheable.
 */
import { useQuery } from '@tanstack/react-query'
import { getDoc } from 'firebase/firestore'
import { userRef } from '@/lib/firebase/converters'
import type { UserDoc } from '@/lib/contracts'
import { queryKeys } from './keys'

export interface UseUserProfileResult {
  readonly profile: UserDoc | null
  readonly loading: boolean
  readonly error: Error | null
}

/**
 * A `users/{uid}` document. Profiles are public to signed-in players, so any
 * uid may be looked up — an opponent's name belongs on the lobby screen.
 */
export function useUserProfile(uid: string | null): UseUserProfileResult {
  const query = useQuery({
    queryKey: queryKeys.player(uid ?? '__none__'),
    queryFn: async () => {
      if (uid === null) return null
      const snapshot = await getDoc(userRef(uid))
      return snapshot.exists() ? snapshot.data() : null
    },
    enabled: uid !== null,
    staleTime: 60_000,
  })

  return {
    profile: query.data ?? null,
    loading: query.isPending,
    error: query.error,
  }
}
