/**
 * The authenticated application shell: header + main column.
 *
 * Every protected screen wraps its content in this component. It owns two
 * concerns and nothing else:
 *
 *  1. The auth gate. While Firebase is still deciding the session it shows a
 *     full-screen spinner; once it knows there is no user it redirects to
 *     `/login`. Screens below the shell can assume `user` exists.
 *  2. The header (brand, profile link, sign out) so every screen has the same
 *     chrome and no screen re-implements it.
 */
import { Link, Navigate } from '@tanstack/react-router'
import { LogOut } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAuth } from '@/features/auth/useAuth'
import { signOutUser } from '@/features/auth/authActions'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Spinner } from '@/components/ui/Spinner'

export function AppShell({ children }: { children: ReactNode }) {
  const { user, profile, loading, isGuest } = useAuth()

  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner size="lg" label="Checking session" />
      </div>
    )
  }

  if (user === null) {
    return <Navigate to="/login" />
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-ground-850">
        {/* `min-w-0` on both children is what actually lets the title truncate:
            a flex item defaults to min-width:auto and refuses to shrink below
            its content, which is how a header overflows a 360px phone. */}
        <div className="mx-auto flex w-full max-w-5xl items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4">
          <Link
            to="/"
            className="min-w-0 shrink rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {/* Tighter tracking and a shorter label on phones; the full name
                returns as soon as there is room for it. */}
            <span className="block truncate font-display text-xs font-bold uppercase tracking-[0.1em] text-ground-100 sm:text-sm sm:tracking-[0.18em]">
              <span className="sm:hidden">Generals</span>
              <span className="hidden sm:inline">Game of the Generals</span>
            </span>
          </Link>

          <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
            {isGuest ? (
              <Badge tone="warning" size="sm" className="hidden sm:inline-flex">
                Guest
              </Badge>
            ) : null}
            <Link
              to="/profile"
              className="max-w-24 truncate rounded-md px-1.5 py-1 text-xs text-ground-300 transition-colors hover:bg-ground-850 hover:text-ground-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:max-w-40 sm:px-2 sm:text-sm"
            >
              {profile?.displayName ?? 'Player'}
            </Link>
            <Button
              variant="ghost"
              size="sm"
              className="px-2"
              onClick={() => {
                void signOutUser()
              }}
            >
              <LogOut aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Tighter gutters on phones: every pixel here is a pixel the board gets. */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-2 py-4 sm:px-4 sm:py-6">{children}</main>

      <footer className="border-t border-ground-850">
        <p className="mx-auto w-full max-w-5xl px-3 py-3 text-[0.6875rem] text-ground-500 sm:px-4 sm:text-xs">
          Server-authoritative multiplayer. Your moves and the challenge outcomes are settled by the
          server, not your browser.
        </p>
      </footer>
    </div>
  )
}
