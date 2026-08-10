import type { QueryClient } from '@tanstack/react-query'
import { QueryClientProvider } from '@tanstack/react-query'
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouter,
} from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { AuthProvider } from '@/features/auth/AuthProvider'
import appCss from '@/styles/app.css?url'

export interface RouterContext {
  queryClient: QueryClient
  auth: null
}

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'color-scheme', content: 'dark' },
      {
        name: 'description',
        content:
          'Play Game of the Generals online — the Filipino strategy classic, with hidden ranks and server-authoritative combat.',
      },
      { title: 'Game of the Generals' },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
  component: RootComponent,
  errorComponent: RootErrorComponent,
  notFoundComponent: RootNotFound,
})

function RootComponent() {
  const router = useRouter()
  const { queryClient } = router.options.context

  return (
    <RootDocument>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Outlet />
        </AuthProvider>
      </QueryClientProvider>
    </RootDocument>
  )
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="min-h-dvh bg-[--color-ground] text-[--color-ink] antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  )
}

/**
 * The last line of defence for unexpected failures. Users see a sentence; the
 * real error goes to the console for developers.
 */
function RootErrorComponent({ error }: { error: Error }) {
  console.error('[root] unhandled error', error)
  return (
    <RootDocument>
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="max-w-md space-y-4">
          <h1 className="text-2xl font-semibold">Something went wrong</h1>
          <p className="text-sm opacity-70">
            The app hit an unexpected error. Reloading usually clears it.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md border border-white/20 px-4 py-2 text-sm hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Reload
          </button>
        </div>
      </main>
    </RootDocument>
  )
}

function RootNotFound() {
  return (
    <RootDocument>
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="max-w-md space-y-4">
          <h1 className="text-2xl font-semibold">Page not found</h1>
          <a href="/" className="text-sm underline underline-offset-4">
            Return to the main menu
          </a>
        </div>
      </main>
    </RootDocument>
  )
}
