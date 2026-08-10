/**
 * Sign-in, sign-out, and token retrieval.
 *
 * Every function here is a boundary: Firebase throws errors whose `code` looks
 * like `auth/popup-closed-by-user`, and none of those strings may reach the UI.
 * They are translated into `AppErrorCode`s and the sentences in
 * `ERROR_MESSAGES`, which is the same vocabulary the server actions use - so a
 * component can render any error the same way regardless of where it came from.
 */
import {
  GoogleAuthProvider,
  linkWithPopup,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth'
import { auth } from '@/lib/firebase/client'
import { ERROR_MESSAGES, type AppErrorCode } from '@/lib/contracts'

/**
 * An error carrying an `AppErrorCode`.
 *
 * Shaped so `isSerializedAppError()` from the contract recognises it, which lets
 * a single error renderer handle both client and server failures.
 */
export class AuthActionError extends Error {
  readonly __appError = true as const
  readonly code: AppErrorCode

  constructor(code: AppErrorCode) {
    super(ERROR_MESSAGES[code])
    this.name = 'AuthActionError'
    this.code = code
  }
}

function firebaseErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error as { code: unknown }
    if (typeof code === 'string') return code
  }
  return ''
}

/**
 * Translate a raw Firebase auth error into a code from the contract.
 *
 * A few cases (a popup the user closed, a Google account already claimed by
 * another player) would read better with their own codes, but `AppErrorCode`
 * belongs to `contracts.ts` and is shared with the server; widening it is a
 * contract change, not an auth-layer change. The nearest honest code is used.
 */
function toAppErrorCode(error: unknown): AppErrorCode {
  switch (firebaseErrorCode(error)) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/popup-blocked':
    case 'auth/user-cancelled':
    case 'auth/credential-already-in-use':
    case 'auth/email-already-in-use':
    case 'auth/account-exists-with-different-credential':
      return 'UNAUTHENTICATED'
    case 'auth/user-token-expired':
    case 'auth/invalid-user-token':
    case 'auth/user-disabled':
    case 'auth/user-not-found':
    case 'auth/requires-recent-login':
      return 'SESSION_EXPIRED'
    default:
      return 'INTERNAL'
  }
}

function rethrowFriendly(error: unknown): never {
  // Already ours (thrown by a nested call) - do not double-wrap.
  if (error instanceof AuthActionError) throw error
  throw new AuthActionError(toAppErrorCode(error))
}

function googleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider()
  // Always show the chooser: players share machines, and silently reusing the
  // last Google session is how you end up playing as your sibling.
  provider.setCustomParameters({ prompt: 'select_account' })
  return provider
}

export async function signInWithGoogle(): Promise<User> {
  try {
    const credential = await signInWithPopup(auth, googleProvider())
    return credential.user
  } catch (error) {
    return rethrowFriendly(error)
  }
}

export async function signInAsGuest(): Promise<User> {
  try {
    const credential = await signInAnonymously(auth)
    return credential.user
  } catch (error) {
    return rethrowFriendly(error)
  }
}

/**
 * Upgrade the current anonymous account to a Google account.
 *
 * Linking rather than signing in again is what keeps the uid stable, so the
 * player's games, stats and in-progress matches all survive the upgrade.
 */
export async function linkGuestToGoogle(): Promise<User> {
  const current = auth.currentUser
  if (current === null) throw new AuthActionError('UNAUTHENTICATED')

  try {
    const credential = await linkWithPopup(current, googleProvider())
    return credential.user
  } catch (error) {
    return rethrowFriendly(error)
  }
}

export async function signOutUser(): Promise<void> {
  try {
    await signOut(auth)
  } catch (error) {
    rethrowFriendly(error)
  }
}

/**
 * The ID token every server action must carry.
 *
 * `getIdToken()` refreshes automatically when the cached token is close to
 * expiry, so callers should fetch a fresh one per request rather than holding
 * onto the string.
 */
export async function getIdTokenOrThrow(forceRefresh = false): Promise<string> {
  const current = auth.currentUser
  if (current === null) throw new AuthActionError('UNAUTHENTICATED')

  try {
    const token = await current.getIdToken(forceRefresh)
    if (token === '') throw new AuthActionError('SESSION_EXPIRED')
    return token
  } catch (error) {
    if (error instanceof AuthActionError) throw error
    throw new AuthActionError('SESSION_EXPIRED')
  }
}
