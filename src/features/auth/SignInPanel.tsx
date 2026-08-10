/**
 * The sign-in card. Three affordances, two audiences:
 *
 *  - Google sign-in and guest sign-in are for brand-new players.
 *  - "Connect Google account" appears only when the visitor is already a guest,
 *    upgrading that anonymous account in place (linkGuestToGoogle keeps the uid
 *    stable, so their games and stats survive).
 *
 * All errors funnel through the shared AppErrorCode vocabulary — a raw Firebase
 * string never renders here.
 */
import { useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Link as LinkIcon, LogIn, Sparkles } from 'lucide-react'
import { linkGuestToGoogle, signInAsGuest, signInWithGoogle } from '@/features/auth/authActions'
import { useAuth } from '@/features/auth/useAuth'
import { isSerializedAppError, type AppErrorCode } from '@/lib/contracts'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Spinner } from '@/components/ui/Spinner'

type BusyAction = 'google' | 'guest' | 'link' | null

export function SignInPanel() {
  const navigate = useNavigate()
  const { isGuest } = useAuth()
  const [busy, setBusy] = useState<BusyAction>(null)
  const [error, setError] = useState<AppErrorCode | null>(null)
  const inFlight = useRef(false)

  const run = async (action: Exclude<BusyAction, null>, attempt: () => Promise<unknown>): Promise<void> => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(action)
    setError(null)
    try {
      await attempt()
      await navigate({ to: '/' })
    } catch (err) {
      setError(isSerializedAppError(err) ? err.code : 'INTERNAL')
      setBusy(null)
      inFlight.current = false
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-4">
      {error !== null ? <ErrorBanner code={error} onDismiss={() => setError(null)} /> : null}

      <Card tone="raised" className="w-full">
        <CardHeader>
          <CardTitle>Sign in to play</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Button
            variant="primary"
            size="lg"
            block
            disabled={busy !== null}
            onClick={() => void run('google', signInWithGoogle)}
          >
            {busy === 'google' ? <Spinner size="sm" label={null} /> : <LogIn aria-hidden="true" />}
            Continue with Google
          </Button>

          <div className="flex items-center gap-3 text-ground-500">
            <span className="h-px flex-1 bg-ground-800" aria-hidden="true" />
            <span className="text-xs uppercase tracking-[0.16em]">or</span>
            <span className="h-px flex-1 bg-ground-800" aria-hidden="true" />
          </div>

          <Button
            variant="secondary"
            size="lg"
            block
            disabled={busy !== null}
            onClick={() => void run('guest', signInAsGuest)}
          >
            {busy === 'guest' ? <Spinner size="sm" label={null} /> : <Sparkles aria-hidden="true" />}
            Play as a guest
          </Button>
        </CardContent>
      </Card>

      {isGuest ? (
        <Card tone="quiet" className="w-full">
          <CardContent className="flex flex-col gap-3 p-4">
            <p className="flex items-start gap-2 text-sm text-ground-400">
              <LinkIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-select" />
              You're already a guest here. Connect Google to keep your games and
              stats on any device.
            </p>
            <Button
              variant="outline"
              size="sm"
              block
              disabled={busy !== null}
              onClick={() => void run('link', linkGuestToGoogle)}
            >
              {busy === 'link' ? <Spinner size="sm" label={null} /> : <LinkIcon aria-hidden="true" />}
              Connect Google account
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
