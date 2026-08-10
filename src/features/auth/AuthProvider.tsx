/**
 * The authentication context.
 *
 * Holds two related but distinct things: the Firebase `User` (identity, and the
 * source of ID tokens) and the `users/{uid}` profile document (display name,
 * stats). The profile is kept on a live subscription rather than fetched once,
 * so a win recorded by the server updates the header without a reload.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { getDoc, onSnapshot, setDoc, type Unsubscribe } from 'firebase/firestore'
import { auth } from '@/lib/firebase/client'
import { userRef } from '@/lib/firebase/converters'
import { AuthContext, type AuthContextValue } from '@/features/auth/useAuth'
import type { UserDoc } from '@/lib/contracts'

/**
 * A stable, human-readable name for an anonymous account.
 *
 * Derived from the uid rather than `Math.random()` so the same guest is called
 * the same thing on every device and after every reload - a random name would
 * change the moment the profile document was ever recreated.
 */
export function guestDisplayName(uid: string): string {
  let hash = 0
  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0
  }
  return `Guest-${String(hash % 10_000).padStart(4, '0')}`
}

function preferredDisplayName(user: User): string {
  const fromProvider = user.displayName?.trim()
  if (fromProvider !== undefined && fromProvider !== '') return fromProvider
  return guestDisplayName(user.uid)
}

/**
 * Make sure `users/{uid}` exists, without ever clobbering what is already there.
 *
 * The document is created on first sign-in and afterwards only nudged: a name
 * the player chose (or a name generated for them earlier) survives every
 * subsequent sign-in, and `stats` is never written from the client at all - the
 * server owns it.
 */
async function ensureUserDoc(user: User): Promise<void> {
  const ref = userRef(user.uid)
  const snapshot = await getDoc(ref)
  const isGuest = user.isAnonymous

  if (!snapshot.exists()) {
    const profile: UserDoc = {
      uid: user.uid,
      displayName: preferredDisplayName(user),
      photoURL: user.photoURL,
      isGuest,
      createdAt: Date.now(),
      stats: { wins: 0, losses: 0, draws: 0, played: 0 },
    }
    await setDoc(ref, profile, { merge: true })
    return
  }

  const existing = snapshot.data()
  const patch: Partial<UserDoc> = {}

  // Only fill a name in if there genuinely isn't one.
  if (existing.displayName.trim() === '') {
    patch.displayName = preferredDisplayName(user)
  }
  // A guest who linked a Google account keeps their uid but stops being a guest.
  if (existing.isGuest !== isGuest) {
    patch.isGuest = isGuest
  }
  // An avatar only ever arrives from a provider; never null one out.
  if (user.photoURL !== null && existing.photoURL !== user.photoURL) {
    patch.photoURL = user.photoURL
  }

  if (Object.keys(patch).length > 0) {
    await setDoc(ref, patch, { merge: true })
  }
}

export function AuthProvider({ children }: { children: ReactNode }): ReactNode {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserDoc | null>(null)
  // Starts true and stays true through SSR: the server has no way to know
  // whether there is a session, so it must render the "still deciding" state.
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let profileUnsubscribe: Unsubscribe | null = null

    const stopWatchingProfile = (): void => {
      if (profileUnsubscribe !== null) {
        profileUnsubscribe()
        profileUnsubscribe = null
      }
    }

    const unsubscribeAuth = onAuthStateChanged(auth, (nextUser) => {
      stopWatchingProfile()
      setUser(nextUser)

      if (nextUser === null) {
        setProfile(null)
        setLoading(false)
        return
      }

      setLoading(true)

      // Not awaited: the subscription below picks the document up as soon as it
      // exists, so there is no reason to hold the UI on a round trip.
      void ensureUserDoc(nextUser).catch((error: unknown) => {
        console.error('Failed to initialise user profile', error)
      })

      profileUnsubscribe = onSnapshot(
        userRef(nextUser.uid),
        (snapshot) => {
          setProfile(snapshot.exists() ? snapshot.data() : null)
          setLoading(false)
        },
        (error) => {
          console.error('Failed to read user profile', error)
          setLoading(false)
        },
      )
    })

    return () => {
      stopWatchingProfile()
      unsubscribeAuth()
    }
  }, [])

  const value: AuthContextValue = {
    user,
    profile,
    loading,
    // Trust the Firebase user over the profile document: the document can lag a
    // guest-to-Google upgrade by a write.
    isGuest: user !== null && user.isAnonymous,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
