/**
 * The auth context object and its hook.
 *
 * The context lives here rather than in `AuthProvider.tsx` so that consumers
 * import a module with no JSX and no Firebase side effects in it.
 */
import { createContext, useContext } from 'react'
import type { User } from 'firebase/auth'
import type { UserDoc } from '@/lib/contracts'

export interface AuthContextValue {
  /** The Firebase identity. `null` when signed out. */
  user: User | null
  /** The `users/{uid}` document. `null` while it is still being created. */
  profile: UserDoc | null
  /** True until the first auth state (and profile, if signed in) has resolved. */
  loading: boolean
  /** True for anonymous accounts, which can be upgraded via `linkGuestToGoogle`. */
  isGuest: boolean
}

/** `null` (not a default value) so `useAuth` can detect a missing provider. */
export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (value === null) {
    throw new Error('useAuth() must be used inside <AuthProvider>. Wrap the route tree in it.')
  }
  return value
}
