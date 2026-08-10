import { describe, expect, it } from 'vitest'

import { getAllCells } from './board'
import { MAX_TURNS, TARGET_ROW } from './constants'
import { applyMove } from './engine'
import { createDefaultSetup, createInitialState } from './setup'
import { checkVictory, isHomeRunRow } from './victory'
import type { GameState, Piece, PieceRank, PlayerColor, Position } from './types'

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

/** Two flags plus a spare piece each: a quiet, undecided position. */
function quietPieces(): readonly Piece[] {
  return [
    piece('RED-FLAG-0', 'RED', at(7, 0), 'FLAG'),
    piece('RED-PRIVATE-0', 'RED', at(6, 3)),
    piece('BLUE-FLAG-0', 'BLUE', at(0, 8), 'FLAG'),
    piece('BLUE-PRIVATE-0', 'BLUE', at(1, 3)),
  ]
}

describe('checkVictory — undecided positions', () => {
  it('returns null for an ordinary mid-game position', () => {
    expect(checkVictory(makeState(quietPieces(), { turnNumber: 17, turn: 'BLUE' }))).toBeNull()
  })

  it('returns null at the very start of a real game', () => {
    const state = createInitialState(createDefaultSetup('RED'), createDefaultSetup('BLUE'))
    expect(checkVictory(state)).toBeNull()
  })

  it('returns the stored result verbatim once the game is FINISHED', () => {
    const result = {
      outcome: 'WIN',
      winner: 'RED',
      loser: 'BLUE',
      reason: 'SURRENDER',
    } as const
    const state = makeState(quietPieces(), { status: 'FINISHED', result })
    expect(checkVictory(state)).toEqual(result)
  })

  it('returns null for a FINISHED game with no stored result', () => {
    expect(checkVictory(makeState(quietPieces(), { status: 'FINISHED' }))).toBeNull()
  })
})

describe('checkVictory — flag captured', () => {
  it('awards BLUE the win when the RED flag is gone', () => {
    const pieces = quietPieces().filter((p) => p.id !== 'RED-FLAG-0')
    expect(checkVictory(makeState(pieces))).toEqual({
      outcome: 'WIN',
      winner: 'BLUE',
      loser: 'RED',
      reason: 'FLAG_CAPTURED',
    })
  })

  it('awards RED the win when the BLUE flag is gone', () => {
    const pieces = quietPieces().filter((p) => p.id !== 'BLUE-FLAG-0')
    expect(checkVictory(makeState(pieces))).toEqual({
      outcome: 'WIN',
      winner: 'RED',
      loser: 'BLUE',
      reason: 'FLAG_CAPTURED',
    })
  })

  it('does not depend on whose turn it is', () => {
    const pieces = quietPieces().filter((p) => p.id !== 'RED-FLAG-0')
    for (const turn of ['RED', 'BLUE'] as const) {
      expect(checkVictory(makeState(pieces, { turn }))?.outcome).toBe('WIN')
    }
  })

  it('beats a pending flag run: capturing the runaway flag wins the game', () => {
    // RED declared a run, then BLUE captured the flag. The capture must win.
    const pieces = [
      piece('BLUE-FLAG-0', 'BLUE', at(0, 8), 'FLAG'),
      piece('BLUE-PRIVATE-0', 'BLUE', at(0, 4)),
    ]
    const state = makeState(pieces, {
      turn: 'RED',
      turnNumber: 12,
      pendingFlagRun: { color: 'RED', pieceId: 'RED-FLAG-0', declaredOnTurn: 10 },
    })
    expect(checkVictory(state)).toEqual({
      outcome: 'WIN',
      winner: 'BLUE',
      loser: 'RED',
      reason: 'FLAG_CAPTURED',
    })
  })

  it('beats the turn limit', () => {
    const pieces = quietPieces().filter((p) => p.id !== 'BLUE-FLAG-0')
    expect(checkVictory(makeState(pieces, { turnNumber: MAX_TURNS + 5 }))).toEqual({
      outcome: 'WIN',
      winner: 'RED',
      loser: 'BLUE',
      reason: 'FLAG_CAPTURED',
    })
  })
})

