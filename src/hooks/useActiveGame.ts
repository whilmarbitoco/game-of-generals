/**
 * The one hook every in-game screen programs against.
 *
 * Subscribes the four realtime streams a game needs — the public game
 * document, the caller's own private document, both players' presence, and the
 * public event log — and joins them into a single view. Screens must not wire
 * `onSnapshot` themselves; if a screen needs something this hook does not
 * expose, extend it here so the contract stays in one place.
 *
 * PRIVACY: the caller's own ranks arrive from `games/{id}/players/{uid}`, a
 * document security rules let only `uid` read. `buildVisibleState` then
 * projects the public geometry with those ranks; enemy ranks are `null` in the
 * result because they never crossed the wire.
 */
import { useEffect, useMemo, useState } from 'react'
import type { PlayerColor, VisibleGameState } from '@/game/types'
import { useAuth } from '@/features/auth/useAuth'
import type {
  GameDoc,
  GameEventDoc,
  PresenceDoc,
  PrivatePlayerDoc,
} from '@/lib/contracts'
import {
  subscribeToEvents,
  subscribeToGame,
  subscribeToPresence,
  subscribeToPrivatePlayer,
} from '@/lib/firebase/subscriptions'
import { buildVisibleState, colorForUid, toMoveLog, type MoveLogEntry } from '@/lib/gameView'
import { useConnectionStatus, type ConnectionStatus } from './useConnectionStatus'

export interface ActiveGameView {
  /** The public game document. `null` while the first snapshot is pending. */
  readonly game: GameDoc | null
  /** The caller's private document (their ranks). `null` until setup is submitted. */
  readonly own: PrivatePlayerDoc | null
  /** Both players' presence, keyed by uid. */
  readonly presence: Readonly<Record<string, PresenceDoc>>
  /** The public event log, newest first. */
  readonly events: readonly GameEventDoc[]
  /** True while the snapshots are served from the local cache (socket down). */
  readonly fromCache: boolean
  /** True while a local write has not yet been acknowledged by the server. */
  readonly hasPendingWrites: boolean
  /** ONLINE / RECONNECTING / OFFLINE, derived from device + snapshot state. */
  readonly connection: ConnectionStatus
  /** The colour the caller is playing, or null while they are not seated. */
  readonly ownColor: PlayerColor | null
  readonly opponentUid: string | null
  /** The board the caller is allowed to see. `null` until the game resolves. */
  readonly visibleState: VisibleGameState | null
  /** Human-readable event log, personalised for the caller. */
  readonly moveLog: readonly MoveLogEntry[]
  /** True while the game has not produced its first snapshot yet. */
  readonly loading: boolean
  /** The last Firestore subscription failure, if any. */
  readonly error: Error | null
}

interface Payload {
  readonly key: string
  readonly game: GameDoc | null
  readonly own: PrivatePlayerDoc | null
  readonly presenceList: readonly PresenceDoc[]
  readonly events: readonly GameEventDoc[]
  readonly fromCache: boolean
  readonly hasPendingWrites: boolean
  readonly error: Error | null
}

const EMPTY: Payload = {
  key: '',
  game: null,
  own: null,
  presenceList: [],
  events: [],
  fromCache: false,
  hasPendingWrites: false,
  error: null,
}

export function useActiveGame(gameId: string): ActiveGameView {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const key = `${gameId}::${uid ?? ''}`

  const [payload, setPayload] = useState<Payload>(EMPTY)

  useEffect(() => {
    if (gameId === '') return
    // Captured per effect run. A stale subscription (from a previous game or a
    // previous signed-in user) must never overwrite the current view, so every
    // update is applied only when it matches the key it was created for.
    const myKey = key
    const patch = (update: (prev: Payload) => Payload): void => {
      setPayload((prev) =>
        prev.key === myKey ? update(prev) : { ...update({ ...EMPTY, key: myKey }) },
      )
    }

    const unsubscribe = [
      subscribeToGame(
        gameId,
        (data, meta) => {
          patch((prev) => ({
            ...prev,
            game: data,
            fromCache: meta.fromCache,
            hasPendingWrites: meta.hasPendingWrites,
          }))
        },
        (err) => {
          patch((prev) => ({ ...prev, error: err }))
        },
      ),
    ]

    if (uid !== null) {
      unsubscribe.push(
        subscribeToPrivatePlayer(
          gameId,
          uid,
          (data) => {
            patch((prev) => ({ ...prev, own: data }))
          },
          (err) => {
            patch((prev) => ({ ...prev, error: err }))
          },
        ),
      )
    }

    unsubscribe.push(
      subscribeToPresence(
        gameId,
        (data) => {
          patch((prev) => ({ ...prev, presenceList: data }))
        },
        (err) => {
          patch((prev) => ({ ...prev, error: err }))
        },
      ),
      subscribeToEvents(
        gameId,
        (data) => {
          patch((prev) => ({ ...prev, events: data }))
        },
        (err) => {
          patch((prev) => ({ ...prev, error: err }))
        },
      ),
    )

    return () => {
      for (const off of unsubscribe) off()
    }
  }, [gameId, uid, key])

  // Until a snapshot for the current key arrives, behave as if nothing loaded.
  const current: Payload = payload.key === key ? payload : EMPTY

  const presence = useMemo(() => {
    const byUid: Record<string, PresenceDoc> = {}
    for (const doc of current.presenceList) byUid[doc.uid] = doc
    return byUid
  }, [current.presenceList])

  const ownColor = useMemo(() => {
    if (!current.game) return null
    return colorForUid(current.game, uid)
  }, [current.game, uid])
  const opponentUid = useMemo(() => {
    const game = current.game
    if (!game || uid === null) return null
    return game.redPlayerId === uid ? game.bluePlayerId : game.redPlayerId
  }, [current.game, uid])

  const visibleState = useMemo(() => {
    if (!current.game || ownColor === null) return null
    return buildVisibleState(current.game, current.own, ownColor)
  }, [current.game, current.own, ownColor])

  const moveLog = useMemo(() => {
    if (ownColor === null) return []
    return toMoveLog(current.events, ownColor, current.own?.ranks ?? {})
  }, [current.events, current.own, ownColor])

  const connection = useConnectionStatus(current.fromCache)

  return {
    game: current.game,
    own: current.own,
    presence,
    events: current.events,
    fromCache: current.fromCache,
    hasPendingWrites: current.hasPendingWrites,
    connection,
    ownColor,
    opponentUid,
    visibleState,
    moveLog,
    loading: gameId !== '' && current.game === null && current.error === null,
    error: current.error,
  }
}
