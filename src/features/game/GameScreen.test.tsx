/**
 * Behaviour tests for the play surface.
 *
 * The two things worth pinning down are the ones a bug would make expensive:
 * that the board refuses input when it is not the player's turn (otherwise
 * every stray click becomes a rejected round-trip), and that a move is posted
 * with the turn number the player was actually looking at (the server's
 * double-submit guard depends on it).
 *
 * The realtime layer and the server actions are mocked; everything below them —
 * the board, the engine's legal-move calculation, the privacy projection — is
 * the real thing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { GameDoc } from '@/lib/contracts'
import type { VisibleGameState, VisiblePiece } from '@/game/types'

const navigate = vi.fn()
const makeMove = vi.fn().mockResolvedValue({ turnNumber: 2, combat: null, finished: false })
const surrender = vi.fn().mockResolvedValue({ finished: true })

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}))

vi.mock('@/features/auth/useAuth', () => ({
  useAuth: () => ({
    user: { uid: 'me' },
    profile: { displayName: 'Me' },
    loading: false,
    isGuest: false,
  }),
}))

vi.mock('@/lib/queries/useUserProfile', () => ({
  useUserProfile: () => ({ profile: { displayName: 'Them' }, loading: false, error: null }),
}))

const activeGame = vi.fn()
vi.mock('@/hooks/useActiveGame', () => ({
  useActiveGame: () => activeGame() as unknown,
}))

vi.mock('@/hooks/useGameActions', () => ({
  useGameActions: () => ({
    makeMove,
    surrender,
    submitSetup: vi.fn(),
    requestRematch: vi.fn(),
    pending: null,
    error: null,
    clearError: vi.fn(),
  }),
}))

const { GameScreen } = await import('./GameScreen')

/** Two lone pieces in the middle of the board, so legal moves are predictable. */
const PIECES: readonly VisiblePiece[] = [
  { id: 'r1', owner: 'RED', position: { row: 4, col: 4 }, rank: 'MAJOR', isRevealed: true },
  { id: 'b1', owner: 'BLUE', position: { row: 2, col: 2 }, rank: null, isRevealed: false },
]

function view(turn: 'RED' | 'BLUE') {
  const visibleState: VisibleGameState = {
    status: 'PLAYING',
    turn,
    turnNumber: 7,
    pieces: PIECES,
    pendingFlagRun: null,
    result: null,
    viewer: 'RED',
  }
  const game = {
    id: 'g1',
    status: 'PLAYING',
    turn,
    turnNumber: 7,
    redPlayerId: 'me',
    bluePlayerId: 'them',
  } as GameDoc

  return {
    game,
    own: null,
    presence: {},
    events: [],
    moveLog: [],
    fromCache: false,
    hasPendingWrites: false,
    connection: 'ONLINE' as const,
    ownColor: 'RED' as const,
    opponentUid: 'them',
    visibleState,
    loading: false,
    error: null,
  }
}

/** A square by its coordinates, the way `BoardCell` stamps them. */
function cell(row: number, col: number): HTMLElement {
  const found = document.querySelector<HTMLElement>(`[data-cell="${row},${col}"]`)
  if (found === null) throw new Error(`no cell at ${row},${col}`)
  return found
}

describe('GameScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lets the player select a piece and shows its legal moves', async () => {
    activeGame.mockReturnValue(view('RED'))
    render(<GameScreen gameId="g1" />)

    await userEvent.click(cell(4, 4))

    expect(cell(4, 4)).toHaveAttribute('data-selected', 'true')
    // One step in each of four directions, from an open square.
    expect(document.querySelectorAll('[data-legal="true"]')).toHaveLength(4)
    expect(screen.getByText('Major')).toBeInTheDocument()
  })

  it('posts the move with the turn number the player was looking at', async () => {
    activeGame.mockReturnValue(view('RED'))
    render(<GameScreen gameId="g1" />)

    await userEvent.click(cell(4, 4))
    await userEvent.click(cell(3, 4))

    expect(makeMove).toHaveBeenCalledWith(
      'g1',
      'r1',
      { row: 4, col: 4 },
      { row: 3, col: 4 },
      7,
    )
  })

  it('refuses input while it is the opponent’s turn', async () => {
    activeGame.mockReturnValue(view('BLUE'))
    render(<GameScreen gameId="g1" />)

    await userEvent.click(cell(4, 4))

    expect(cell(4, 4)).not.toHaveAttribute('data-selected')
    expect(document.querySelectorAll('[data-legal="true"]')).toHaveLength(0)
    expect(makeMove).not.toHaveBeenCalled()
    expect(screen.getByText('Their turn')).toBeInTheDocument()
  })

  it('never offers a move onto a square holding one of your own pieces', async () => {
    const withNeighbour = view('RED')
    activeGame.mockReturnValue({
      ...withNeighbour,
      visibleState: {
        ...withNeighbour.visibleState,
        pieces: [
          ...PIECES,
          {
            id: 'r2',
            owner: 'RED' as const,
            position: { row: 3, col: 4 },
            rank: 'PRIVATE' as const,
            isRevealed: true,
          },
        ],
      },
    })
    render(<GameScreen gameId="g1" />)

    await userEvent.click(cell(4, 4))
    expect(cell(3, 4)).not.toHaveAttribute('data-legal')

    await userEvent.click(cell(3, 4))
    expect(makeMove).not.toHaveBeenCalled()
  })

  it('requires confirmation before surrendering', async () => {
    activeGame.mockReturnValue(view('RED'))
    render(<GameScreen gameId="g1" />)

    await userEvent.click(screen.getByRole('button', { name: 'Surrender' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('You will lose this match.')
    expect(surrender).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(surrender).not.toHaveBeenCalled()
  })

  it('surrenders once confirmed', async () => {
    activeGame.mockReturnValue(view('RED'))
    render(<GameScreen gameId="g1" />)

    await userEvent.click(screen.getByRole('button', { name: 'Surrender' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Surrender' }),
    )

    expect(surrender).toHaveBeenCalledWith('g1')
  })

  it('never renders an enemy rank', () => {
    activeGame.mockReturnValue(view('RED'))
    render(<GameScreen gameId="g1" />)

    const enemy = cell(2, 2)
    expect(enemy).toHaveAccessibleName(expect.stringContaining('enemy piece'))
    // The enemy token shows the hidden marker, never a rank label.
    expect(enemy.textContent).toBe('?B')
  })

  it('hands off to the result screen when the game finishes', () => {
    const finished = view('RED')
    activeGame.mockReturnValue({
      ...finished,
      game: { ...finished.game, status: 'FINISHED' },
    })
    render(<GameScreen gameId="g1" />)

    expect(navigate).toHaveBeenCalledWith({
      to: '/game/$gameId/result',
      params: { gameId: 'g1' },
    })
  })
})
