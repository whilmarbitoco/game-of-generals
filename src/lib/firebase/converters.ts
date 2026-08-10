/**
 * Firestore converters and typed references.
 *
 * Two jobs:
 *  1. Translate at the boundary. Firestore speaks `Timestamp`; the rest of the
 *     app speaks `Millis` (a plain number), as declared in the contract. That
 *     translation happens here and nowhere else.
 *  2. Hand out references that already know their document type, so no call site
 *     ever needs `as GameDoc`.
 *
 * Reads are defensive about primitives but pass structured fields (pieces,
 * combat results, rank maps) through with a cast: the server is the sole writer
 * of everything except presence, and it validates against the contract before
 * writing.
 */
import {
  collection,
  doc,
  limit,
  orderBy,
  query,
  Timestamp,
  where,
  type CollectionReference,
  type DocumentData,
  type DocumentReference,
  type FirestoreDataConverter,
  type PartialWithFieldValue,
  type Query,
  type QueryDocumentSnapshot,
  type SnapshotOptions,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import {
  COLLECTIONS,
  paths,
  type GameDoc,
  type GameEventDoc,
  type GameEventType,
  type Millis,
  type PresenceDoc,
  type PrivatePlayerDoc,
  type PublicPiece,
  type UserDoc,
} from '@/lib/contracts'
import type {
  CombatResult,
  GameStatus,
  PendingFlagRun,
  PieceId,
  PieceRank,
  PlayerColor,
  Position,
  VictoryResult,
} from '@/game/types'

/** How many events the log query keeps in memory. */
export const EVENT_PAGE_SIZE = 30

/* ------------------------------------------------------------- primitives -- */

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function strOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function bool(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/**
 * Structured sub-documents are trusted, not re-validated.
 *
 * Re-deriving `CombatResult` or a rank map here would duplicate the engine's
 * types in a second place and let them drift. The server owns these writes.
 */
function structured<T>(value: unknown): T | null {
  return typeof value === 'object' && value !== null ? (value as T) : null
}

/** Firestore `Timestamp` -> `Millis`. Numbers pass straight through. */
function millisOrNull(value: unknown): Millis | null {
  if (value instanceof Timestamp) return value.toMillis()
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (value instanceof Date) return value.getTime()
  // A `serverTimestamp()` echoed back before the server resolved it, or a
  // Timestamp that lost its prototype crossing a serialization boundary.
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const raw = value as { seconds: unknown; nanoseconds?: unknown }
    if (typeof raw.seconds === 'number') {
      const nanos = typeof raw.nanoseconds === 'number' ? raw.nanoseconds : 0
      return raw.seconds * 1000 + Math.floor(nanos / 1_000_000)
    }
  }
  return null
}

function millis(value: unknown, fallback: Millis = 0): Millis {
  return millisOrNull(value) ?? fallback
}

function publicPieces(value: unknown): PublicPiece[] {
  if (!Array.isArray(value)) return []
  const entries = value as unknown[]
  return entries.flatMap((entry): PublicPiece[] => {
    if (typeof entry !== 'object' || entry === null) return []
    const piece = entry as Record<string, unknown>
    return [
      {
        id: str(piece.id),
        owner: str(piece.owner, 'RED') as PlayerColor,
        row: num(piece.row),
        col: num(piece.col),
      },
    ]
  })
}

/* ------------------------------------------------------------- converters -- */

/**
 * Writes pass through untouched: every writer already speaks the app model, so
 * `Millis` numbers are stored as numbers. That keeps timestamps comparable
 * without a converter round-trip and keeps the security rules simple.
 */
function makeConverter<T>(fromDb: (data: DocumentData, id: string) => T): FirestoreDataConverter<T> {
  return {
    toFirestore(model: PartialWithFieldValue<T>): DocumentData {
      return model as DocumentData
    },
    fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): T {
      return fromDb(snapshot.data(options), snapshot.id)
    },
  }
}

export const userConverter: FirestoreDataConverter<UserDoc> = makeConverter<UserDoc>((d, id) => {
  const stats = structured<Record<string, unknown>>(d.stats) ?? {}
  return {
    uid: str(d.uid, id),
    displayName: str(d.displayName),
    photoURL: strOrNull(d.photoURL),
    isGuest: bool(d.isGuest, true),
    createdAt: millis(d.createdAt),
    stats: {
      wins: num(stats.wins),
      losses: num(stats.losses),
      draws: num(stats.draws),
      played: num(stats.played),
    },
  }
})

