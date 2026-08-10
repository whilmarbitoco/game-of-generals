/**
 * Realtime subscriptions.
 *
 * Every listener here is a thin wrapper over `onSnapshot` that returns its
 * unsubscribe function unchanged, so callers can hand it straight back from a
 * `useEffect` cleanup.
 *
 * All of them pass `{ includeMetadataChanges: true }` and forward
 * `snapshot.metadata.fromCache`. That flag is how the UI knows the difference
 * between "this is the server's view" and "this is the last thing we heard
 * before the connection dropped" - Firestore keeps serving cached data silently,
 * which would otherwise make a dead connection look like a live one.
 */
import { onSnapshot, type FirestoreError, type Unsubscribe } from 'firebase/firestore'
import {
  eventsQuery,
  gameRef,
  presenceCollection,
  privatePlayerRef,
} from '@/lib/firebase/converters'
import type { GameDoc, GameEventDoc, PresenceDoc, PrivatePlayerDoc } from '@/lib/contracts'

/** Metadata carried alongside every snapshot callback. */
export interface SnapshotMeta {
  /** True when the data came from the local cache rather than the server. */
  fromCache: boolean
  /** True while a local write has not yet been acknowledged by the server. */
  hasPendingWrites: boolean
}

/** `null` means the document does not exist (deleted, or never created). */
export type DocumentCallback<T> = (data: T | null, meta: SnapshotMeta) => void
export type CollectionCallback<T> = (data: T[], meta: SnapshotMeta) => void
export type SubscriptionErrorCallback = (error: FirestoreError) => void

const LISTEN_OPTIONS = { includeMetadataChanges: true } as const

function metaOf(metadata: { fromCache: boolean; hasPendingWrites: boolean }): SnapshotMeta {
  return { fromCache: metadata.fromCache, hasPendingWrites: metadata.hasPendingWrites }
}

/** The public game document: board, turn, status. Never contains ranks. */
export function subscribeToGame(
  gameId: string,
  onData: DocumentCallback<GameDoc>,
  onError?: SubscriptionErrorCallback,
): Unsubscribe {
  return onSnapshot(
    gameRef(gameId),
    LISTEN_OPTIONS,
    (snapshot) => {
      onData(snapshot.exists() ? snapshot.data() : null, metaOf(snapshot.metadata))
    },
    onError,
  )
}

/**
 * The caller's own private document - the only place ranks are ever readable.
 *
 * Security rules restrict this path to `uid`, so subscribing with anyone else's
 * uid fails with a permission error rather than returning empty data.
 */
export function subscribeToPrivatePlayer(
  gameId: string,
  uid: string,
  onData: DocumentCallback<PrivatePlayerDoc>,
  onError?: SubscriptionErrorCallback,
): Unsubscribe {
  return onSnapshot(
    privatePlayerRef(gameId, uid),
    LISTEN_OPTIONS,
    (snapshot) => {
      onData(snapshot.exists() ? snapshot.data() : null, metaOf(snapshot.metadata))
    },
    onError,
  )
}

/** The public move log, newest first, capped at `EVENT_PAGE_SIZE`. */
export function subscribeToEvents(
  gameId: string,
  onData: CollectionCallback<GameEventDoc>,
  onError?: SubscriptionErrorCallback,
): Unsubscribe {
  return onSnapshot(
    eventsQuery(gameId),
    LISTEN_OPTIONS,
    (snapshot) => {
      onData(
        snapshot.docs.map((docSnapshot) => docSnapshot.data()),
        metaOf(snapshot.metadata),
      )
    },
    onError,
  )
}

/** Both players' presence documents. At most two, so no ordering or limit. */
export function subscribeToPresence(
  gameId: string,
  onData: CollectionCallback<PresenceDoc>,
  onError?: SubscriptionErrorCallback,
): Unsubscribe {
  return onSnapshot(
    presenceCollection(gameId),
    LISTEN_OPTIONS,
    (snapshot) => {
      onData(
        snapshot.docs.map((docSnapshot) => docSnapshot.data()),
        metaOf(snapshot.metadata),
      )
    },
    onError,
  )
}
