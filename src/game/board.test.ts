import { describe, expect, it } from 'vitest'

import {
  MOVEMENT_DIRECTIONS,
  areAdjacent,
  buildOccupancy,
  getAdjacentPositions,
  getAllCells,
  getPieceAt,
  getSetupZoneCells,
  getSetupZoneRows,
  isInSetupZone,
  isPlayableCell,
  isValidPosition,
  positionKey,
  positionsEqual,
} from './board'
import { BOARD_COLS, BOARD_ROWS, SETUP_ZONE_DEPTH } from './constants'
import type { Piece, PieceRank, PlayerColor, Position } from './types'

function at(row: number, col: number): Position {
  return { row, col }
}

function makePiece(
  id: string,
  owner: PlayerColor,
  position: Position,
  rank: PieceRank = 'PRIVATE',
): Piece {
  return { id, owner, rank, position }
}

describe('board dimensions', () => {
  it('is 8 rows by 9 columns', () => {
    expect(BOARD_ROWS).toBe(8)
    expect(BOARD_COLS).toBe(9)
    expect(SETUP_ZONE_DEPTH).toBe(3)
  })
})

describe('isValidPosition', () => {
  it('accepts every cell on the board', () => {
    for (let row = 0; row < BOARD_ROWS; row += 1) {
      for (let col = 0; col < BOARD_COLS; col += 1) {
        expect(isValidPosition(at(row, col))).toBe(true)
      }
    }
  })

  it('accepts the four corners', () => {
    expect(isValidPosition(at(0, 0))).toBe(true)
    expect(isValidPosition(at(0, BOARD_COLS - 1))).toBe(true)
    expect(isValidPosition(at(BOARD_ROWS - 1, 0))).toBe(true)
    expect(isValidPosition(at(BOARD_ROWS - 1, BOARD_COLS - 1))).toBe(true)
  })

  it('rejects positions past the far edges', () => {
    expect(isValidPosition(at(BOARD_ROWS, 0))).toBe(false)
    expect(isValidPosition(at(0, BOARD_COLS))).toBe(false)
    expect(isValidPosition(at(BOARD_ROWS, BOARD_COLS))).toBe(false)
    expect(isValidPosition(at(999, 999))).toBe(false)
  })

  it('rejects negative coordinates', () => {
    expect(isValidPosition(at(-1, 0))).toBe(false)
    expect(isValidPosition(at(0, -1))).toBe(false)
    expect(isValidPosition(at(-1, -1))).toBe(false)
    expect(isValidPosition(at(-0.0001, 0))).toBe(false)
  })

  it('rejects non-integer coordinates', () => {
    expect(isValidPosition(at(1.5, 2))).toBe(false)
    expect(isValidPosition(at(1, 2.5))).toBe(false)
    expect(isValidPosition(at(0.1, 0.1))).toBe(false)
  })

  it('rejects NaN and infinities', () => {
    expect(isValidPosition(at(Number.NaN, 0))).toBe(false)
    expect(isValidPosition(at(0, Number.NaN))).toBe(false)
    expect(isValidPosition(at(Number.POSITIVE_INFINITY, 0))).toBe(false)
    expect(isValidPosition(at(0, Number.NEGATIVE_INFINITY))).toBe(false)
  })

  it('treats -0 as 0', () => {
    expect(isValidPosition(at(-0, -0))).toBe(true)
  })
})

describe('isPlayableCell', () => {
  it('has no blocked cells: every on-board cell is playable', () => {
    for (const cell of getAllCells()) {
      expect(isPlayableCell(cell)).toBe(true)
    }
    expect(isPlayableCell(at(-1, 0))).toBe(false)
  })
})

describe('positionsEqual', () => {
  it('compares by value, not identity', () => {
    expect(positionsEqual(at(3, 4), at(3, 4))).toBe(true)
    const shared = at(1, 1)
    expect(positionsEqual(shared, shared)).toBe(true)
  })

  it('distinguishes row from column', () => {
    expect(positionsEqual(at(3, 4), at(4, 3))).toBe(false)
    expect(positionsEqual(at(3, 4), at(3, 5))).toBe(false)
    expect(positionsEqual(at(3, 4), at(2, 4))).toBe(false)
  })
})

