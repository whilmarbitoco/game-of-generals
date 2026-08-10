import { describe, expect, it } from 'vitest'

import { ALL_RANKS, ARMY_COMPOSITION, ARMY_SIZE, RANK_LABEL, RANK_SHORT_LABEL, RANK_STRENGTH } from './constants'
import {
  buildArmy,
  countByRank,
  findFlag,
  getArmyRanks,
  getPieceById,
  getPiecesOwnedBy,
  makePieceId,
  rankLabel,
  rankShortLabel,
  rankStrength,
} from './pieces'
import { createDefaultSetup } from './setup'
import type { ArmySetup, Piece, PieceRank, PlayerColor, Placement, Position } from './types'

function at(row: number, col: number): Position {
  return { row, col }
}

function makePiece(
  id: string,
  owner: PlayerColor,
  rank: PieceRank,
  position: Position = at(0, 0),
): Piece {
  return { id, owner, rank, position }
}

/** A setup that is well-formed enough for buildArmy without being a legal army. */
function setupOf(color: PlayerColor, placements: readonly Placement[]): ArmySetup {
  return { color, placements }
}

describe('getArmyRanks', () => {
  it('returns exactly 21 ranks', () => {
    expect(getArmyRanks()).toHaveLength(21)
    expect(getArmyRanks()).toHaveLength(ARMY_SIZE)
  })

  it('matches the authentic army composition exactly', () => {
    expect(countByRank(getArmyRanks())).toEqual({
      FLAG: 1,
      SPY: 2,
      PRIVATE: 6,
      SERGEANT: 1,
      SECOND_LIEUTENANT: 1,
      FIRST_LIEUTENANT: 1,
      CAPTAIN: 1,
      MAJOR: 1,
      LIEUTENANT_COLONEL: 1,
      COLONEL: 1,
      ONE_STAR_GENERAL: 1,
      TWO_STAR_GENERAL: 1,
      THREE_STAR_GENERAL: 1,
      FOUR_STAR_GENERAL: 1,
      FIVE_STAR_GENERAL: 1,
    })
  })

  it('agrees with ARMY_COMPOSITION for every rank', () => {
    const counts = countByRank(getArmyRanks())
    for (const rank of ALL_RANKS) {
      expect(counts[rank] ?? 0).toBe(ARMY_COMPOSITION[rank])
    }
  })

  it('contains no Stratego-only pieces', () => {
    const ranks = new Set<string>(getArmyRanks())
    expect(ranks.has('BOMB')).toBe(false)
    expect(ranks.has('MARSHAL')).toBe(false)
    expect(ranks.has('SCOUT')).toBe(false)
    expect(ranks.size).toBe(15)
  })

  it('is a fresh array each call (callers may sort it)', () => {
    const a = getArmyRanks()
    const b = getArmyRanks()
    expect(a).not.toBe(b)
    expect(a).toEqual(b)
  })
})

describe('makePieceId', () => {
  it('is a deterministic colour-rank-index triple', () => {
    expect(makePieceId('RED', 'PRIVATE', 3)).toBe('RED-PRIVATE-3')
    expect(makePieceId('BLUE', 'FLAG', 0)).toBe('BLUE-FLAG-0')
  })
})

