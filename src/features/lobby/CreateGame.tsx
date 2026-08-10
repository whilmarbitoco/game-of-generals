/**
 * The "create a table" half of the `/play` flow.
 *
 * One action: open a private game. The server hands back an id and a code; the
 * WaitingLobby screen owns showing the code and the copy controls, so this
 * screen just hands off to `/game/$gameId`.
 */
import { useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Play, Swords } from 'lucide-react'
import { createGame } from '@/server/actions'
import { getIdTokenOrThrow } from '@/features/auth/authActions'
import { errorCodeOf } from '@/hooks/useGameActions'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { Spinner } from '@/components/ui/Spinner'
import type { AppErrorCode } from '@/lib/contracts'

export function CreateGame() {
  const navigate = useNavigate()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<AppErrorCode | null>(null)
  const inFlight = useRef(false)

  const onCreate = async () => {
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    setError(null)
    try {
      const idToken = await getIdTokenOrThrow()
      const { gameId } = await createGame({ data: { idToken } })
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
          Create a private game
        </h1>
        <p className="mt-1 text-sm text-ground-400">Open a table and invite one opponent.</p>
      </header>

      {error !== null ? <ErrorBanner code={error} onDismiss={() => setError(null)} /> : null}

      <Card padded className="flex flex-col items-center gap-4 text-center">
        <Swords aria-hidden="true" className="size-10 text-select" />
        <p className="max-w-sm text-sm text-ground-300">
          You'll get a six-character code to share. Your opponent enters it to join
          as the Blue player.
        </p>
        <Button variant="primary" size="lg" block disabled={pending} onClick={() => void onCreate()}>
          {pending ? <Spinner size="sm" label={null} /> : <Play aria-hidden="true" />}
          {pending ? 'Creating…' : 'Create private game'}
        </Button>
      </Card>
    </div>
  )
}
