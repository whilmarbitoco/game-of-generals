/**
 * The army setup phase.
 *
 * A distinct URL rather than a mode of the board, so a player who reloads while
 * arranging comes back to the tray rather than to an empty board.
 * `SetupScreen` hands off to the dispatcher itself once the server reports the
 * game has left `SETUP`.
 */
import { createFileRoute } from '@tanstack/react-router'
import { AppShell } from '@/components/layout/AppShell'
import { SetupScreen } from '@/features/game/setup/SetupScreen'

export const Route = createFileRoute('/game/$gameId/setup')({
  component: SetupRoute,
})

function SetupRoute() {
  const { gameId } = Route.useParams()

  return (
    <AppShell>
      <SetupScreen gameId={gameId} />
    </AppShell>
  )
}
