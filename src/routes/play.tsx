/**
 * The `/play` screen: choose to create or join a game.
 *
 * Search params are typed and validated at the route boundary:
 *   - `?mode=create` opens the create-game screen
 *   - `?mode=join` opens the join-game screen, pre-filling `?code=` when present
 *   - no `mode` (the plain `?code=CODE` invite-link format) shows a chooser so a
 *     player can pick their next step; choosing "Join a game" carries the code
 *     through, so the field is already filled.
 */
import { createFileRoute, useNavigate, useSearch } from '@tanstack/react-router'
import { Swords, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { AppShell } from '@/components/layout/AppShell'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { CreateGame } from '@/features/lobby/CreateGame'
import { JoinGame } from '@/features/lobby/JoinGame'

interface PlaySearch {
  mode?: 'create' | 'join'
  code?: string
}

function validateSearch(search: Record<string, unknown>): PlaySearch {
  const mode = search.mode === 'create' || search.mode === 'join' ? search.mode : undefined
  const code = typeof search.code === 'string' && search.code !== '' ? search.code : undefined
  return { mode, code }
}

export const Route = createFileRoute('/play')({
  validateSearch,
  component: PlayScreen,
})

function PlayScreen() {
  const { mode, code } = useSearch({ from: Route.id })

  return (
    <AppShell>
      {mode === 'create' ? (
        <CreateGame />
      ) : mode === 'join' ? (
        <JoinGame key={code} code={code} />
      ) : (
        <PlayChooser code={code} />
      )}
    </AppShell>
  )
}

function PlayChooser({ code }: { code?: string }) {
  const navigate = useNavigate()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-8 py-2">
      <header className="text-center">
        <h1 className="font-display text-3xl font-bold uppercase tracking-[0.12em] text-ground-100">
          Ready to play?
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-ground-400">
          Start a private table and share the six-character code, or join a game a
          friend already opened.
        </p>
      </header>

      <div className="grid w-full gap-4 sm:grid-cols-2">
        <ChooserCard
          icon={<Swords aria-hidden="true" className="size-8 text-select" />}
          title="Create private game"
          description="Open a table, get a code to share, and wait for one opponent."
          onClick={() => {
            void navigate({ to: '/play', search: { mode: 'create' } })
          }}
        />
        <ChooserCard
          icon={<Users aria-hidden="true" className="size-8 text-select" />}
          title="Join a game"
          description="Enter a friend's six-character invite code and take the Blue seat."
          onClick={() => {
            void navigate({ to: '/play', search: { mode: 'join', code } })
          }}
        />
      </div>

      <Card tone="quiet" className="w-full max-w-xl">
        <CardHeader>
          <CardTitle>How it works</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-ground-400">
            <li>Create a private game and you'll get a six-character code.</li>
            <li>Share the code or the invite link with exactly one opponent.</li>
            <li>
              Once they join, you both arrange your hidden armies — the server
              settles every challenge.
            </li>
          </ol>
        </CardContent>
      </Card>
    </div>
  )
}

interface ChooserCardProps {
  readonly icon: ReactNode
  readonly title: string
  readonly description: string
  readonly onClick: () => void
}

function ChooserCard({ icon, title, description, onClick }: ChooserCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col items-center gap-3 rounded-lg border border-ground-700 bg-ground-850 p-6 text-center shadow-panel transition-colors hover:border-select/70 hover:bg-ground-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      {icon}
      <span className="text-base font-semibold text-ground-100">{title}</span>
      <span className="text-sm text-ground-400">{description}</span>
    </button>
  )
}