describe('buildArmy', () => {
  const redSetup = createDefaultSetup('RED')

  it('produces one piece per placement', () => {
    expect(buildArmy(redSetup)).toHaveLength(21)
  })

  it('is deterministic: the same setup always yields identical pieces', () => {
    expect(buildArmy(redSetup)).toEqual(buildArmy(createDefaultSetup('RED')))
  })

  it('assigns unique ids', () => {
    const ids = buildArmy(redSetup).map((piece) => piece.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('numbers duplicate ranks from zero in placement order', () => {
    const army = buildArmy(
      setupOf('RED', [
        { rank: 'PRIVATE', position: at(7, 0) },
        { rank: 'SPY', position: at(7, 1) },
        { rank: 'PRIVATE', position: at(7, 2) },
        { rank: 'SPY', position: at(7, 3) },
        { rank: 'PRIVATE', position: at(7, 4) },
      ]),
    )
    expect(army.map((piece) => piece.id)).toEqual([
      'RED-PRIVATE-0',
      'RED-SPY-0',
      'RED-PRIVATE-1',
      'RED-SPY-1',
      'RED-PRIVATE-2',
    ])
  })

  it('stamps ownership and preserves positions and ranks', () => {
    const army = buildArmy(redSetup)
    for (const piece of army) {
      expect(piece.owner).toBe('RED')
    }
    for (const [index, placement] of redSetup.placements.entries()) {
      const piece = army[index]!
      expect(piece.rank).toBe(placement.rank)
      expect(piece.position).toEqual(placement.position)
    }
  })

  it('gives the two colours disjoint id namespaces', () => {
    const redIds = new Set(buildArmy(createDefaultSetup('RED')).map((p) => p.id))
    const blueIds = buildArmy(createDefaultSetup('BLUE')).map((p) => p.id)
    for (const id of blueIds) expect(redIds.has(id)).toBe(false)
  })

  it('handles an empty setup', () => {
    expect(buildArmy(setupOf('BLUE', []))).toEqual([])
  })
})

describe('countByRank', () => {
  it('counts an empty list as an empty record', () => {
    expect(countByRank([])).toEqual({})
  })

  it('counts repeats', () => {
    expect(countByRank(['SPY', 'SPY', 'PRIVATE'])).toEqual({ SPY: 2, PRIVATE: 1 })
  })

  it('omits ranks that never appear', () => {
    expect(countByRank(['FLAG'])).toEqual({ FLAG: 1 })
    expect(countByRank(['FLAG'])['SPY']).toBeUndefined()
  })
})

describe('findFlag', () => {
  const pieces: readonly Piece[] = [
    makePiece('RED-PRIVATE-0', 'RED', 'PRIVATE', at(7, 1)),
    makePiece('RED-FLAG-0', 'RED', 'FLAG', at(7, 0)),
    makePiece('BLUE-FLAG-0', 'BLUE', 'FLAG', at(0, 0)),
    makePiece('BLUE-SPY-0', 'BLUE', 'SPY', at(0, 1)),
  ]

  it('finds the flag of the requested colour', () => {
    expect(findFlag(pieces, 'RED')?.id).toBe('RED-FLAG-0')
    expect(findFlag(pieces, 'BLUE')?.id).toBe('BLUE-FLAG-0')
  })

  it('returns undefined once the flag has been captured', () => {
    const withoutRedFlag = pieces.filter((piece) => piece.id !== 'RED-FLAG-0')
    expect(findFlag(withoutRedFlag, 'RED')).toBeUndefined()
    expect(findFlag(withoutRedFlag, 'BLUE')?.id).toBe('BLUE-FLAG-0')
  })

  it('never returns the opponent flag', () => {
    expect(findFlag(pieces, 'RED')?.owner).toBe('RED')
    expect(findFlag(pieces, 'BLUE')?.owner).toBe('BLUE')
  })

  it('returns undefined for an empty board', () => {
    expect(findFlag([], 'RED')).toBeUndefined()
  })
})

describe('getPiecesOwnedBy', () => {
  const pieces: readonly Piece[] = [
    ...buildArmy(createDefaultSetup('RED')),
    ...buildArmy(createDefaultSetup('BLUE')),
  ]

  it('partitions the board by owner', () => {
    const red = getPiecesOwnedBy(pieces, 'RED')
    const blue = getPiecesOwnedBy(pieces, 'BLUE')
    expect(red).toHaveLength(21)
    expect(blue).toHaveLength(21)
    expect(red.length + blue.length).toBe(pieces.length)
  })

  it('returns only pieces of the requested colour', () => {
    for (const piece of getPiecesOwnedBy(pieces, 'BLUE')) {
      expect(piece.owner).toBe('BLUE')
    }
  })

  it('returns an empty list when the colour has no pieces', () => {
    expect(getPiecesOwnedBy(getPiecesOwnedBy(pieces, 'RED'), 'BLUE')).toEqual([])
  })
})

describe('getPieceById', () => {
  const pieces = buildArmy(createDefaultSetup('RED'))

  it('finds a known piece', () => {
    expect(getPieceById(pieces, 'RED-FLAG-0')?.rank).toBe('FLAG')
  })

  it('returns undefined for an unknown id', () => {
    expect(getPieceById(pieces, 'RED-FLAG-9')).toBeUndefined()
    expect(getPieceById(pieces, '')).toBeUndefined()
  })
})

describe('rank display helpers', () => {
  it('exposes a label and short label for every rank', () => {
    for (const rank of ALL_RANKS) {
      expect(rankLabel(rank)).toBe(RANK_LABEL[rank])
      expect(rankShortLabel(rank)).toBe(RANK_SHORT_LABEL[rank])
      expect(rankLabel(rank).length).toBeGreaterThan(0)
      expect(rankShortLabel(rank)).toHaveLength(3)
    }
  })

  it('exposes the strength ladder', () => {
    for (const rank of ALL_RANKS) {
      expect(rankStrength(rank)).toBe(RANK_STRENGTH[rank])
    }
    expect(rankStrength('FLAG')).toBeLessThan(rankStrength('PRIVATE'))
    expect(rankStrength('SPY')).toBeGreaterThan(rankStrength('FIVE_STAR_GENERAL'))
  })
})
