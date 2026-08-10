/**
 * `getVisibleLegalMoves` is what the client uses to highlight destinations, so
 * the property that matters is that it agrees exactly with the authoritative
 * `getLegalMoves` — including for enemy pieces whose ranks the client cannot
 * see. A divergence would mean the UI offers a move the server then rejects.
 */
import { describe, expect, it } from 'vitest'

import { positionKey } from './board'
import { getLegalMoves, getVisibleLegalMoves } from './movement'
import { createDefaultSetup, createInitialState } from './setup'
import { toVisibleState } from './visibility'
import type {
  GameState,
  Piece,
  PieceRank,
  PlayerColor,
  Position,
  VisibleGameState,
} from './types'

function at(row: number, col: number): Position {
  return { row, col }
}

function piece(
  id: string,
  owner: PlayerColor,
  position: Position,
  rank: PieceRank = 'PRIVATE',
): Piece {
  return { id, owner, rank, position }
}

function makeState(pieces: readonly Piece[], overrides: Partial<GameState> = {}): GameState {
  return {
    status: 'PLAYING',
    turn: 'RED',
    turnNumber: 1,
    pieces,
    pendingFlagRun: null,
    result: null,
    ...overrides,
  }
}

function keys(positions: readonly Position[]): readonly string[] {
  return [...positions].map(positionKey).sort()
}

function visible(state: GameState, viewer: PlayerColor): VisibleGameState {
  return toVisibleState(state, viewer)
}

describe('getVisibleLegalMoves', () => {
  it('gives an interior piece the same four moves the engine does', () => {
    const state = makeState([piece('r1', 'RED', at(3, 4))])
    expect(keys(getVisibleLegalMoves(visible(state, 'RED'), 'r1'))).toEqual(
      keys(getLegalMoves(state, 'r1')),
    )
  })

  it('excludes cells held by a friendly piece', () => {
    const state = makeState([
      piece('r1', 'RED', at(3, 4)),
      piece('r2', 'RED', at(3, 5)),
    ])
    expect(keys(getVisibleLegalMoves(visible(state, 'RED'), 'r1'))).toEqual([
      '2,4',
      '3,3',
      '4,4',
    ])
  })

  it('includes a cell held by an enemy piece — that is a challenge', () => {
    const state = makeState([
      piece('r1', 'RED', at(3, 4)),
      piece('b1', 'BLUE', at(3, 5)),
    ])
    expect(keys(getVisibleLegalMoves(visible(state, 'RED'), 'r1'))).toContain('3,5')
  })

  it('agrees with the engine even though enemy ranks are hidden', () => {
    // The viewer sees `rank: null` on every blue piece; movement must not care.
    const state = makeState([
      piece('r1', 'RED', at(4, 4), 'FIVE_STAR_GENERAL'),
      piece('b1', 'BLUE', at(4, 5), 'SPY'),
      piece('b2', 'BLUE', at(3, 4), 'FLAG'),
    ])
    const view = visible(state, 'RED')

    expect(view.pieces.filter((p) => p.owner === 'BLUE').every((p) => p.rank === null)).toBe(
      true,
    )
    expect(keys(getVisibleLegalMoves(view, 'r1'))).toEqual(keys(getLegalMoves(state, 'r1')))
  })

  it('matches the engine for every piece of a real opening position', () => {
    const state = createInitialState(createDefaultSetup('RED'), createDefaultSetup('BLUE'))
    const redView = visible(state, 'RED')
    const blueView = visible(state, 'BLUE')

    for (const p of state.pieces) {
      const view = p.owner === 'RED' ? redView : blueView
      expect(keys(getVisibleLegalMoves(view, p.id))).toEqual(keys(getLegalMoves(state, p.id)))
    }
  })

  it('returns nothing for an unknown piece id', () => {
    const state = makeState([piece('r1', 'RED', at(3, 4))])
    expect(getVisibleLegalMoves(visible(state, 'RED'), 'nope')).toEqual([])
  })

  it('returns nothing while the game is not in play', () => {
    for (const status of ['WAITING', 'SETUP', 'FINISHED'] as const) {
      const state = makeState([piece('r1', 'RED', at(3, 4))], { status })
      expect(getVisibleLegalMoves(visible(state, 'RED'), 'r1')).toEqual([])
    }
  })
})
