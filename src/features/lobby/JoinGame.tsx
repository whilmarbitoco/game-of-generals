/**
 * The "join a table" half of the `/play` flow.
 *
 * Collects a six-character Crockford invite code and redeems it. The server is
 * the only thing that can turn a code into a game id, so everything this screen
 * knows is the code the player typed (pre-filled from `?code=` on invite links).
 */
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { LogIn } from 'lucide-react'
import { joinGame } from '@/server/actions'
import { getIdTokenOrThrow } from '@/features/auth/authActions'
import { errorCodeOf } from '@/hooks/useGameActions'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Spinner } from '@/components/ui/Spinner'
import type { AppErrorCode } from '@/lib/contracts'

/** Crockford-style alphabet: digits plus A-Z minus I, L, O and U. */
const CODE_PATTERN = /^[0-9A-HJ-NP-TV-Z]{6}$/

/** Uppercase, drop anything that is not a letter or digit, cap at six. */
function normalizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .slice(0, 6)
}

export function JoinGame({ code: initialCode = '' }: { code?: string }) {
  const navigate = useNavigate()
  const [code, setCode] = useState(initialCode)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<AppErrorCode | null>(null)
  const inFlight = useRef(false)

  const canSubmit = CODE_PATTERN.test(code)

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setCode(normalizeCode(event.target.value))
    setError(null)
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (inFlight.current || !canSubmit) return
    inFlight.current = true
    setPending(true)
    setError(null)
    try {
      const idToken = await getIdTokenOrThrow()
      const { gameId } = await joinGame({ data: { idToken, code } })
      await navigate({ to: '/game/$gameId', params: { gameId } })
    } catch (err) {
      setError(errorCodeOf(err))
      setPending(false)
      inFlight.current = false
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <header className="text-center">
        <h1 className="font-display text-2xl font-bold uppercase tracking-[0.12em] text-ground-100">
          Join a game
        </h1>
        <p className="mt-1 text-sm text-ground-400">
          Enter the six-character code your opponent shared.
        </p>
      </header>

      {error !== null ? <ErrorBanner code={error} onDismiss={() => setError(null)} /> : null}

      <Card padded>
        <form onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
          <label
            htmlFor="invite-code"
            className="text-xs font-semibold uppercase tracking-[0.16em] text-ground-400"
          >
            Invite code
          </label>
          <input
            id="invite-code"
            name="inviteCode"
            type="text"
            inputMode="text"
            value={code}
            onChange={handleChange}
            maxLength={6}
            placeholder="ABCDEF"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={error !== null}
            aria-describedby="invite-code-hint"
            className="h-14 rounded-md border border-ground-700 bg-ground-800 px-4 text-center font-mono text-2xl font-bold uppercase tracking-[0.3em] text-ground-100 placeholder:text-ground-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
          <p id="invite-code-hint" className="-mt-1 text-xs text-ground-500">
            Digits 0–9 and letters A–Z, excluding I, L, O and U.
          </p>
          <Button type="submit" variant="primary" size="lg" block disabled={pending || !canSubmit}>
            {pending ? <Spinner size="sm" label={null} /> : <LogIn aria-hidden="true" />}
            {pending ? 'Joining…' : 'Join game'}
          </Button>
        </form>
      </Card>
    </div>
  )
}
