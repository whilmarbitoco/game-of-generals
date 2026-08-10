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
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-3">
          <Link to="/" className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
            <span className="font-display text-sm font-bold uppercase tracking-[0.18em] text-ground-100">
              Game of the Generals
            </span>
          </Link>

          <div className="ml-auto flex items-center gap-2">
            {isGuest ? <Badge tone="warning">Guest</Badge> : null}
            <Link
              to="/profile"
              className="max-w-40 truncate rounded-md px-2 py-1 text-sm text-ground-300 transition-colors hover:bg-ground-850 hover:text-ground-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {profile?.displayName ?? 'Player'}
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                void signOutUser()
              }}
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>

      <footer className="border-t border-ground-850">
        <p className="mx-auto w-full max-w-5xl px-4 py-3 text-xs text-ground-500">
          Server-authoritative multiplayer. Your moves and the challenge outcomes are settled by the
          server, not your browser.
        </p>
      </footer>
    </div>
  )
}