describe('checkVictory — flag home run', () => {
  function runState(overrides: Partial<GameState> = {}): GameState {
    const pieces = [
      piece('RED-FLAG-0', 'RED', at(TARGET_ROW.RED, 4), 'FLAG'),
      piece('RED-PRIVATE-0', 'RED', at(6, 3)),
      piece('BLUE-FLAG-0', 'BLUE', at(3, 8), 'FLAG'),
      piece('BLUE-PRIVATE-0', 'BLUE', at(4, 3)),
    ]
    return makeState(pieces, {
      turn: 'RED',
      turnNumber: 12,
      pendingFlagRun: { color: 'RED', pieceId: 'RED-FLAG-0', declaredOnTurn: 10 },
      ...overrides,
    })
  }

  it('awards the win once play returns to the declaring side', () => {
    expect(checkVictory(runState())).toEqual({
      outcome: 'WIN',
      winner: 'RED',
      loser: 'BLUE',
      reason: 'FLAG_REACHED_HOME',
    })
  })

  it('does not award the win while the opponent still has their reply', () => {
    expect(checkVictory(runState({ turn: 'BLUE', turnNumber: 11 }))).toBeNull()
  })

  it('does not award the win on the very turn it was declared', () => {
    expect(checkVictory(runState({ turnNumber: 10 }))).toBeNull()
  })

  it('awards nothing when the flag has stepped off the target row', () => {
    const stepped = runState()
    const pieces = stepped.pieces.map((p) =>
      p.id === 'RED-FLAG-0' ? { ...p, position: at(1, 4) } : p,
    )
    expect(checkVictory({ ...stepped, pieces })).toBeNull()
  })

  it('awards nothing when the running flag is no longer on the board', () => {
    const captured = runState()
    const pieces = captured.pieces.filter((p) => p.id !== 'RED-FLAG-0')
    // The flag is gone, so this is a capture, not a home run.
    expect(checkVictory({ ...captured, pieces })?.reason).toBe('FLAG_CAPTURED')
  })

  it('works symmetrically for BLUE', () => {
    const pieces = [
      piece('RED-FLAG-0', 'RED', at(6, 0), 'FLAG'),
      piece('BLUE-FLAG-0', 'BLUE', at(TARGET_ROW.BLUE, 4), 'FLAG'),
      piece('BLUE-PRIVATE-0', 'BLUE', at(4, 3)),
    ]
    const state = makeState(pieces, {
      turn: 'BLUE',
      turnNumber: 30,
      pendingFlagRun: { color: 'BLUE', pieceId: 'BLUE-FLAG-0', declaredOnTurn: 28 },
    })
    expect(checkVictory(state)).toEqual({
      outcome: 'WIN',
      winner: 'BLUE',
      loser: 'RED',
      reason: 'FLAG_REACHED_HOME',
    })
  })

  it('beats the turn limit', () => {
    expect(checkVictory(runState({ turnNumber: MAX_TURNS + 5 }))?.reason).toBe('FLAG_REACHED_HOME')
  })
})

describe('checkVictory — turn limit draw', () => {
  it('is not reached at exactly MAX_TURNS', () => {
    expect(checkVictory(makeState(quietPieces(), { turnNumber: MAX_TURNS }))).toBeNull()
  })

  it('draws once the turn number passes MAX_TURNS', () => {
    expect(checkVictory(makeState(quietPieces(), { turnNumber: MAX_TURNS + 1 }))).toEqual({
      outcome: 'DRAW',
      reason: 'TURN_LIMIT_REACHED',
    })
  })

  it('costs neither player the match', () => {
    const result = checkVictory(makeState(quietPieces(), { turnNumber: MAX_TURNS + 1 }))
    expect(result?.outcome).toBe('DRAW')
    expect(JSON.stringify(result)).not.toContain('winner')
  })
})

describe('checkVictory — the side to move has no legal move', () => {
  /**
   * Structurally unreachable in a real game: an army with no move must own
   * every cell of a connected board, which leaves no room for the enemy flag.
   * The position below stacks the BLUE flag under a RED piece so the occupancy
   * index still reports a full RED wall. The engine must stay total regardless.
   */
  function walledIn(turn: PlayerColor): GameState {
    const red = getAllCells().map((cell, index) =>
      piece(index === 0 ? 'RED-FLAG-0' : `RED-${index}`, 'RED', cell, index === 0 ? 'FLAG' : 'PRIVATE'),
    )
    return makeState([piece('BLUE-FLAG-0', 'BLUE', at(0, 0), 'FLAG'), ...red], { turn })
  }

  it('awards the win to the opponent of the immobilised side', () => {
    expect(checkVictory(walledIn('RED'))).toEqual({
      outcome: 'WIN',
      winner: 'BLUE',
      loser: 'RED',
      reason: 'OPPONENT_HAS_NO_MOVES',
    })
  })

  it('does not fire while the side to move still has a move', () => {
    // BLUE is buried but is not the side to move, so the game continues.
    expect(checkVictory(walledIn('BLUE'))).toBeNull()
  })

  it('is checked after the flag conditions', () => {
    const noFlag = walledIn('RED')
    const pieces = noFlag.pieces.filter((p) => p.id !== 'BLUE-FLAG-0')
    expect(checkVictory({ ...noFlag, pieces })?.reason).toBe('FLAG_CAPTURED')
  })
})

