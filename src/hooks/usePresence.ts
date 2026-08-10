/**
 * Heartbeat presence for a game.
 *
 * SECURITY NOTE: `games/{gameId}/presence/{uid}` is the ONLY game data a client
 * is allowed to write, and the rules allow exactly two mutable fields -
 * `connected` and `lastSeenAt`. Every write below therefore sends those two
 * fields and nothing else; `uid` is included only in the creating write, where
 * the rules expect it to match the document id. Adding any other field here
 * will be rejected by the rules, and rightly so: anything else a client could
 * write about a game would be a claim the server never verified.
 */
import { useEffect, useRef } from 'react'
import { setDoc } from 'firebase/firestore'
import { presenceRef } from '@/lib/firebase/converters'

/** How often a connected client refreshes its heartbeat. */
export const PRESENCE_HEARTBEAT_MS = 15_000

export function usePresence(gameId: string | null, uid: string | null): void {
  // Whether this session has already created the document. Kept in a ref so the
  // effect body can read it without re-subscribing.
  const createdRef = useRef(false)

  useEffect(() => {
    if (gameId === null || uid === null || gameId === '' || uid === '') return
    if (typeof window === 'undefined') return

    const ref = presenceRef(gameId, uid)
    let disposed = false

    const write = (connected: boolean): void => {
      // First write creates the document and must carry `uid`; after that only
      // the two mutable fields are ever touched. See the note at the top.
      const payload = createdRef.current
        ? { connected, lastSeenAt: Date.now() }
        : { uid, connected, lastSeenAt: Date.now() }
      createdRef.current = true

      // Fire and forget: presence is advisory, and a failed heartbeat simply
      // makes this client look stale to the opponent after 30s.
      void setDoc(ref, payload, { merge: true }).catch((error: unknown) => {
        console.warn('Presence write failed', error)
      })
    }

    let timer: ReturnType<typeof setInterval> | null = null

    const startHeartbeat = (): void => {
      if (timer !== null || disposed) return
      timer = setInterval(() => {
        write(true)
      }, PRESENCE_HEARTBEAT_MS)
    }

    const stopHeartbeat = (): void => {
      if (timer === null) return
      clearInterval(timer)
      timer = null
    }

    write(true)
    startHeartbeat()

    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') {
        // A backgrounded tab is throttled to the point where the heartbeat is
        // unreliable, so say so honestly instead of appearing to hang.
        stopHeartbeat()
        write(false)
      } else {
        write(true)
        startHeartbeat()
      }
    }

    const handleBeforeUnload = (): void => {
      // Best effort only - the browser may kill the request mid-flight. The
      // 30s staleness window in `useConnectionStatus` is the real backstop.
      write(false)
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('beforeunload', handleBeforeUnload)
    window.addEventListener('pagehide', handleBeforeUnload)

    return () => {
      disposed = true
      stopHeartbeat()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('beforeunload', handleBeforeUnload)
      window.removeEventListener('pagehide', handleBeforeUnload)
      write(false)
    }
  }, [gameId, uid])
}
