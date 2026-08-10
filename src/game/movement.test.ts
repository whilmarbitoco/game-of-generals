import { describe, expect, it } from 'vitest'

import { getAllCells, positionKey } from './board'
import {
  getAllLegalMoves,
  getLegalMoves,
  hasAnyLegalMove,
  isLegalDestination,
  validateMove,
} from './movement'
import { createDefaultSetup, createInitialState } from './setup'
import type {
  GameState,
  Move,
  MoveErrorCode,
  MoveValidation,
  Piece,
  PieceRank,
  PlayerColor,
  Position,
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

function codeOf(validation: MoveValidation): MoveErrorCode | 'VALID' {
  return validation.valid ? 'VALID' : validation.code
}

describe('getLegalMoves', () => {
  it('gives an interior piece four one-step moves', () => {
    const state = makeState([piece('r1', 'RED', at(3, 4))])
    expect(keys(getLegalMoves(state, 'r1'))).toEqual(['2,4', '3,3', '3,5', '4,4'])
  })

  it('gives a corner piece two moves', () => {
    const state = makeState([piece('r1', 'RED', at(0, 0))])
    expect(keys(getLegalMoves(state, 'r1'))).toEqual(['0,1', '1,0'])

    const farCorner = makeState([piece('r1', 'RED', at(7, 8))])
    expect(keys(getLegalMoves(farCorner, 'r1'))).toEqual(['6,8', '7,7'])
  })

  it('gives an edge piece three moves', () => {
    const state = makeState([piece('r1', 'RED', at(0, 4))])
    expect(keys(getLegalMoves(state, 'r1'))).toEqual(['0,3', '0,5', '1,4'])
  })

  it('never offers a diagonal', () => {
    const state = makeState([piece('r1', 'RED', at(4, 4))])
    for (const target of getLegalMoves(state, 'r1')) {
      const rowDelta = Math.abs(target.row - 4)
      const colDelta = Math.abs(target.col - 4)
      expect(rowDelta + colDelta).toBe(1)
    }
  })

  it('returns nothing for a piece boxed in by its own army', () => {
    const state = makeState([
      piece('r1', 'RED', at(0, 0)),
      piece('r2', 'RED', at(0, 1)),
      piece('r3', 'RED', at(1, 0)),
    ])
    expect(getLegalMoves(state, 'r1')).toEqual([])
  })

  it('excludes only the ally-occupied neighbours', () => {
    const state = makeState([
      piece('r1', 'RED', at(3, 4)),
      piece('r2', 'RED', at(2, 4)),
      piece('r3', 'RED', at(3, 3)),
    ])
    expect(keys(getLegalMoves(state, 'r1'))).toEqual(['3,5', '4,4'])
  })

  it('allows moving onto an enemy cell to challenge it', () => {
    const state = makeState([
      piece('r1', 'RED', at(0, 0)),
      piece('b1', 'BLUE', at(0, 1)),
      piece('b2', 'BLUE', at(1, 0)),
    ])
    expect(keys(getLegalMoves(state, 'r1'))).toEqual(['0,1', '1,0'])
  })

  it('lets a flag and a spy move like everything else', () => {
    const state = makeState([
      piece('flag', 'RED', at(4, 4), 'FLAG'),
      piece('spy', 'RED', at(1, 1), 'SPY'),
    ])
    expect(getLegalMoves(state, 'flag')).toHaveLength(4)
    expect(getLegalMoves(state, 'spy')).toHaveLength(4)
  })

  it('returns [] for an unknown piece id', () => {
    const state = makeState([piece('r1', 'RED', at(3, 4))])
    expect(getLegalMoves(state, 'nope')).toEqual([])
  })

  for (const status of ['WAITING', 'SETUP', 'FINISHED'] as const) {
    it(`returns [] when the status is ${status}`, () => {
      const state = makeState([piece('r1', 'RED', at(3, 4))], { status })
      expect(getLegalMoves(state, 'r1')).toEqual([])
    })
  }

  it('does not care whose turn it is (it is a highlighting helper)', () => {
    const state = makeState([piece('b1', 'BLUE', at(3, 4))], { turn: 'RED' })
    expect(getLegalMoves(state, 'b1')).toHaveLength(4)
  })
})

describe('getAllLegalMoves', () => {
  it('keys legal moves by piece id and skips pieces that cannot move', () => {
    const state = makeState([
      piece('r1', 'RED', at(0, 0)),
      piece('r2', 'RED', at(0, 1)),
      piece('r3', 'RED', at(1, 0)),
      piece('b1', 'BLUE', at(5, 5)),
    ])
    const moves = getAllLegalMoves(state, 'RED')
    expect(moves.has('r1')).toBe(false)
    expect(moves.has('r2')).toBe(true)
    expect(moves.has('r3')).toBe(true)
    expect(moves.has('b1')).toBe(false)
  })

  it('covers every RED piece at the start of a real game', () => {
    const state = createInitialState(createDefaultSetup('RED'), createDefaultSetup('BLUE'))
    const moves = getAllLegalMoves(state, 'RED')
    expect(moves.size).toBeGreaterThan(0)
    for (const [id, targets] of moves) {
      expect(id.startsWith('RED-')).toBe(true)
      expect(targets.length).toBeGreaterThan(0)
    }
  })

  it('returns an empty map for a colour with no pieces', () => {
    const state = makeState([piece('r1', 'RED', at(3, 4))])
    expect(getAllLegalMoves(state, 'BLUE').size).toBe(0)
  })
})

describe('hasAnyLegalMove', () => {
  it('is true for a side with room to move', () => {
    const state = makeState([piece('r1', 'RED', at(3, 4))])
    expect(hasAnyLegalMove(state, 'RED')).toBe(true)
  })

  it('is true when the only available move is a challenge', () => {
    const state = makeState([
      piece('r1', 'RED', at(0, 0)),
      piece('b1', 'BLUE', at(0, 1)),
      piece('r2', 'RED', at(1, 0)),
    ])
    expect(hasAnyLegalMove(state, 'RED')).toBe(true)
  })

  it('is false for a colour with no pieces left', () => {
    const state = makeState([piece('r1', 'RED', at(3, 4))])
    expect(hasAnyLegalMove(state, 'BLUE')).toBe(false)
  })

  it('is false when every cell is occupied by the same army', () => {
    // Structurally unreachable in a real game (the board is connected, so a
    // fully-blocked army must own all 72 cells), but the engine must be total.
    const walledIn = makeState(
      getAllCells().map((cell, index) => piece(`r${index}`, 'RED', cell)),
    )
    expect(hasAnyLegalMove(walledIn, 'RED')).toBe(false)
  })

  it('is true at the start of a real game for both sides', () => {
    const state = createInitialState(createDefaultSetup('RED'), createDefaultSetup('BLUE'))
    expect(hasAnyLegalMove(state, 'RED')).toBe(true)
    expect(hasAnyLegalMove(state, 'BLUE')).toBe(true)
  })
})

describe('isLegalDestination', () => {
  const state = makeState([
    piece('r1', 'RED', at(3, 4)),
    piece('r2', 'RED', at(2, 4)),
    piece('b1', 'BLUE', at(4, 4)),
  ])

  it('accepts an empty adjacent cell', () => {
    expect(isLegalDestination(state, 'r1', at(3, 5))).toBe(true)
  })

  it('accepts an enemy-occupied adjacent cell', () => {
    expect(isLegalDestination(state, 'r1', at(4, 4))).toBe(true)
  })

  it('rejects an ally-occupied cell', () => {
    expect(isLegalDestination(state, 'r1', at(2, 4))).toBe(false)
  })

  it('rejects a diagonal, a distant cell, and an off-board cell', () => {
    expect(isLegalDestination(state, 'r1', at(4, 5))).toBe(false)
    expect(isLegalDestination(state, 'r1', at(3, 7))).toBe(false)
    expect(isLegalDestination(state, 'r1', at(-1, 4))).toBe(false)
  })

  it('rejects everything for an unknown piece', () => {
    expect(isLegalDestination(state, 'nope', at(3, 5))).toBe(false)
  })
})

describe('validateMove — every error code', () => {
  const base: readonly Piece[] = [
    piece('r1', 'RED', at(3, 4)),
    piece('r2', 'RED', at(3, 5)),
    piece('b1', 'BLUE', at(2, 4)),
  ]

  function move(pieceId: string, from: Position, to: Position): Move {
    return { pieceId, from, to }
  }

  it('accepts a plain one-step move', () => {
    const state = makeState(base)
    expect(validateMove(state, move('r1', at(3, 4), at(4, 4)), 'RED')).toEqual({ valid: true })
  })

  it('accepts a challenge onto an enemy cell', () => {
    const state = makeState(base)
    expect(validateMove(state, move('r1', at(3, 4), at(2, 4)), 'RED')).toEqual({ valid: true })
  })

  it('GAME_NOT_ACTIVE when the game is not playing', () => {
    for (const status of ['WAITING', 'SETUP', 'FINISHED'] as const) {
      const state = makeState(base, { status })
      expect(codeOf(validateMove(state, move('r1', at(3, 4), at(4, 4)), 'RED'))).toBe(
        'GAME_NOT_ACTIVE',
      )
    }
  })

  it('NOT_YOUR_TURN when the actor is not the side to move', () => {
    const state = makeState(base, { turn: 'RED' })
    expect(codeOf(validateMove(state, move('b1', at(2, 4), at(1, 4)), 'BLUE'))).toBe('NOT_YOUR_TURN')
  })

  it('PIECE_NOT_FOUND for an unknown piece id', () => {
    const state = makeState(base)
    expect(codeOf(validateMove(state, move('ghost', at(3, 4), at(4, 4)), 'RED'))).toBe(
      'PIECE_NOT_FOUND',
    )
  })

  it('NOT_YOUR_PIECE when moving the opponent army on your own turn', () => {
    const state = makeState(base, { turn: 'RED' })
    expect(codeOf(validateMove(state, move('b1', at(2, 4), at(1, 4)), 'RED'))).toBe('NOT_YOUR_PIECE')
  })

  it('FROM_DOES_NOT_MATCH_PIECE when the claimed origin is stale', () => {
    const state = makeState(base)
    expect(codeOf(validateMove(state, move('r1', at(5, 5), at(5, 6)), 'RED'))).toBe(
      'FROM_DOES_NOT_MATCH_PIECE',
    )
  })

  it('DESTINATION_OFF_BOARD for a target outside the grid', () => {
    const state = makeState([piece('r1', 'RED', at(0, 0))])
    expect(codeOf(validateMove(state, move('r1', at(0, 0), at(-1, 0)), 'RED'))).toBe(
      'DESTINATION_OFF_BOARD',
    )
    expect(codeOf(validateMove(state, move('r1', at(0, 0), at(0, 9)), 'RED'))).toBe(
      'DESTINATION_OFF_BOARD',
    )
    expect(codeOf(validateMove(state, move('r1', at(0, 0), at(0.5, 0)), 'RED'))).toBe(
      'DESTINATION_OFF_BOARD',
    )
  })

  it('NOT_ADJACENT for diagonals and multi-step moves', () => {
    const state = makeState(base)
    expect(codeOf(validateMove(state, move('r1', at(3, 4), at(4, 5)), 'RED'))).toBe('NOT_ADJACENT')
    expect(codeOf(validateMove(state, move('r1', at(3, 4), at(5, 4)), 'RED'))).toBe('NOT_ADJACENT')
    expect(codeOf(validateMove(state, move('r1', at(3, 4), at(3, 4)), 'RED'))).toBe('NOT_ADJACENT')
  })

  it('DESTINATION_OCCUPIED_BY_ALLY when the target holds your own piece', () => {
    const state = makeState(base)
    expect(codeOf(validateMove(state, move('r1', at(3, 4), at(3, 5)), 'RED'))).toBe(
      'DESTINATION_OCCUPIED_BY_ALLY',
    )
  })

  it('covers every declared MoveErrorCode at least once', () => {
    const expectedCodes: readonly MoveErrorCode[] = [
      'GAME_NOT_ACTIVE',
      'NOT_YOUR_TURN',
      'PIECE_NOT_FOUND',
      'NOT_YOUR_PIECE',
      'FROM_DOES_NOT_MATCH_PIECE',
      'DESTINATION_OFF_BOARD',
      'NOT_ADJACENT',
      'DESTINATION_OCCUPIED_BY_ALLY',
    ]
    const produced = new Set<MoveErrorCode | 'VALID'>([
      codeOf(validateMove(makeState(base, { status: 'SETUP' }), move('r1', at(3, 4), at(4, 4)), 'RED')),
      codeOf(validateMove(makeState(base), move('b1', at(2, 4), at(1, 4)), 'BLUE')),
      codeOf(validateMove(makeState(base), move('ghost', at(3, 4), at(4, 4)), 'RED')),
      codeOf(validateMove(makeState(base), move('b1', at(2, 4), at(1, 4)), 'RED')),
      codeOf(validateMove(makeState(base), move('r1', at(5, 5), at(5, 6)), 'RED')),
      codeOf(validateMove(makeState(base), move('r1', at(3, 4), at(-1, 4)), 'RED')),
      codeOf(validateMove(makeState(base), move('r1', at(3, 4), at(4, 5)), 'RED')),
      codeOf(validateMove(makeState(base), move('r1', at(3, 4), at(3, 5)), 'RED')),
    ])
    for (const code of expectedCodes) expect([...produced]).toContain(code)
    expect(produced.has('VALID')).toBe(false)
  })

  it('agrees with getLegalMoves for every neighbour of every piece', () => {
    const state = createInitialState(createDefaultSetup('RED'), createDefaultSetup('BLUE'))
    for (const p of state.pieces) {
      if (p.owner !== 'RED') continue
      const legal = new Set(getLegalMoves(state, p.id).map(positionKey))
      for (const target of getAllCells()) {
        const validation = validateMove(state, move(p.id, p.position, target), 'RED')
        expect(validation.valid).toBe(legal.has(positionKey(target)))
      }
    }
  })
})