describe('isHomeRunRow', () => {
  it('is row 0 for RED and row 7 for BLUE', () => {
    expect(isHomeRunRow('RED', 0)).toBe(true)
    expect(isHomeRunRow('RED', 7)).toBe(false)
    expect(isHomeRunRow('BLUE', 7)).toBe(true)
    expect(isHomeRunRow('BLUE', 0)).toBe(false)
  })

  it('matches TARGET_ROW', () => {
    for (const color of ['RED', 'BLUE'] as const) {
      expect(isHomeRunRow(color, TARGET_ROW[color])).toBe(true)
    }
  })
})

describe('the full flag home-run lifecycle, driven through applyMove', () => {
  /**
   * RED's flag stands one step from BLUE's back row. BLUE keeps a private next
   * to the landing square so it can challenge, and a spare piece so it can also
   * choose to ignore the run.
   */
  function beforeTheRun(): GameState {
    return makeState(
      [
        piece('RED-FLAG-0', 'RED', at(1, 4), 'FLAG'),
        piece('RED-PRIVATE-0', 'RED', at(7, 0)),
        piece('BLUE-FLAG-0', 'BLUE', at(5, 8), 'FLAG'),
        piece('BLUE-PRIVATE-0', 'BLUE', at(0, 5)),
        piece('BLUE-PRIVATE-1', 'BLUE', at(4, 4)),
      ],
      { turn: 'RED', turnNumber: 10 },
    )
  }

  function declareTheRun(): GameState {
    const outcome = applyMove(
      beforeTheRun(),
      { pieceId: 'RED-FLAG-0', from: at(1, 4), to: at(0, 4) },
      'RED',
    )
    return outcome.state
  }

  it('declares the run when the flag lands on the target row', () => {
    const outcome = applyMove(
      beforeTheRun(),
      { pieceId: 'RED-FLAG-0', from: at(1, 4), to: at(0, 4) },
      'RED',
    )
    expect(outcome.state.pendingFlagRun).toEqual({
      color: 'RED',
      pieceId: 'RED-FLAG-0',
      declaredOnTurn: 10,
    })
    expect(outcome.events).toContainEqual({
      type: 'FLAG_RUN_DECLARED',
      turnNumber: 10,
      player: 'RED',
      pieceId: 'RED-FLAG-0',
    })
  })

  it('does not end the game on the declaring turn', () => {
    const declared = declareTheRun()
    expect(declared.status).toBe('PLAYING')
    expect(declared.result).toBeNull()
    expect(declared.turn).toBe('BLUE')
    expect(checkVictory(declared)).toBeNull()
  })

  it('awards RED the win when BLUE does not challenge the flag', () => {
    const declared = declareTheRun()
    const outcome = applyMove(
      declared,
      { pieceId: 'BLUE-PRIVATE-1', from: at(4, 4), to: at(4, 5) },
      'BLUE',
    )
    expect(outcome.state.status).toBe('FINISHED')
    expect(outcome.state.result).toEqual({
      outcome: 'WIN',
      winner: 'RED',
      loser: 'BLUE',
      reason: 'FLAG_REACHED_HOME',
    })
    expect(outcome.events.some((event) => event.type === 'GAME_FINISHED')).toBe(true)
  })

  it('awards BLUE the win when BLUE captures the running flag instead', () => {
    const declared = declareTheRun()
    const outcome = applyMove(
      declared,
      { pieceId: 'BLUE-PRIVATE-0', from: at(0, 5), to: at(0, 4) },
      'BLUE',
    )
    expect(outcome.combat).toEqual({
      type: 'ATTACKER_WINS',
      winnerId: 'BLUE-PRIVATE-0',
      loserId: 'RED-FLAG-0',
    })
    expect(outcome.state.pendingFlagRun).toBeNull()
    expect(outcome.state.status).toBe('FINISHED')
    expect(outcome.state.result).toEqual({
      outcome: 'WIN',
      winner: 'BLUE',
      loser: 'RED',
      reason: 'FLAG_CAPTURED',
    })
  })

  it('clears the run when the flag is no longer on the target row', () => {
    // Reached by feeding the engine a state whose flag has already moved on;
    // the run must not survive into the next position.
    const declared = declareTheRun()
    const moved: GameState = {
      ...declared,
      pieces: declared.pieces.map((p) =>
        p.id === 'RED-FLAG-0' ? { ...p, position: at(1, 4) } : p,
      ),
    }
    expect(checkVictory(moved)).toBeNull()

    const outcome = applyMove(
      moved,
      { pieceId: 'BLUE-PRIVATE-1', from: at(4, 4), to: at(4, 5) },
      'BLUE',
    )
    expect(outcome.state.pendingFlagRun).toBeNull()
    expect(outcome.state.status).toBe('PLAYING')
    expect(outcome.state.result).toBeNull()
  })
})
