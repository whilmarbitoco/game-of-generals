import { createFileRoute } from '@tanstack/react-router'
import { MainMenu } from '@/features/lobby/MainMenu'
import { AppShell } from '@/components/layout/AppShell'

export const Route = createFileRoute('/')({
  component: Home,
})

function Home() {
  return (
    <AppShell>
      <MainMenu />
    </AppShell>
  )
}
