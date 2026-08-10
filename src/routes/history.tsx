/**
 * Match history.
 *
 * A finished game never changes, so this reads once through TanStack Query
 * rather than holding a live listener open (§19, §42).
 */
import { Link, createFileRoute } from '@tanstack/react-router'
import { History as HistoryIcon, Swords } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/features/auth/useAuth'
import { useGameHistory, type HistoryEntry } from '@/lib/queries/useGameHistory'

export const Route = createFileRoute('/history')({
  component: HistoryRoute,
})

function HistoryRoute() {
  return (
    <AppShell>
      <MatchHistory />
    </AppShell>
  )
}

function MatchHistory() {
  const { user } = useAuth()
  const { entries, loading, error } = useGameHistory(user?.uid ?? null)

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <header className="text-center">
        <h1 className="font-display text-2xl font-bold uppercase tracking-[0.12em] text-ground-100">
          Match history
        </h1>
        <p className="mt-1 text-sm text-ground-400">Your last {entries.length || ''} games.</p>
      </header>

      {error !== null ? <ErrorBanner code="INTERNAL" /> : null}

      {loading ? (
        <div className="grid min-h-40 place-items-center">
          <Spinner size="lg" label="Loading history" />
        </div>
      ) : entries.length === 0 ? (
        <Card tone="quiet" padded className="flex flex-col items-center gap-3 py-10 text-center">
          <HistoryIcon aria-hidden="true" className="size-8 text-ground-600" />
          <p className="text-sm text-ground-400">
            You haven't finished a match yet. Play one and it will show up here.
          </p>
          <Button variant="primary" asChild>
            <Link to="/play">
              <Swords aria-hidden="true" /> Play a game
            </Link>
          </Button>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {entries.map((entry) => (
            <li key={entry.game.id}>
              <HistoryRow entry={entry} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const OUTCOME_LABEL: Readonly<Record<HistoryEntry['outcome'], string>> = {
  WIN: 'Won',
  LOSS: 'Lost',
  DRAW: 'Draw',
  UNFINISHED: 'In progress',
}

const OUTCOME_TONE = {
  WIN: 'success',
  LOSS: 'danger',
  DRAW: 'neutral',
  UNFINISHED: 'warning',
} as const

function HistoryRow({ entry }: { entry: HistoryEntry }) {
  const { game, color, outcome } = entry
  const when = new Date(game.finishedAt ?? game.createdAt)

  return (
    <Card tone="raised" className="flex items-center gap-3 p-3">
      <Badge tone={OUTCOME_TONE[outcome]}>{OUTCOME_LABEL[outcome]}</Badge>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-ground-200">
          Played {color === 'RED' ? 'Red' : 'Blue'} · {game.turnNumber} turns
        </p>
        <p className="text-xs text-ground-500">
          <time dateTime={when.toISOString()}>{when.toLocaleDateString()}</time>
          {game.winReason !== null ? ` · ${humanizeReason(game.winReason)}` : null}
        </p>
      </div>

      <Button variant="ghost" size="sm" asChild>
        <Link
          to={game.status === 'FINISHED' ? '/game/$gameId/result' : '/game/$gameId'}
          params={{ gameId: game.id }}
        >
          View
        </Link>
      </Button>
    </Card>
  )
}

/** `FLAG_CAPTURED` -> `Flag captured`. Stored reasons are enum-shaped strings. */
function humanizeReason(reason: string): string {
  const words = reason.toLowerCase().replaceAll('_', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}