describe('positionKey', () => {
  it('produces a stable "row,col" key', () => {
    expect(positionKey(at(0, 0))).toBe('0,0')
    expect(positionKey(at(3, 4))).toBe('3,4')
    expect(positionKey(at(7, 8))).toBe('7,8')
  })

  it('is unique across all 72 cells', () => {
    const keys = getAllCells().map(positionKey)
    expect(new Set(keys).size).toBe(72)
  })

  it('does not confuse transposed coordinates', () => {
    expect(positionKey(at(1, 2))).not.toBe(positionKey(at(2, 1)))
  })
})

describe('setup zones', () => {
  it('gives BLUE rows 0-2', () => {
    expect(getSetupZoneRows('BLUE')).toEqual([0, 1, 2])
  })

  it('gives RED rows 5-7', () => {
    expect(getSetupZoneRows('RED')).toEqual([5, 6, 7])
  })

  it('leaves rows 3 and 4 neutral', () => {
    for (const color of ['RED', 'BLUE'] as const) {
      expect(getSetupZoneRows(color)).not.toContain(3)
      expect(getSetupZoneRows(color)).not.toContain(4)
    }
  })

  it('isInSetupZone accepts a player own rows', () => {
    for (const row of [0, 1, 2]) {
      expect(isInSetupZone(at(row, 4), 'BLUE')).toBe(true)
    }
    for (const row of [5, 6, 7]) {
      expect(isInSetupZone(at(row, 4), 'RED')).toBe(true)
    }
  })

  it('isInSetupZone rejects the opponent rows', () => {
    for (const row of [0, 1, 2]) {
      expect(isInSetupZone(at(row, 4), 'RED')).toBe(false)
    }
    for (const row of [5, 6, 7]) {
      expect(isInSetupZone(at(row, 4), 'BLUE')).toBe(false)
    }
  })

  it('isInSetupZone rejects the neutral middle for both colours', () => {
    for (const row of [3, 4]) {
      expect(isInSetupZone(at(row, 0), 'RED')).toBe(false)
      expect(isInSetupZone(at(row, 0), 'BLUE')).toBe(false)
    }
  })

  it('isInSetupZone rejects off-board positions', () => {
    expect(isInSetupZone(at(-1, 0), 'BLUE')).toBe(false)
    expect(isInSetupZone(at(0, -1), 'BLUE')).toBe(false)
    expect(isInSetupZone(at(0, BOARD_COLS), 'BLUE')).toBe(false)
    expect(isInSetupZone(at(1.5, 0), 'BLUE')).toBe(false)
  })

  it('getSetupZoneCells returns 27 distinct cells per colour', () => {
    for (const color of ['RED', 'BLUE'] as const) {
      const cells = getSetupZoneCells(color)
      expect(cells).toHaveLength(27)
      expect(new Set(cells.map(positionKey)).size).toBe(27)
      for (const cell of cells) {
        expect(isValidPosition(cell)).toBe(true)
        expect(isInSetupZone(cell, color)).toBe(true)
      }
    }
  })

  it('the two setup zones never overlap', () => {
    const red = new Set(getSetupZoneCells('RED').map(positionKey))
    const blue = new Set(getSetupZoneCells('BLUE').map(positionKey))
    for (const key of red) expect(blue.has(key)).toBe(false)
  })
})

describe('getAllCells', () => {
  it('returns all 72 cells exactly once', () => {
    const cells = getAllCells()
    expect(cells).toHaveLength(BOARD_ROWS * BOARD_COLS)
    expect(cells).toHaveLength(72)
    expect(new Set(cells.map(positionKey)).size).toBe(72)
  })

  it('is ordered row-major', () => {
    const cells = getAllCells()
    expect(cells[0]).toEqual(at(0, 0))
    expect(cells[1]).toEqual(at(0, 1))
    expect(cells[BOARD_COLS]).toEqual(at(1, 0))
    expect(cells[71]).toEqual(at(7, 8))
  })
})

