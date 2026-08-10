/**
 * The army setup screen.
 *
 * This is the one screen where the client holds the full composition of the
 * player's own army — the ranks are the player's own, so there is nothing to
 * hide. The model is deliberately two pieces of state:
 *
 *   - `placed`: position-key -> rank, the pieces sitting on the board
 *   - a `brush`: the tray rank currently "in hand"
 *
 * The tray is the authority on how many of each rank exist. Because a piece
 * can only ever come out of the tray and go back into it, the composition is
 * correct by construction; `validateSetup` (the same function the server runs)
 * is still called before enabling Ready so the client can never present an
 * army the server would reject.
 *
 * The server is the source of truth for "ready". Once `own.ready` flips true
 * this screen locks and waits; when both players are ready the game moves to
 * PLAYING and the dispatcher route takes over.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Check, RefreshCw, Shuffle } from 'lucide-react'
import { createDefaultSetup, createRandomSetup, validateSetup } from '@/game/setup'
import { ARMY_COMPOSITION, ARMY_SIZE } from '@/game/constants'
import { positionKey } from '@/game/board'
import type { PieceRank, Position } from '@/game/types'
import { useActiveGame } from '@/hooks/useActiveGame'
import { useGameActions } from '@/hooks/useGameActions'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Spinner } from '@/components/ui/Spinner'
import { PieceTray, TRAY_ORDER } from './PieceTray'
import { SetupBoard } from './SetupBoard'

function placementsOf(
  setup: ReturnType<typeof createDefaultSetup>,
): Record<string, PieceRank> {
  const placed: Record<string, PieceRank> = {}
  for (const placement of setup.placements) {
    placed[positionKey(placement.position)] = placement.rank
  }
  return placed
}

function positionFromKey(key: string): Position {
  // `placed` is only ever keyed by `positionKey`, so this always parses. The
  // explicit fallback keeps the function total rather than asserting.
  const [row, col] = key.split(',')
  return { row: Number(row ?? 0), col: Number(col ?? 0) }
}

function placementsOfState(placed: Readonly<Record<string, PieceRank>>): readonly {
  rank: PieceRank
  position: Position
}[] {
  return Object.entries(placed).map(([key, rank]) => ({
    rank,
    position: positionFromKey(key),
  }))
}

interface SetupScreenProps {
  readonly gameId: string
}

export function SetupScreen({ gameId }: SetupScreenProps) {
  const navigate = useNavigate()
  const { game, own, ownColor, loading, error } = useActiveGame(gameId)
  const { submitSetup, pending, error: actionError, clearError } = useGameActions()

  const color = ownColor

  /**
   * The arrangement, or `null` while the player has not touched it yet.
   *
   * Colour is not known on the first render — it arrives with the first
   * snapshot — so the starting arrangement has to be produced at some point
   * after mount. Deriving it here, rather than writing it from an effect,
   * means there is never a frame showing an empty board and never a race
   * between the prefill and the player's first tap.
   */
  const [draft, setDraft] = useState<Record<string, PieceRank> | null>(null)
  const placed = useMemo(
    () => draft ?? (color === null ? {} : placementsOf(createDefaultSetup(color))),
    [draft, color],
  )


  const [brush, setBrush] = useState<PieceRank | null>(null)

  const ready = own?.ready === true
  const editable = color !== null && !ready && pending === null

  // Hand off to the dispatcher as soon as the game leaves setup.
  useEffect(() => {
    if (game !== null && game.status !== 'SETUP') {
      void navigate({ to: '/game/$gameId', params: { gameId } })
    }
  }, [game, gameId, navigate])

  const trayCounts = useMemo(() => {
    const used: Partial<Record<PieceRank, number>> = {}
    for (const rank of Object.values(placed)) used[rank] = (used[rank] ?? 0) + 1
    const counts = {} as Record<PieceRank, number>
    for (const rank of TRAY_ORDER) counts[rank] = ARMY_COMPOSITION[rank] - (used[rank] ?? 0)
    return counts
  }, [placed])

  const placedCount = Object.keys(placed).length

  const validation = useMemo(() => {
    if (color === null) return null
    return validateSetup({ color, placements: placementsOfState(placed) })
  }, [placed, color])

  const canReady = validation?.valid === true && pending === null

  const placeAt = useCallback(
    (position: Position) => {
      if (!editable) return
      const key = positionKey(position)
      const oldRank = placed[key] ?? null

      if (brush === null) {
        // Tap a placed piece: pick it back up to the tray.
        if (oldRank === null) return
        const next = { ...placed }
        delete next[key]
        setDraft(next)
        return
      }

      // Place (or replace) the brush rank here; whatever was here goes back.
      const next = { ...placed }
      delete next[key]
      next[key] = brush
      setDraft(next)

      // Stop painting once the tray runs dry of the brush rank.
      const remaining = ARMY_COMPOSITION[brush] - Object.values(next).filter((r) => r === brush).length
      if (remaining <= 0) setBrush(null)
    },
    [editable, brush, placed],
  )

  const pickTrayRank = useCallback(
    (rank: PieceRank) => {
      if (!editable || trayCounts[rank] <= 0) return
      setBrush((current) => (current === rank ? null : rank))
    },
    [editable, trayCounts],
  )

  const reset = useCallback(() => {
    if (color === null || !editable) return
    setBrush(null)
    setDraft(placementsOf(createDefaultSetup(color)))
  }, [color, editable])

  const randomize = useCallback(() => {
    if (color === null || !editable) return
    setBrush(null)
    setDraft(placementsOf(createRandomSetup(color, Math.random)))
  }, [color, editable])

  const onReady = useCallback(async () => {
    if (color === null || !canReady) return
    try {
      await submitSetup(gameId, placementsOfState(placed))
      // `own.ready` flips true via the subscription; the screen locks and waits.
    } catch {
      // The failure surfaces through useGameActions().error.
    }
  }, [color, canReady, placed, gameId, submitSetup])

  // ------------------------------------------------------------- guards --

  if (loading) {
    return (
      <div className="grid min-h-[60dvh] place-items-center">
        <Spinner size="lg" label="Loading setup" />
      </div>
    )
  }

  if (error !== null) {
    return <ErrorBanner code="INTERNAL" />
  }

  if (game === null) {
    return <ErrorBanner code="GAME_NOT_FOUND" />
  }

  if (game.status === 'WAITING') {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-10 text-center">
        <h1 className="font-display text-xl font-bold uppercase tracking-[0.12em] text-ground-100">
          The room is still open
        </h1>
        <p className="text-sm text-ground-400">Your opponent hasn't joined yet.</p>
        <Button variant="primary" asChild>
          <Link to="/game/$gameId" params={{ gameId }}>
            <ArrowLeft aria-hidden="true" /> Back to the room
          </Link>
        </Button>
      </div>
    )
  }

  if (color === null) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-10 text-center">
        <h1 className="font-display text-xl font-bold uppercase tracking-[0.12em] text-ground-100">
          You're not seated
        </h1>
        <p className="text-sm text-ground-400">This game has no seat for you.</p>
        <Button variant="secondary" asChild>
          <Link to="/">
            <ArrowLeft aria-hidden="true" /> Back to the menu
          </Link>
        </Button>
      </div>
    )
  }

  // ------------------------------------------------------------ layout --

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6">
      <header className="flex w-full flex-col gap-2 text-center">
        <h1 className="font-display text-2xl font-bold uppercase tracking-[0.12em] text-ground-100">
          Arrange your army
        </h1>
        <p className="text-sm text-ground-400">
          {ready
            ? 'You are ready. Waiting for your opponent to finish arranging…'
            : `Place all ${ARMY_SIZE} pieces in your ${color === 'RED' ? 'red' : 'blue'} setup zone — the three rows nearest you.`}
        </p>
      </header>

      {actionError !== null ? (
        <ErrorBanner className="w-full" code={actionError} onDismiss={clearError} />
      ) : null}

      <div className="flex w-full items-center justify-between gap-2">
        <Badge tone={color === 'RED' ? 'red' : 'blue'}>
          {color === 'RED' ? 'Red' : 'Blue'} player
        </Badge>
        <Badge tone={placedCount === ARMY_SIZE ? 'success' : 'neutral'}>
          {placedCount} / {ARMY_SIZE} placed
        </Badge>
      </div>

      <SetupBoard
        viewer={color}
        placed={placed}
        interactive={editable}
        brush={brush}
        onPlace={placeAt}
      />

      <PieceTray
        color={color}
        counts={trayCounts}
        brush={brush}
        interactive={editable}
        onPick={pickTrayRank}
      />

      <div className="flex w-full max-w-md flex-wrap items-center justify-center gap-2">
        <Button variant="ghost" size="sm" disabled={!editable} onClick={reset}>
          <RefreshCw aria-hidden="true" /> Reset
        </Button>
        <Button variant="ghost" size="sm" disabled={!editable} onClick={randomize}>
          <Shuffle aria-hidden="true" /> Randomize
        </Button>
        <Button
          variant="primary"
          size="md"
          disabled={!canReady}
          onClick={() => void onReady()}
          className="ml-auto"
        >
          {pending === 'submitSetup' ? (
            <Spinner size="sm" label={null} />
          ) : (
            <Check aria-hidden="true" />
          )}
          Ready
        </Button>
      </div>

      <p className="text-center text-xs text-ground-500">
        Tap a piece in the tray, then a square to place it. Tap a placed piece to
        pick it back up. Once you mark yourself ready, the army is locked.
      </p>
    </div>
  )
}
