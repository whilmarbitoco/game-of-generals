/**
 * The game dispatcher.
 *
 * A game has one URL. Which screen that URL shows is decided by the game's
 * authoritative status, not by how the player got here — so a bookmark, a
 * refresh, a reconnect, and an invite link all land on the right screen with no
 * special cases. `routeForStatus` is the single mapping.
 *
 * This route also owns the presence heartbeat for the whole match: mounted once
 * here, it covers the lobby, setup, the board and the result screen without
 * each of them re-implementing it.
 */
import { Navigate, createFileRoute } from '@tanstack/react-router'
import { AppShell } from '@/components/layout/AppShell'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Spinner } from '@/components/ui/Spinner'
import { GameScreen } from '@/features/game/GameScreen'
import { WaitingLobby } from '@/features/lobby/WaitingLobby'
import { useAuth } from '@/features/auth/useAuth'
import { useActiveGame } from '@/hooks/useActiveGame'
import { usePresence } from '@/hooks/usePresence'
import { routeForStatus } from '@/lib/gameView'

export const Route = createFileRoute('/game/$gameId/')({
  component: GameDispatcher,
})

function GameDispatcher() {
  const { gameId } = Route.useParams()

  return (
    <AppShell>
      <GameRouter gameId={gameId} />
    </AppShell>
  )
}

function GameRouter({ gameId }: { gameId: string }) {
  const { user } = useAuth()
  const { game, ownColor, loading, error } = useActiveGame(gameId)

  // One heartbeat for the entire match, at the top of the game subtree.
  usePresence(gameId, user?.uid ?? null)

  if (loading) {
    return (
      <div className="grid min-h-[60dvh] place-items-center">
        <Spinner size="lg" label="Loading game" />
      </div>
    )
  }

  // A permission error here is the security rules doing their job: a
  // non-participant cannot read the game at all.
  if (error !== null) {
    return <ErrorBanner code="NOT_A_PARTICIPANT" />
  }

  if (game === null) {
    return <ErrorBanner code="GAME_NOT_FOUND" />
  }

  // Seated players only. A game with an open seat is still joinable by code,
  // but the room itself is not a spectator surface.
  if (ownColor === null && game.status !== 'WAITING') {
    return <ErrorBanner code="NOT_A_PARTICIPANT" />
  }

  switch (routeForStatus(game.status)) {
    case 'lobby':
      return <WaitingLobby gameId={gameId} />
    case 'setup':
      return <Navigate to="/game/$gameId/setup" params={{ gameId }} replace />
    case 'play':
      return <GameScreen gameId={gameId} />
    case 'result':
      return <Navigate to="/game/$gameId/result" params={{ gameId }} replace />
  }
}
