/**
 * The active match.
 *
 * This screen contains NO game rules. It reads authoritative state from
 * `useActiveGame`, asks the engine which destinations to highlight, and posts
 * intents through `useGameActions`. Whether a move is legal, who wins a
 * challenge, and when the game ends are all decided server-side; if this
 * component and the server ever disagree, the server is right and the next
 * snapshot corrects the board.
 *
 * Local state is strictly transient: which piece is selected, and whether the
 * surrender dialog is open. Everything else is derived from the subscription,
 * which is what makes a refresh mid-game indistinguishable from never having
 * left.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Flag, Radio, Swords } from 'lucide-react'
import { getVisibleLegalMoves } from '@/game/movement'
import { positionsEqual } from '@/game/board'
import { MAX_TURNS, OPPONENT, RANK_LABEL } from '@/game/constants'
import type { PieceId, PlayerColor, Position } from '@/game/types'
import { useAuth } from '@/features/auth/useAuth'
import { useActiveGame } from '@/hooks/useActiveGame'
import { useGameActions } from '@/hooks/useGameActions'
import { isPeerStale, type ConnectionStatus } from '@/hooks/useConnectionStatus'
import { useUserProfile } from '@/lib/queries/useUserProfile'
import type { MoveLogEntry } from '@/lib/gameView'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Spinner } from '@/components/ui/Spinner'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog'
import { cn } from '@/utils/cn'
import { Board, type BoardLastMove } from './Board'

export interface GameScreenProps {
  readonly gameId: string
}

export function GameScreen({ gameId }: GameScreenProps) {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const {
    game,
    presence,
    events,
    moveLog,
    ownColor,
    opponentUid,
    visibleState,
    connection,
    loading,
    error,
  } = useActiveGame(gameId)
  const { makeMove, surrender, pending, error: actionError, clearError } = useGameActions()
  const opponent = useUserProfile(opponentUid)

  /**
   * The selection is stamped with the turn it was made on.
   *
   * A selection only means anything within the turn it was made — the piece may
   * have been taken in a challenge by the time the next snapshot lands. Tying
   * the two together in one piece of state makes a stale selection unrepresentable,
   * rather than something an effect has to race to clear.
   */
  const [selection, setSelection] = useState<{
    readonly turn: number
    readonly pieceId: PieceId | null
  }>({ turn: 0, pieceId: null })
  const [confirmSurrender, setConfirmSurrender] = useState(false)

  // A ticking clock so "opponent went quiet" becomes true on its own, without
  // waiting for an unrelated snapshot to re-render the screen.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(timer)
  }, [])

  // The game ended (a challenge, a flag run, or the opponent surrendering).
  // The result screen owns that state; hand off rather than re-rendering it.
  useEffect(() => {
    if (game?.status === 'FINISHED') {
      void navigate({ to: '/game/$gameId/result', params: { gameId } })
    }
  }, [game?.status, gameId, navigate])

  const turnNumber = game?.turnNumber ?? 0
  const selectedPieceId = selection.turn === turnNumber ? selection.pieceId : null

  const isMyTurn = ownColor !== null && game?.turn === ownColor
  const isSubmitting = pending === 'makeMove'

  const legalMoves = useMemo(() => {
    if (visibleState === null || selectedPieceId === null) return []
    return getVisibleLegalMoves(visibleState, selectedPieceId)
  }, [visibleState, selectedPieceId])

  /**
   * Where the last move landed, recovered from the public event log rather than
   * from a local variable. A player who reloads mid-game still sees the
   * opponent's last move highlighted, and both players see the same thing.
   */
  const lastMove: BoardLastMove | null = useMemo(() => {
    const recent = events.find(
      (event) => event.type === 'MOVE' || event.type === 'CHALLENGE',
    )
    if (!recent || recent.from === null || recent.to === null) return null
    return { from: recent.from, to: recent.to }
  }, [events])

  const selectedPiece = useMemo(() => {
    if (visibleState === null || selectedPieceId === null) return null
    return visibleState.pieces.find((piece) => piece.id === selectedPieceId) ?? null
  }, [visibleState, selectedPieceId])

  const clearSelection = useCallback(() => {
    setSelection((current) => ({ turn: current.turn, pieceId: null }))
  }, [])

  const onSelectPiece = useCallback(
    (id: PieceId) => {
      setSelection((current) => {
        const active = current.turn === turnNumber ? current.pieceId : null
        return { turn: turnNumber, pieceId: active === id ? null : id }
      })
    },
    [turnNumber],
  )

  const onMoveTo = useCallback(
    (to: Position) => {
      if (game === null || selectedPiece === null || !isMyTurn || isSubmitting) return
      // Re-check against the same engine function that drew the highlight, so a
      // stray click during a snapshot update cannot post a move the player
      // never saw offered.
      if (!legalMoves.some((position) => positionsEqual(position, to))) return

      const from = selectedPiece.position
      const pieceId = selectedPiece.id
      clearSelection()

      void makeMove(gameId, pieceId, from, to, game.turnNumber).catch(() => {
        // Surfaced through `actionError`; the board is already correct because
        // it was never optimistically updated.
      })
    },
    [game, selectedPiece, isMyTurn, isSubmitting, legalMoves, makeMove, gameId, clearSelection],
  )

  const onSurrender = useCallback(() => {
    setConfirmSurrender(false)
    void surrender(gameId).catch(() => {
      /* Surfaced through `actionError`. */
    })
  }, [surrender, gameId])

  // ---------------------------------------------------------------- guards --

  if (loading) {
    return (
      <div className="grid min-h-[60dvh] place-items-center">
        <Spinner size="lg" label="Loading the match" />
      </div>
    )
  }

  if (game === null) {
    return <ErrorBanner code={error !== null ? 'INTERNAL' : 'GAME_NOT_FOUND'} />
  }

  if (ownColor === null || visibleState === null) {
    return <ErrorBanner code="NOT_A_PARTICIPANT" />
  }

  const enemyColor = OPPONENT[ownColor]
  const opponentConnected =
    opponentUid !== null && !isPeerStale(presence[opponentUid] ?? null, now)
  const flagRun = visibleState.pendingFlagRun

  // The board is live only when every precondition holds. Each one is a real
  // way a click could otherwise become a wasted round-trip or a double move.
  const interactive =
    isMyTurn && !isSubmitting && connection !== 'OFFLINE' && game.status === 'PLAYING'

  return (
    <div className="flex w-full flex-col gap-2 sm:gap-3">
      {/* ------------------------------------------------------- top bar -- */}
      <div className="flex items-stretch gap-1.5 sm:gap-2">
        <PlayerPlate
          color={ownColor}
          name={profile?.displayName ?? 'You'}
          isSelf
          isTurn={isMyTurn}
          connected
        />
        <TurnPlate
          isMyTurn={isMyTurn}
          turnNumber={game.turnNumber}
          connection={connection}
          isSubmitting={isSubmitting}
        />
        <PlayerPlate
          color={enemyColor}
          name={opponent.profile?.displayName ?? 'Opponent'}
          isSelf={false}
          isTurn={!isMyTurn}
          connected={opponentConnected}
        />
      </div>

      {actionError !== null ? (
        <ErrorBanner code={actionError} onDismiss={clearError} />
      ) : null}

      {/* A declared flag run is public by rule, and it is the single most
          consequential thing that can be on the board. Say so loudly. */}
      {flagRun !== null ? (
        <div
          role="status"
          className={cn(
            'flex items-center gap-2 rounded-md border px-3 py-2 text-sm',
            flagRun.color === ownColor
              ? 'border-success/60 bg-success/15 text-success'
              : 'border-danger/70 bg-danger-soft/40 text-ground-100',
          )}
        >
          <Flag aria-hidden="true" className="size-4 shrink-0" />
          <span>
            {flagRun.color === ownColor
              ? 'Your flag reached the far side. Survive this turn and you win.'
              : 'The enemy flag reached your back row. Challenge it this turn or lose.'}
          </span>
        </div>
      ) : null}

      {/* --------------------------------------------------------- board -- */}
      <Board
        state={visibleState}
        selectedPieceId={selectedPieceId}
        legalMoves={legalMoves}
        lastMove={lastMove}
        interactive={interactive}
        onSelectPiece={onSelectPiece}
        onMoveTo={onMoveTo}
        onClearSelection={clearSelection}
      />

      {/* ------------------------------------------------------ bottom -- */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-ground-800 bg-ground-900 px-2.5 py-2 sm:px-3">
        <span className="text-[0.625rem] uppercase tracking-[0.14em] text-ground-500 sm:text-xs">
          Selected
        </span>
        <span className="font-mono text-xs font-bold text-ground-100 sm:text-sm">
          {selectedPiece === null
            ? '—'
            : selectedPiece.rank === null
              ? 'Unknown'
              : RANK_LABEL[selectedPiece.rank]}
        </span>
        {selectedPiece !== null ? (
          <Badge tone="select" size="sm">
            {legalMoves.length} {legalMoves.length === 1 ? 'move' : 'moves'}
          </Badge>
        ) : null}

        <Button
          variant="danger"
          size="sm"
          className="ml-auto"
          disabled={pending !== null}
          onClick={() => setConfirmSurrender(true)}
        >
          <Flag aria-hidden="true" />
          Surrender
        </Button>
      </div>

      <MoveLog entries={moveLog} />

      <p className="text-center text-xs text-ground-500">
        Turn {game.turnNumber} of {MAX_TURNS} · Tap one of your pieces, then a highlighted
        square. Challenges are resolved by the server — no rank is ever announced.
      </p>

      {/* ---------------------------------------------------- surrender -- */}
      <Dialog open={confirmSurrender} onOpenChange={setConfirmSurrender}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Surrender?</DialogTitle>
            <DialogDescription>You will lose this match.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-sm text-ground-300">
              Your opponent is awarded the win immediately. This cannot be undone, but
              you can start a rematch afterwards.
            </p>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirmSurrender(false)}>
              Cancel
            </Button>
            <Button variant="danger" disabled={pending !== null} onClick={onSurrender}>
              {pending === 'surrender' ? <Spinner size="sm" label={null} /> : null}
              Surrender
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* -------------------------------------------------------------- top bar -- */

interface PlayerPlateProps {
  readonly color: PlayerColor
  readonly name: string
  readonly isSelf: boolean
  readonly isTurn: boolean
  readonly connected: boolean
}

/**
 * A seat. Whose turn it is is carried by a border, a label AND a dot, never by
 * colour alone — the two armies are red and blue, so colour is already spoken
 * for.
 */
function PlayerPlate({ color, name, isSelf, isTurn, connected }: PlayerPlateProps) {
  const isRed = color === 'RED'
  return (
    <Card
      tone={isRed ? 'red' : 'blue'}
      className={cn(
        'flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-2 py-1.5 sm:gap-1 sm:px-2.5 sm:py-2',
        isTurn ? 'ring-2 ring-select' : 'opacity-80',
      )}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          aria-hidden="true"
          className={cn(
            'size-2.5 shrink-0 border-2 sm:size-3',
            // The same shape language the tokens use.
            isRed
              ? 'rounded-sm border-army-red-ink/40 bg-army-red'
              : 'rounded-full border-army-blue-ink/40 bg-army-blue',
          )}
        />
        <span className="truncate text-[0.6875rem] font-semibold text-ground-100 sm:text-sm">
          {name}
          {/* "(you)" is the first thing to go when space is tight — the seat is
              already marked by the ring and by side. */}
          {isSelf ? <span className="hidden text-ground-400 sm:inline"> (you)</span> : null}
        </span>
      </div>
      <div className="flex min-w-0 items-center gap-1">
        <span className="text-[0.625rem] uppercase tracking-[0.12em] text-ground-400">
          {isRed ? 'Red' : 'Blue'}
        </span>
        {!connected ? (
          <Badge tone="warning" size="sm">
            Away
          </Badge>
        ) : null}
      </div>
    </Card>
  )
}

interface TurnPlateProps {
  readonly isMyTurn: boolean
  readonly turnNumber: number
  readonly connection: ConnectionStatus
  readonly isSubmitting: boolean
}

function TurnPlate({ isMyTurn, turnNumber, connection, isSubmitting }: TurnPlateProps) {
  return (
    <div className="flex w-16 shrink-0 flex-col items-center justify-center gap-0.5 px-0.5 sm:w-auto sm:gap-1 sm:px-1">
      {/* `role="status"` so a screen reader hears the turn change without the
          player having to go looking for it. */}
      <p
        role="status"
        className={cn(
          'text-center text-[0.625rem] font-bold uppercase leading-tight tracking-[0.12em] sm:text-xs',
          isMyTurn ? 'text-select' : 'text-ground-400',
        )}
      >
        {isSubmitting ? 'Sending…' : isMyTurn ? 'Your turn' : 'Their turn'}
      </p>
      <Swords aria-hidden="true" className="size-4 text-ground-600" />
      <span className="font-mono text-[0.625rem] tabular-nums text-ground-500">
        T{turnNumber}
      </span>
      <span
        title={`Connection: ${connection}`}
        className="flex items-center gap-1 text-[0.625rem] text-ground-500"
      >
        <Radio
          aria-hidden="true"
          className={cn(
            'size-3',
            connection === 'ONLINE'
              ? 'text-success'
              : connection === 'RECONNECTING'
                ? 'animate-pulse text-warning'
                : 'text-danger',
          )}
        />
        <span className="sr-only">Connection status: </span>
        {connection === 'ONLINE' ? '' : connection === 'RECONNECTING' ? 'Reconnecting' : 'Offline'}
      </span>
    </div>
  )
}

/* ------------------------------------------------------------- move log -- */

/**
 * Tones are relative to the reader ("you" vs "opponent"), not to an army, so
 * they deliberately do not reuse the red/blue palette. Each line already names
 * who acted; the colour is only emphasis.
 */
const LOG_TONE: Readonly<Record<MoveLogEntry['tone'], string>> = {
  neutral: 'text-ground-500',
  friendly: 'text-select',
  hostile: 'text-ground-300',
  alert: 'text-warning',
}

function MoveLog({ entries }: { entries: readonly MoveLogEntry[] }) {
  if (entries.length === 0) return null

  return (
    <section
      aria-label="Move log"
      className="rounded-lg border border-ground-800 bg-ground-950 p-2"
    >
      {/* Newest first, so the interesting end needs no scrolling. */}
      <ol className="flex max-h-28 flex-col gap-0.5 overflow-y-auto overscroll-contain text-xs">
        {entries.map((entry) => (
          <li key={entry.id} className="flex gap-2">
            <span className="w-8 shrink-0 text-right font-mono tabular-nums text-ground-600">
              {entry.turnNumber}
            </span>
            <span className={LOG_TONE[entry.tone]}>{entry.text}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
