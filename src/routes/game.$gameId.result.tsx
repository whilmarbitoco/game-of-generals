/**
 * The end-of-match result.
 *
 * Its own URL so it can be linked to and revisited after the fact — a finished
 * game is a permanent record, not a modal over the board.
 */
import { createFileRoute } from '@tanstack/react-router'
import { AppShell } from '@/components/layout/AppShell'
import { ResultScreen } from '@/features/game/ResultScreen'

export const Route = createFileRoute('/game/$gameId/result')({
  component: ResultRoute,
})

function ResultRoute() {
  const { gameId } = Route.useParams()

  return (
    <AppShell>
      <ResultScreen gameId={gameId} />
    </AppShell>
  )
}
