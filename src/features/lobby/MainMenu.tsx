/**
 * The main menu: the first screen after sign-in.
 *
 * A game lobby, not a dashboard — one primary action (play) and the secondary
 * places a player can go. Every navigation target is a TanStack Router link so
 * the whole menu works without JavaScript-heavy state.
 */
import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, History, Play, ShieldQuestion, Swords, User, Users } from 'lucide-react'
import { useAuth } from '@/features/auth/useAuth'
import { linkGuestToGoogle } from '@/features/auth/authActions'
import { isSerializedAppError } from '@/lib/contracts'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Spinner } from '@/components/ui/Spinner'
import type { AppErrorCode } from '@/lib/contracts'

export function MainMenu() {
  const { profile, isGuest } = useAuth()
  const [linking, setLinking] = useState(false)
  const [linkError, setLinkError] = useState<AppErrorCode | null>(null)

  const displayName = profile?.displayName ?? 'Player'

  const upgradeAccount = async (): Promise<void> => {
    if (linking) return
    setLinking(true)
    setLinkError(null)
    try {
      await linkGuestToGoogle()
    } catch (err) {
      setLinkError(isSerializedAppError(err) ? err.code : 'INTERNAL')
    } finally {
      setLinking(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-8 py-2">
      <header className="flex flex-col items-center gap-3 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-select">A game of hidden ranks</p>
        <h1 className="font-display text-4xl font-black uppercase tracking-[0.08em] text-ground-100 sm:text-5xl">
          Game of the Generals
        </h1>
        <p className="max-w-md text-sm leading-relaxed text-ground-400">
          The Filipino strategy classic: two armies, hidden ranks, and a server
          that settles every challenge. No bots, no spectators — one opponent, one
          battlefield.
        </p>
      </header>

      <div className="flex items-center gap-3 rounded-full border border-ground-800 bg-ground-900 px-4 py-2 shadow-panel">
        {profile?.photoURL ? (
          <img
            src={profile.photoURL}
            alt=""
            className="size-7 rounded-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span
            aria-hidden="true"
            className="grid size-7 place-items-center rounded-full bg-select-soft text-xs font-bold text-select"
          >
            {displayName.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="text-sm font-semibold text-ground-100">{displayName}</span>
        {isGuest ? (
          <Badge tone="warning" size="sm">
            Guest
          </Badge>
        ) : null}
      </div>

      {linkError !== null ? (
        <ErrorBanner className="w-full max-w-md" code={linkError} onDismiss={() => setLinkError(null)} />
      ) : null}

      <Button variant="primary" size="lg" asChild className="w-full max-w-md">
        <Link to="/play">
          <Play aria-hidden="true" />
          Play
          <ArrowRight aria-hidden="true" className="ml-auto" />
        </Link>
      </Button>

      <div className="grid w-full gap-4 sm:grid-cols-2">
        <MenuCard
          icon={<Swords aria-hidden="true" className="size-6 text-select" />}
          title="Create private game"
          description="Open a table, get a code, and wait for one opponent."
          to="/play"
          search={{ mode: 'create' }}
        />
        <MenuCard
          icon={<Users aria-hidden="true" className="size-6 text-select" />}
          title="Join a game"
          description="Enter a friend's invite code and take the Blue seat."
          to="/play"
          search={{ mode: 'join' }}
        />
        <MenuCard
          icon={<History aria-hidden="true" className="size-6 text-select" />}
          title="Match history"
          description="Revisit your finished battles and their outcomes."
          to="/history"
        />
        <MenuCard
          icon={<User aria-hidden="true" className="size-6 text-select" />}
          title="Profile"
          description="Your record, your name, your stats."
          to="/profile"
        />
      </div>

      <Card tone="quiet" className="w-full max-w-xl">
        <CardContent className="flex items-start gap-3 p-4">
          <ShieldQuestion aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ground-500" />
          <p className="text-sm leading-relaxed text-ground-400">
            {isGuest ? (
              <>
                You're signed in as a guest. Your games are tied to this device —{' '}
                <button
                  type="button"
                  onClick={() => void upgradeAccount()}
                  disabled={linking}
                  className="rounded-sm font-semibold text-select underline underline-offset-2 hover:text-ground-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {linking ? 'Linking…' : 'link your Google account'}
                </button>{' '}
                to keep them on any device.
              </>
            ) : (
              <>
                Ranks are never revealed, even after a battle — an arbiter server
                decides every challenge privately. Play fair, and trust the board.
              </>
            )}
          </p>
        </CardContent>
      </Card>

      {linking ? (
        <Spinner size="sm" label="Linking Google account" />
      ) : null}
    </div>
  )
}

interface MenuCardProps {
  readonly icon: ReactNode
  readonly title: string
  readonly description: string
  readonly to: string
  readonly search?: Record<string, unknown>
}

function MenuCard({ icon, title, description, to, search }: MenuCardProps) {
  return (
    <Link
      to={to}
      search={search}
      className="group flex flex-col gap-2 rounded-lg border border-ground-700 bg-ground-850 p-5 shadow-panel transition-colors hover:border-select/70 hover:bg-ground-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <span className="flex items-center gap-2 text-base font-semibold text-ground-100">
        {icon}
        {title}
      </span>
      <span className="text-sm text-ground-400">{description}</span>
      <ArrowRight
        aria-hidden="true"
        className="mt-1 size-4 text-ground-500 transition-transform group-hover:translate-x-1 group-hover:text-select"
      />
    </Link>
  )
}