export const gameConverter: FirestoreDataConverter<GameDoc> = makeConverter<GameDoc>((d, id) => ({
  id: str(d.id, id),
  inviteCode: str(d.inviteCode),
  status: str(d.status, 'WAITING') as GameStatus,
  redPlayerId: strOrNull(d.redPlayerId),
  bluePlayerId: strOrNull(d.bluePlayerId),
  redReady: bool(d.redReady),
  blueReady: bool(d.blueReady),
  turn: strOrNull(d.turn) as PlayerColor | null,
  turnNumber: num(d.turnNumber),
  pieces: publicPieces(d.pieces),
  pendingFlagRun: structured<PendingFlagRun>(d.pendingFlagRun),
  winnerId: strOrNull(d.winnerId),
  loserId: strOrNull(d.loserId),
  winReason: strOrNull(d.winReason),
  isDraw: bool(d.isDraw),
  createdAt: millis(d.createdAt),
  updatedAt: millis(d.updatedAt),
  startedAt: millisOrNull(d.startedAt),
  finishedAt: millisOrNull(d.finishedAt),
  createdBy: str(d.createdBy),
  rematchGameId: strOrNull(d.rematchGameId),
  rematchRequestedBy: strOrNull(d.rematchRequestedBy),
  rematchOf: strOrNull(d.rematchOf),
}))

export const privatePlayerConverter: FirestoreDataConverter<PrivatePlayerDoc> =
  makeConverter<PrivatePlayerDoc>((d, id) => ({
    uid: str(d.uid, id),
    color: str(d.color, 'RED') as PlayerColor,
    ready: bool(d.ready),
    ranks: structured<Record<PieceId, PieceRank>>(d.ranks) ?? {},
    submittedAt: millisOrNull(d.submittedAt),
  }))

export const presenceConverter: FirestoreDataConverter<PresenceDoc> = makeConverter<PresenceDoc>(
  (d, id) => ({
    uid: str(d.uid, id),
    connected: bool(d.connected),
    lastSeenAt: millis(d.lastSeenAt),
  }),
)

export const gameEventConverter: FirestoreDataConverter<GameEventDoc> = makeConverter<GameEventDoc>(
  (d, id) => ({
    id: str(d.id, id),
    type: str(d.type, 'MOVE') as GameEventType,
    turnNumber: num(d.turnNumber),
    player: strOrNull(d.player) as PlayerColor | null,
    playerId: strOrNull(d.playerId),
    from: structured<Position>(d.from),
    to: structured<Position>(d.to),
    pieceId: strOrNull(d.pieceId),
    combat: structured<CombatResult>(d.combat),
    result: structured<VictoryResult>(d.result),
    createdAt: millis(d.createdAt),
  }),
)

/* ------------------------------------------------------------- references -- */

export function userRef(uid: string): DocumentReference<UserDoc> {
  return doc(db, paths.user(uid)).withConverter(userConverter)
}

export function gameRef(gameId: string): DocumentReference<GameDoc> {
  return doc(db, paths.game(gameId)).withConverter(gameConverter)
}

/** `games/{gameId}/players/{uid}` - readable only by `uid`. Holds the ranks. */
export function privatePlayerRef(gameId: string, uid: string): DocumentReference<PrivatePlayerDoc> {
  return doc(db, paths.player(gameId, uid)).withConverter(privatePlayerConverter)
}

export function presenceRef(gameId: string, uid: string): DocumentReference<PresenceDoc> {
  return doc(db, paths.presence(gameId, uid)).withConverter(presenceConverter)
}

export function presenceCollection(gameId: string): CollectionReference<PresenceDoc> {
  return collection(db, paths.presenceCollection(gameId)).withConverter(presenceConverter)
}

export function eventsCollection(gameId: string): CollectionReference<GameEventDoc> {
  return collection(db, paths.events(gameId)).withConverter(gameEventConverter)
}

/** Newest first, capped - the log is a feed, not an archive to scroll forever. */
export function eventsQuery(gameId: string, max: number = EVENT_PAGE_SIZE): Query<GameEventDoc> {
  return query(eventsCollection(gameId), orderBy('createdAt', 'desc'), limit(max))
}

export function gamesCollection(): CollectionReference<GameDoc> {
  return collection(db, COLLECTIONS.games).withConverter(gameConverter)
}

/** How many games one seat contributes to the history screen. */
export const HISTORY_PAGE_SIZE = 25

/**
 * One seat's games, newest first.
 *
 * Deliberately two queries rather than an `or()`: the read rule on `games`
 * compares `redPlayerId`/`bluePlayerId` against the caller, and a list query is
 * only allowed when its constraints guarantee every result passes that rule.
 * A single equality on the seat makes that guarantee obvious to the rules
 * engine — and to the next person reading it. The caller merges the two.
 */
export function gamesForSeatQuery(
  seat: 'redPlayerId' | 'bluePlayerId',
  uid: string,
  max: number = HISTORY_PAGE_SIZE,
): Query<GameDoc> {
  return query(
    gamesCollection(),
    where(seat, '==', uid),
    orderBy('createdAt', 'desc'),
    limit(max),
  )
}
