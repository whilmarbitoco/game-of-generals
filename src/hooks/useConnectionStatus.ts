/**
 * Connection status for the realtime layer.
 *
 * Two independent signals have to agree before the app claims to be live:
 *  - `navigator.onLine`, which knows the device has no network at all;
 *  - `fromCache` from the latest Firestore snapshot, which is the only way to
 *    tell that the socket is down while the browser still believes it is
 *    online (captive portals, a dead Firestore backend, a suspended laptop).
 *
 * The caller passes `fromCache` in from whichever subscription drives the
 * screen, so this hook stays independent of any particular listener.
 */
import { useSyncExternalStore } from 'react'
import type { PresenceDoc } from '@/lib/contracts'

export type ConnectionStatus = 'ONLINE' | 'RECONNECTING' | 'OFFLINE'

/** A peer that has not been heard from for this long is treated as gone. */
export const PEER_STALE_AFTER_MS = 30_000

function subscribeToOnlineStatus(onChange: () => void): () => void {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

function getOnlineSnapshot(): boolean {
  return navigator.onLine
}

/** SSR has no network state to report; assume online so nothing flashes. */
function getServerOnlineSnapshot(): boolean {
  return true
}

export function useConnectionStatus(fromCache: boolean): ConnectionStatus {
  const isOnline = useSyncExternalStore(
    subscribeToOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  )

  if (!isOnline) return 'OFFLINE'
  // Online by the device's reckoning, but Firestore is serving us stale cache -
  // the listener is trying to re-establish its stream.
  if (fromCache) return 'RECONNECTING'
  return 'ONLINE'
}

/**
 * Whether the opponent should be shown as disconnected.
 *
 * A missing document counts as stale: it means they have not opened the game
 * yet, or their presence write never landed.
 */
export function isPeerStale(presence: PresenceDoc | null, now: number): boolean {
  if (presence === null) return true
  if (!presence.connected) return true
  return now - presence.lastSeenAt > PEER_STALE_AFTER_MS
}