describe('adjacency', () => {
  it('has exactly four orthogonal directions and no diagonals', () => {
    expect(MOVEMENT_DIRECTIONS).toHaveLength(4)
    for (const delta of MOVEMENT_DIRECTIONS) {
      expect(Math.abs(delta.row) + Math.abs(delta.col)).toBe(1)
    }
  })

  it('gives corners two neighbours', () => {
    const corners = [at(0, 0), at(0, BOARD_COLS - 1), at(BOARD_ROWS - 1, 0), at(BOARD_ROWS - 1, BOARD_COLS - 1)]
    for (const corner of corners) {
      expect(getAdjacentPositions(corner)).toHaveLength(2)
    }
  })

  it('gives non-corner edge cells three neighbours', () => {
    expect(getAdjacentPositions(at(0, 4))).toHaveLength(3)
    expect(getAdjacentPositions(at(BOARD_ROWS - 1, 4))).toHaveLength(3)
    expect(getAdjacentPositions(at(3, 0))).toHaveLength(3)
    expect(getAdjacentPositions(at(3, BOARD_COLS - 1))).toHaveLength(3)
  })

  it('gives interior cells four neighbours', () => {
    for (let row = 1; row < BOARD_ROWS - 1; row += 1) {
      for (let col = 1; col < BOARD_COLS - 1; col += 1) {
        expect(getAdjacentPositions(at(row, col))).toHaveLength(4)
      }
    }
  })

  it('never returns a diagonal neighbour', () => {
    const neighbours = getAdjacentPositions(at(4, 4))
    expect(neighbours.map(positionKey).sort()).toEqual(['3,4', '4,3', '4,5', '5,4'])
    for (const diagonal of [at(3, 3), at(3, 5), at(5, 3), at(5, 5)]) {
      expect(neighbours.some((n) => positionsEqual(n, diagonal))).toBe(false)
    }
  })

  it('never returns an off-board neighbour', () => {
    for (const cell of getAllCells()) {
      for (const neighbour of getAdjacentPositions(cell)) {
        expect(isValidPosition(neighbour)).toBe(true)
      }
    }
  })

  it('areAdjacent is true only for orthogonal steps of one', () => {
    expect(areAdjacent(at(3, 4), at(2, 4))).toBe(true)
    expect(areAdjacent(at(3, 4), at(4, 4))).toBe(true)
    expect(areAdjacent(at(3, 4), at(3, 3))).toBe(true)
    expect(areAdjacent(at(3, 4), at(3, 5))).toBe(true)
  })

  it('areAdjacent rejects diagonals, self, and long steps', () => {
    expect(areAdjacent(at(3, 4), at(4, 5))).toBe(false)
    expect(areAdjacent(at(3, 4), at(2, 3))).toBe(false)
    expect(areAdjacent(at(3, 4), at(3, 4))).toBe(false)
    expect(areAdjacent(at(3, 4), at(3, 6))).toBe(false)
    expect(areAdjacent(at(3, 4), at(5, 4))).toBe(false)
  })

  it('areAdjacent is symmetric', () => {
    for (const cell of getAllCells()) {
      for (const neighbour of getAdjacentPositions(cell)) {
        expect(areAdjacent(cell, neighbour)).toBe(true)
        expect(areAdjacent(neighbour, cell)).toBe(true)
      }
    }
  })
})

describe('buildOccupancy', () => {
  const pieces: readonly Piece[] = [
    makePiece('r1', 'RED', at(7, 0), 'FLAG'),
    makePiece('r2', 'RED', at(6, 3)),
    makePiece('b1', 'BLUE', at(0, 8), 'FLAG'),
  ]

  it('indexes every piece by its position key', () => {
    const occupancy = buildOccupancy(pieces)
    expect(occupancy.size).toBe(3)
    expect(occupancy.get('7,0')?.id).toBe('r1')
    expect(occupancy.get('6,3')?.id).toBe('r2')
    expect(occupancy.get('0,8')?.id).toBe('b1')
  })

  it('returns undefined for empty cells', () => {
    const occupancy = buildOccupancy(pieces)
    expect(occupancy.get('4,4')).toBeUndefined()
    expect(occupancy.get(positionKey(at(0, 0)))).toBeUndefined()
  })

  it('handles an empty board', () => {
    expect(buildOccupancy([]).size).toBe(0)
  })
})

describe('getPieceAt', () => {
  const pieces: readonly Piece[] = [
    makePiece('r1', 'RED', at(7, 0), 'FLAG'),
    makePiece('b1', 'BLUE', at(0, 8), 'SPY'),
  ]

  it('finds the piece standing on a cell', () => {
    expect(getPieceAt(pieces, at(7, 0))?.id).toBe('r1')
    expect(getPieceAt(pieces, at(0, 8))?.id).toBe('b1')
  })

  it('returns undefined for an empty cell', () => {
    expect(getPieceAt(pieces, at(4, 4))).toBeUndefined()
  })

  it('returns undefined for an off-board cell', () => {
    expect(getPieceAt(pieces, at(-1, -1))).toBeUndefined()
  })
})
