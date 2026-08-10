import { Navigate, createFileRoute } from '@tanstack/react-router'
import { Swords } from 'lucide-react'
import { SignInPanel } from '@/features/auth/SignInPanel'
import { useAuth } from '@/features/auth/useAuth'
import { Spinner } from '@/components/ui/Spinner'

export const Route = createFileRoute('/login')({
  component: Login,
})

function Login() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner size="lg" label="Checking session" />
      </div>
    )
  }

  // Already signed in — the lobby is one click away.
  if (user !== null) {
    return <Navigate to="/" />
  }

  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="flex w-full max-w-sm flex-col items-center gap-8">
        <header className="flex flex-col items-center gap-3 text-center">
          <Swords aria-hidden="true" className="size-10 text-select" />
          <h1 className="font-display text-3xl font-black uppercase tracking-[0.08em] text-ground-100">
            Game of the Generals
          </h1>
          <p className="text-sm text-ground-400">
            Hidden ranks. One opponent. A server that settles every challenge.
          </p>
        </header>

        <SignInPanel />
      </div>
    </div>
  )
}
