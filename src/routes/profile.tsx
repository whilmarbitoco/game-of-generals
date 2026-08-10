/**
 * The player's own profile.
 *
 * Stats are written by the server when a game finishes — the security rules let
 * a client update only `displayName` and `photoURL` — so everything numeric on
 * this page is read-only by construction, not by convention.
 */
import { Link, createFileRoute } from '@tanstack/react-router'
import { History as HistoryIcon, Swords, User } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/features/auth/useAuth'

export const Route = createFileRoute('/profile')({
  component: ProfileRoute,
})

function ProfileRoute() {
  return (
    <AppShell>
      <Profile />
    </AppShell>
  )
}

function Profile() {
  const { profile, isGuest, loading } = useAuth()

  if (loading || profile === null) {
    return (
      <div className="grid min-h-[40dvh] place-items-center">
        <Spinner size="lg" label="Loading profile" />
      </div>
    )
  }

  const { wins, losses, draws, played } = profile.stats
  // Decided games only: a draw is neither a win nor a loss to rate against.
  const decided = wins + losses
  const winRate = decided === 0 ? null : Math.round((wins / decided) * 100)

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-5">
      <Card tone="raised" padded className="flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-full border-2 border-ground-700 bg-ground-800">
          {profile.photoURL !== null ? (
            <img
              src={profile.photoURL}
              alt=""
              className="size-full rounded-full object-cover"
            />
          ) : (
            <User aria-hidden="true" className="size-6 text-ground-400" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-xl font-bold text-ground-100">
            {profile.displayName}
          </h1>
          <p className="mt-1 flex items-center gap-2 text-xs text-ground-500">
            {isGuest ? <Badge tone="warning">Guest</Badge> : null}
            <span>
              Joined{' '}
              <time dateTime={new Date(profile.createdAt).toISOString()}>
                {new Date(profile.createdAt).toLocaleDateString()}
              </time>
            </span>
          </p>
        </div>
      </Card>

      {isGuest ? (
        <p className="rounded-md border border-warning/50 bg-warning/10 p-3 text-xs text-warning">
          You're playing as a guest. Guest accounts are tied to this browser — sign in
          with Google to keep your record.
        </p>
      ) : null}

      <Card tone="default" padded>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-ground-400">
          Record
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Played" value={String(played)} />
          <Stat label="Won" value={String(wins)} />
          <Stat label="Lost" value={String(losses)} />
          <Stat label="Drawn" value={String(draws)} />
        </dl>
        <p className="mt-3 text-xs text-ground-500">
          {winRate === null
            ? 'No decided games yet.'
            : `${winRate}% win rate across ${decided} decided ${decided === 1 ? 'game' : 'games'}.`}
        </p>
      </Card>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="primary" block asChild>
          <Link to="/play">
            <Swords aria-hidden="true" /> Play
          </Link>
        </Button>
        <Button variant="secondary" block asChild>
          <Link to="/history">
            <HistoryIcon aria-hidden="true" /> Match history
          </Link>
        </Button>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-ground-800 bg-ground-950 p-3 text-center">
      <dt className="text-[0.625rem] uppercase tracking-[0.14em] text-ground-500">{label}</dt>
      <dd className="mt-0.5 font-mono text-xl font-bold text-ground-100">{value}</dd>
    </div>
  )
}
