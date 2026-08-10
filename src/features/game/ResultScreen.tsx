/**
 * The end-of-match screen.
 *
 * The outcome is read from the finished game document, never computed here —
 * the server decided it, wrote it once, and it does not change again.
 *
 * REMATCH: `requestRematch` creates a brand-new game rather than reopening this
 * one, so the finished match stays intact as a record. Both players may press
 * the button at nearly the same moment; the server lets exactly one of them
 * create the game and rejects the other with `REMATCH_ALREADY_CREATED`. This
 * screen does not treat that as an error — it watches `game.rematchGameId` on
 * the live subscription and offers to join whichever game got made.
 */
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Flag, Handshake, House, RotateCcw, Skull, Trophy } from 'lucide-react'
import type { VictoryResult, WinReason } from '@/game/types'
import { useActiveGame } from '@/hooks/useActiveGame'
import { useGameActions } from '@/hooks/useGameActions'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/utils/cn'

/** Why the game ended, phrased for the player who is reading it. */
const WIN_REASON_TEXT: Readonly<Record<WinReason, { won: string; lost: string }>> = {
  FLAG_CAPTURED: {
    won: 'You captured the enemy flag.',
    lost: 'Your flag was captured.',
  },
  FLAG_REACHED_HOME: {
    won: 'Your flag crossed the board and survived.',
    lost: 'The enemy flag crossed the board and survived.',
  },
  SURRENDER: {
    won: 'Your opponent surrendered.',
    lost: 'You surrendered.',
  },
  OPPONENT_HAS_NO_MOVES: {
    won: 'Your opponent had no legal move left.',
    lost: 'You had no legal move left.',
  },
}

type Outcome = 'WIN' | 'LOSS' | 'DRAW'

function outcomeFor(result: VictoryResult, viewer: 'RED' | 'BLUE'): Outcome {
  if (result.outcome === 'DRAW') return 'DRAW'
  return result.winner === viewer ? 'WIN' : 'LOSS'
}

export interface ResultScreenProps {
  readonly gameId: string
}

export function ResultScreen({ gameId }: ResultScreenProps) {
  const navigate = useNavigate()
  const { game, visibleState, ownColor, loading, error } = useActiveGame(gameId)
  const { requestRematch, pending, error: actionError, clearError } = useGameActions()

  // Set once the player has opted in, so the screen follows the rematch through
  // whether this client created it or the opponent did.
  const [following, setFollowing] = useState(false)
  const rematchGameId = game?.rematchGameId ?? null

  useEffect(() => {
    if (following && rematchGameId !== null) {
      void navigate({ to: '/game/$gameId', params: { gameId: rematchGameId } })
    }
  }, [following, rematchGameId, navigate])

  const onRematch = useCallback(() => {
    setFollowing(true)
    void requestRematch(gameId).catch(() => {
      // A lost race is not a failure: the opponent's rematch arrives on the
      // subscription and the effect above navigates to it. Any other code is
      // shown by the banner, and `following` simply never resolves.
      clearError()
    })
  }, [requestRematch, gameId, clearError])

  if (loading) {
    return (
      <div className="grid min-h-[60dvh] place-items-center">
        <Spinner size="lg" label="Loading the result" />
      </div>
    )
  }

  if (game === null) {
    return <ErrorBanner code={error !== null ? 'INTERNAL' : 'GAME_NOT_FOUND'} />
  }

  if (ownColor === null) {
    return <ErrorBanner code="NOT_A_PARTICIPANT" />
  }

  // A game that has not finished has no result to show; the dispatcher will
  // send the player wherever they actually belong.
  const result = visibleState?.result ?? null
  if (game.status !== 'FINISHED' || result === null) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-10 text-center">
        <h1 className="font-display text-xl font-bold uppercase tracking-[0.12em] text-ground-100">
          This match is still running
        </h1>
        <Button variant="primary" asChild>
          <Link to="/game/$gameId" params={{ gameId }}>
            Back to the board
          </Link>
        </Button>
      </div>
    )
  }

  const outcome = outcomeFor(result, ownColor)
  const isRematchPending = pending === 'requestRematch' || (following && rematchGameId === null)

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col items-center gap-6 py-4">
      <OutcomeBanner outcome={outcome} />

      <p className="text-center text-sm text-ground-300">
        {result.outcome === 'DRAW'
          ? `Neither flag fell within ${game.turnNumber} turns, so the match is a draw.`
          : WIN_REASON_TEXT[result.reason][outcome === 'WIN' ? 'won' : 'lost']}
      </p>

      {actionError !== null ? (
        <ErrorBanner className="w-full" code={actionError} onDismiss={clearError} />
      ) : null}

      <Card tone="quiet" padded className="flex w-full justify-around gap-4 text-center">
        <Stat label="Turns" value={String(game.turnNumber)} />
        <Stat label="You played" value={ownColor === 'RED' ? 'Red' : 'Blue'} />
        <Stat
          label="Result"
          value={outcome === 'WIN' ? 'Victory' : outcome === 'LOSS' ? 'Defeat' : 'Draw'}
        />
      </Card>

      <div className="flex w-full flex-col gap-2 sm:flex-row">
        <Button
          variant="primary"
          size="lg"
          block
          disabled={isRematchPending}
          onClick={onRematch}
        >
          {isRematchPending ? (
            <Spinner size="sm" label={null} />
          ) : (
            <RotateCcw aria-hidden="true" />
          )}
          {rematchGameId !== null && !following ? 'Join rematch' : 'Rematch'}
        </Button>
        <Button variant="secondary" size="lg" block asChild>
          <Link to="/">
            <House aria-hidden="true" />
            Return to menu
          </Link>
        </Button>
      </div>

      {rematchGameId !== null && !following ? (
        <p className="text-center text-xs text-ground-500">
          Your opponent already started a rematch — colours are swapped.
        </p>
      ) : (
        <p className="text-center text-xs text-ground-500">
          A rematch starts a new game with the colours swapped. This one is kept as a
          record.
        </p>
      )}
    </div>
  )
}

/**
 * The headline.
 *
 * Outcome is carried by an icon, a word, and a border weight — never by colour
 * alone, so it reads the same in greyscale (§32).
 */
function OutcomeBanner({ outcome }: { outcome: Outcome }) {
  const config = {
    WIN: { icon: Trophy, word: 'You win', tone: 'border-success/70 bg-success/15 text-success' },
    LOSS: { icon: Skull, word: 'You lose', tone: 'border-danger/70 bg-danger-soft/40 text-ground-100' },
    DRAW: { icon: Handshake, word: 'Draw', tone: 'border-ground-700 bg-ground-850 text-ground-200' },
  }[outcome]
  const Icon = config.icon

  return (
    <div
      role="status"
      className={cn(
        'flex w-full flex-col items-center gap-2 rounded-xl border-2 px-6 py-8',
        config.tone,
      )}
    >
      <Icon aria-hidden="true" className="size-10" />
      <h1 className="font-display text-3xl font-black uppercase tracking-[0.1em]">
        {config.word}
      </h1>
      <Badge tone={outcome === 'WIN' ? 'success' : outcome === 'LOSS' ? 'danger' : 'neutral'}>
        <Flag aria-hidden="true" />
        Match complete
      </Badge>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[0.625rem] uppercase tracking-[0.14em] text-ground-500">
        {label}
      </span>
      <span className="font-mono text-lg font-bold text-ground-100">{value}</span>
    </div>
  )
}
