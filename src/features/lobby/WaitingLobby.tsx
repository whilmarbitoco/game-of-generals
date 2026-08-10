/**
 * The pre-match room: the code to share, both seats, and connection state.
 *
 * Rendered while a game is `WAITING`. The host created the game and is seated
 * as RED; the invitee lands here after joining as BLUE. The moment both players
 * are seated the server flips the game to `SETUP`, and this screen hands off to
 * the army-setup route.
 */
import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Check, Copy, Link as LinkIcon, Swords } from 'lucide-react'
import { useAuth } from '@/features/auth/useAuth'
import { useActiveGame } from '@/hooks/useActiveGame'
import { useUserProfile } from '@/lib/queries/useUserProfile'
import { isPeerStale } from '@/hooks/useConnectionStatus'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { Spinner } from '@/components/ui/Spinner'
import { ErrorBanner } from '@/components/ui/ErrorBanner'

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const el = document.createElement('textarea')
      el.value = text
      el.style.position = 'fixed'
      el.style.opacity = '0'
      document.body.appendChild(el)
      el.select()
      document.execCommand('copy')
      document.body.removeChild(el)
      return true
    } catch {
      return false
    }
  }
}

export function WaitingLobby({ gameId }: { gameId: string }) {
  const { game, presence, ownColor, opponentUid, connection, loading, error } =
    useActiveGame(gameId)
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const opponent = useUserProfile(opponentUid)

  // Keep the "opponent went stale" clock honest without a hot loop.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(timer)
  }, [])

  // Both seats are filled: the server moved us to setup. Hand off.
  useEffect(() => {
    if (game?.status === 'SETUP') {
      void navigate({ to: '/game/$gameId/setup', params: { gameId } })
    }
  }, [game?.status, gameId, navigate])

  const [copiedCode, setCopiedCode] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)

  const inviteLink =
    typeof window === 'undefined' ? '' : `${window.location.origin}/play?code=${game?.inviteCode}`

  if (loading) {
    return (
      <div className="grid min-h-[60dvh] place-items-center">
        <Spinner size="lg" label="Loading game room" />
      </div>
    )
  }

  if (game === null) {
    return <ErrorBanner code={error ? 'INTERNAL' : 'GAME_NOT_FOUND'} />
  }

  const code = game.inviteCode

  const seatConnected = (uid: string | null): boolean => {
    if (uid === null) return false
    // We are, by definition, connected — the presence doc may just lag a write.
    if (uid === user?.uid) return true
    return !isPeerStale(presence[uid] ?? null, now)
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header className="text-center">
        <h1 className="font-display text-2xl font-bold uppercase tracking-[0.12em] text-ground-100">
          Game room
        </h1>
        <p className="mt-1 text-sm text-ground-400">
          Share the code or link and wait for your opponent.
        </p>
      </header>

      {error !== null ? <ErrorBanner code="INTERNAL" onDismiss={() => undefined} /> : null}

      <Card tone="raised" padded className="flex flex-col items-center gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ground-400">
          Invite code
        </p>
        <p className="font-mono text-4xl font-bold tracking-[0.35em] text-select">{code}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              void copyText(code).then((ok) => setCopiedCode(ok))
            }}
          >
            {copiedCode ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copiedCode ? 'Copied' : 'Copy code'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={inviteLink === ''}
            onClick={() => {
              void copyText(inviteLink).then((ok) => setCopiedLink(ok))
            }}
          >
            {copiedLink ? <Check aria-hidden="true" /> : <LinkIcon aria-hidden="true" />}
            {copiedLink ? 'Copied' : 'Copy invite link'}
          </Button>
        </div>
      </Card>

      {/* Seats sit side by side from `sm` up; below that two 10rem cards plus
          the swords would overflow a 360px screen, so they stack. */}
      <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row">
        <PlayerSeat
          label="Player 1"
          tone="red"
          name={ownColor === 'RED' ? profile?.displayName ?? 'You' : 'Opponent'}
          connected={seatConnected(game.redPlayerId)}
          self={ownColor === 'RED'}
        />
        <div className="flex items-center justify-center">
          <Swords aria-hidden="true" className="size-5 text-ground-500" />
        </div>
        <PlayerSeat
          label="Player 2"
          tone="blue"
          name={
            game.bluePlayerId === null
              ? 'Waiting for player 2'
              : ownColor === 'BLUE'
                ? profile?.displayName ?? 'You'
                : opponent.profile?.displayName ?? 'Opponent'
          }
          connected={game.bluePlayerId !== null && seatConnected(game.bluePlayerId)}
          self={ownColor === 'BLUE'}
          waiting={game.bluePlayerId === null}
        />
      </div>

      <p className="text-center text-xs text-ground-500">
        Connection: <Badge tone={connection === 'ONLINE' ? 'success' : connection === 'RECONNECTING' ? 'warning' : 'danger'}>{connection}</Badge>
        {' · '}Once your opponent joins, both of you arrange your armies.
      </p>
    </div>
  )
}

interface PlayerSeatProps {
  readonly label: string
  readonly tone: 'red' | 'blue'
  readonly name: string
  readonly connected: boolean
  readonly self: boolean
  readonly waiting?: boolean
}

function PlayerSeat({ label, tone, name, connected, self, waiting = false }: PlayerSeatProps) {
  return (
    <Card tone={tone} padded className="flex min-w-0 flex-1 flex-col items-center gap-2 sm:min-w-40">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ground-400">{label}</p>
      <p className="max-w-full truncate text-base font-semibold text-ground-100">
        {name}
        {self ? <span className="text-ground-400"> (you)</span> : null}
      </p>
      {waiting ? (
        <Badge tone="warning">
          <span className="mr-0.5 inline-block size-2 animate-pulse rounded-full bg-current" />
          Waiting
        </Badge>
      ) : connected ? (
        <Badge tone="success">Connected</Badge>
      ) : (
        <Badge tone="danger">Offline</Badge>
      )}
    </Card>
  )
}
