import { describe, expect, it } from 'vitest'

import { getSetupZoneCells, isInSetupZone, isValidPosition, positionKey } from './board'
import { ARMY_SIZE } from './constants'
import { countByRank, findFlag, getArmyRanks, getPiecesOwnedBy } from './pieces'
import { createDefaultSetup, createInitialState, createRandomSetup, validateSetup } from './setup'
import type { ArmySetup, Placement, PlayerColor, Position, SetupError, SetupValidation } from './types'

const COLORS: readonly PlayerColor[] = ['RED', 'BLUE']

function at(row: number, col: number): Position {
  return { row, col }
}

function errorsOf(validation: SetupValidation): readonly SetupError[] {
  if (validation.valid) throw new Error('expected this setup to be rejected, but it was accepted')
  return validation.errors
}

function codesOf(validation: SetupValidation): readonly string[] {
  return errorsOf(validation).map((error) => error.code)
}

/** Copy a setup, replacing the placement at `index`. */
function withPlacement(setup: ArmySetup, index: number, placement: Placement): ArmySetup {
  const placements = [...setup.placements]
  placements[index] = placement
  return { ...setup, placements }
}

/** A tiny, fully deterministic PRNG so shuffles are reproducible under test. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('validateSetup — the happy path', () => {
  for (const color of COLORS) {
    it(`accepts createDefaultSetup for ${color}`, () => {
      const setup = createDefaultSetup(color)
      expect(setup.color).toBe(color)
      expect(setup.placements).toHaveLength(ARMY_SIZE)
      expect(validateSetup(setup)).toEqual({ valid: true })
    })

    it(`places every ${color} piece inside its own zone on a distinct cell`, () => {
      const setup = createDefaultSetup(color)
      const keys = setup.placements.map((placement) => positionKey(placement.position))
      expect(new Set(keys).size).toBe(ARMY_SIZE)
      for (const placement of setup.placements) {
        expect(isInSetupZone(placement.position, color)).toBe(true)
      }
    })

    it(`tucks the ${color} flag onto the back rank`, () => {
      const setup = createDefaultSetup(color)
      const flag = setup.placements.find((placement) => placement.rank === 'FLAG')
      expect(flag).toBeDefined()
      expect(flag!.position.row).toBe(color === 'RED' ? 7 : 0)
    })

    it(`is deterministic for ${color}`, () => {
      expect(createDefaultSetup(color)).toEqual(createDefaultSetup(color))
    })
  }

  it('leaves six of the 27 setup cells empty', () => {
    const setup = createDefaultSetup('RED')
    const used = new Set(setup.placements.map((p) => positionKey(p.position)))
    const zone = getSetupZoneCells('RED')
    expect(zone.length - used.size).toBe(6)
  })
})

describe('validateSetup — rejections', () => {
  it('rejects too few pieces', () => {
    const setup = createDefaultSetup('RED')
    const short: ArmySetup = { ...setup, placements: setup.placements.slice(0, 20) }
    const errors = errorsOf(validateSetup(short))
    expect(errors).toContainEqual({ code: 'WRONG_PIECE_COUNT', expected: 21, received: 20 })
  })

  it('rejects too many pieces', () => {
    const setup = createDefaultSetup('RED')
    const extra: ArmySetup = {
      ...setup,
      placements: [...setup.placements, { rank: 'PRIVATE', position: at(5, 8) }],
    }
    const errors = errorsOf(validateSetup(extra))
    expect(errors).toContainEqual({ code: 'WRONG_PIECE_COUNT', expected: 21, received: 22 })
  })

  it('rejects three spies and no flag', () => {
    const setup = createDefaultSetup('RED')
    const flagIndex = setup.placements.findIndex((placement) => placement.rank === 'FLAG')
    expect(flagIndex).toBeGreaterThanOrEqual(0)
    const mutated = withPlacement(setup, flagIndex, {
      rank: 'SPY',
      position: setup.placements[flagIndex]!.position,
    })

    const errors = errorsOf(validateSetup(mutated))
    // The count is still 21, so only the composition is wrong.
    expect(codesOf(validateSetup(mutated))).not.toContain('WRONG_PIECE_COUNT')
    expect(errors).toContainEqual({
      code: 'WRONG_ARMY_COMPOSITION',
      rank: 'FLAG',
      expected: 1,
      received: 0,
    })
    expect(errors).toContainEqual({
      code: 'WRONG_ARMY_COMPOSITION',
      rank: 'SPY',
      expected: 2,
      received: 3,
    })
  })

  it('rejects a missing officer rank', () => {
    const setup = createDefaultSetup('BLUE')
    const index = setup.placements.findIndex((placement) => placement.rank === 'COLONEL')
    const mutated = withPlacement(setup, index, {
      rank: 'PRIVATE',
      position: setup.placements[index]!.position,
    })
    const errors = errorsOf(validateSetup(mutated))
    expect(errors).toContainEqual({
      code: 'WRONG_ARMY_COMPOSITION',
      rank: 'COLONEL',
      expected: 1,
      received: 0,
    })
    expect(errors).toContainEqual({
      code: 'WRONG_ARMY_COMPOSITION',
      rank: 'PRIVATE',
      expected: 6,
      received: 7,
    })
  })

  it('rejects an off-board position', () => {
    const setup = createDefaultSetup('RED')
    const mutated = withPlacement(setup, 0, { rank: setup.placements[0]!.rank, position: at(8, 0) })
    expect(errorsOf(validateSetup(mutated))).toContainEqual({
      code: 'POSITION_OFF_BOARD',
      position: at(8, 0),
    })
  })

  it('rejects negative and fractional coordinates as off-board', () => {
    const setup = createDefaultSetup('RED')
    for (const bad of [at(-1, 0), at(0, -1), at(1.5, 2)]) {
      const mutated = withPlacement(setup, 0, { rank: setup.placements[0]!.rank, position: bad })
      expect(errorsOf(validateSetup(mutated))).toContainEqual({
        code: 'POSITION_OFF_BOARD',
        position: bad,
      })
    }
  })

  it('does not also report an off-board cell as outside the setup zone', () => {
    const setup = createDefaultSetup('RED')
    const mutated = withPlacement(setup, 0, { rank: setup.placements[0]!.rank, position: at(9, 9) })
    expect(codesOf(validateSetup(mutated))).toEqual(['POSITION_OFF_BOARD'])
  })

  it("rejects a position inside the OPPONENT's setup zone", () => {
    const redInBlueZone = withPlacement(createDefaultSetup('RED'), 0, {
      rank: createDefaultSetup('RED').placements[0]!.rank,
      position: at(0, 0),
    })
    expect(errorsOf(validateSetup(redInBlueZone))).toContainEqual({
      code: 'POSITION_OUTSIDE_SETUP_ZONE',
      position: at(0, 0),
    })

    const blueInRedZone = withPlacement(createDefaultSetup('BLUE'), 0, {
      rank: createDefaultSetup('BLUE').placements[0]!.rank,
      position: at(7, 8),
    })
    expect(errorsOf(validateSetup(blueInRedZone))).toContainEqual({
      code: 'POSITION_OUTSIDE_SETUP_ZONE',
      position: at(7, 8),
    })
  })

  it('rejects a position in the neutral middle rows', () => {
    const setup = createDefaultSetup('RED')
    const mutated = withPlacement(setup, 0, { rank: setup.placements[0]!.rank, position: at(4, 4) })
    expect(errorsOf(validateSetup(mutated))).toContainEqual({
      code: 'POSITION_OUTSIDE_SETUP_ZONE',
      position: at(4, 4),
    })
  })

  it('rejects duplicate positions', () => {
    const setup = createDefaultSetup('RED')
    const duplicated = setup.placements[0]!.position
    const mutated = withPlacement(setup, 1, { rank: setup.placements[1]!.rank, position: duplicated })
    const errors = errorsOf(validateSetup(mutated))
    expect(errors).toContainEqual({ code: 'DUPLICATE_POSITION', position: duplicated })
    expect(errors.filter((error) => error.code === 'DUPLICATE_POSITION')).toHaveLength(1)
  })

  it('reports one duplicate error per extra occupant of a cell', () => {
    const setup = createDefaultSetup('RED')
    const shared = setup.placements[0]!.position
    let mutated = withPlacement(setup, 1, { rank: setup.placements[1]!.rank, position: shared })
    mutated = withPlacement(mutated, 2, { rank: setup.placements[2]!.rank, position: shared })
    const duplicates = errorsOf(validateSetup(mutated)).filter(
      (error) => error.code === 'DUPLICATE_POSITION',
    )
    expect(duplicates).toHaveLength(2)
  })

  it('reports every simultaneous error at once', () => {
    // 20 pieces (wrong count), no flag, three spies, one off-board cell,
    // one cell in the opponent zone, and one duplicated cell.
    const placements: Placement[] = [
      { rank: 'SPY', position: at(7, 0) },
      { rank: 'SPY', position: at(7, 1) },
      { rank: 'SPY', position: at(7, 2) },
      { rank: 'PRIVATE', position: at(7, 3) },
      { rank: 'PRIVATE', position: at(7, 3) },
      { rank: 'PRIVATE', position: at(99, 99) },
      { rank: 'PRIVATE', position: at(0, 0) },
      { rank: 'PRIVATE', position: at(7, 4) },
      { rank: 'PRIVATE', position: at(7, 5) },
      { rank: 'SERGEANT', position: at(7, 6) },
      { rank: 'SECOND_LIEUTENANT', position: at(7, 7) },
      { rank: 'FIRST_LIEUTENANT', position: at(7, 8) },
      { rank: 'CAPTAIN', position: at(6, 0) },
      { rank: 'MAJOR', position: at(6, 1) },
      { rank: 'LIEUTENANT_COLONEL', position: at(6, 2) },
      { rank: 'COLONEL', position: at(6, 3) },
      { rank: 'ONE_STAR_GENERAL', position: at(6, 4) },
      { rank: 'TWO_STAR_GENERAL', position: at(6, 5) },
      { rank: 'THREE_STAR_GENERAL', position: at(6, 6) },
      { rank: 'FOUR_STAR_GENERAL', position: at(6, 7) },
    ]
    const codes = codesOf(validateSetup({ color: 'RED', placements }))
    expect(codes).toContain('WRONG_PIECE_COUNT')
    expect(codes).toContain('WRONG_ARMY_COMPOSITION')
    expect(codes).toContain('POSITION_OFF_BOARD')
    expect(codes).toContain('POSITION_OUTSIDE_SETUP_ZONE')
    expect(codes).toContain('DUPLICATE_POSITION')
    expect(new Set(codes).size).toBe(5)
  })

  it('rejects a completely empty setup', () => {
    const codes = codesOf(validateSetup({ color: 'RED', placements: [] }))
    expect(codes).toContain('WRONG_PIECE_COUNT')
    // One composition error for each of the 15 missing ranks.
    expect(codes.filter((code) => code === 'WRONG_ARMY_COMPOSITION')).toHaveLength(15)
  })
})

describe('createRandomSetup', () => {
  for (const color of COLORS) {
    it(`produces a valid ${color} setup from a seeded generator`, () => {
      const setup = createRandomSetup(color, mulberry32(1234))
      expect(setup.color).toBe(color)
      expect(setup.placements).toHaveLength(ARMY_SIZE)
      expect(validateSetup(setup)).toEqual({ valid: true })
      for (const placement of setup.placements) {
        expect(isValidPosition(placement.position)).toBe(true)
        expect(isInSetupZone(placement.position, color)).toBe(true)
      }
    })
  }

  it('is reproducible for the same seed', () => {
    expect(createRandomSetup('RED', mulberry32(42))).toEqual(createRandomSetup('RED', mulberry32(42)))
    expect(createRandomSetup('BLUE', mulberry32(7))).toEqual(createRandomSetup('BLUE', mulberry32(7)))
  })

  it('produces different arrangements for different seeds', () => {
    const a = createRandomSetup('RED', mulberry32(1))
    const b = createRandomSetup('RED', mulberry32(2))
    expect(a).not.toEqual(b)
  })

  it('keeps the army composition intact regardless of the shuffle', () => {
    for (let seed = 0; seed < 25; seed += 1) {
      const setup = createRandomSetup('BLUE', mulberry32(seed))
      expect(countByRank(setup.placements.map((p) => p.rank))).toEqual(
        countByRank(getArmyRanks()),
      )
      expect(validateSetup(setup).valid).toBe(true)
    }
  })

  it('never reuses a cell', () => {
    const setup = createRandomSetup('RED', mulberry32(99))
    const keys = setup.placements.map((p) => positionKey(p.position))
    expect(new Set(keys).size).toBe(ARMY_SIZE)
  })

  it('never calls a random source of its own (all randomness is injected)', () => {
    let calls = 0
    const counting = (): number => {
      calls += 1
      return 0.5
    }
    createRandomSetup('RED', counting)
    // 27 cells shuffled: 26 swaps.
    expect(calls).toBe(26)
  })
})

describe('createInitialState', () => {
  const state = createInitialState(createDefaultSetup('RED'), createDefaultSetup('BLUE'))

  it('starts with 42 pieces, 21 per side', () => {
    expect(state.pieces).toHaveLength(42)
    expect(getPiecesOwnedBy(state.pieces, 'RED')).toHaveLength(21)
    expect(getPiecesOwnedBy(state.pieces, 'BLUE')).toHaveLength(21)
  })

  it('gives RED the first move on turn 1 with the game playing', () => {
    expect(state.turn).toBe('RED')
    expect(state.turnNumber).toBe(1)
    expect(state.status).toBe('PLAYING')
    expect(state.pendingFlagRun).toBeNull()
    expect(state.result).toBeNull()
  })

  it('gives both sides a flag', () => {
    expect(findFlag(state.pieces, 'RED')).toBeDefined()
    expect(findFlag(state.pieces, 'BLUE')).toBeDefined()
  })

  it('places no two pieces on the same cell', () => {
    const keys = state.pieces.map((piece) => positionKey(piece.position))
    expect(new Set(keys).size).toBe(42)
  })

  it('leaves rows 3 and 4 empty at the start', () => {
    expect(state.pieces.some((piece) => piece.position.row === 3)).toBe(false)
    expect(state.pieces.some((piece) => piece.position.row === 4)).toBe(false)
  })

  it('gives every piece a unique id', () => {
    expect(new Set(state.pieces.map((piece) => piece.id)).size).toBe(42)
  })

  it('is deterministic', () => {
    expect(createInitialState(createDefaultSetup('RED'), createDefaultSetup('BLUE'))).toEqual(state)
  })

  it('works with randomly generated armies too', () => {
    const random = createInitialState(
      createRandomSetup('RED', mulberry32(5)),
      createRandomSetup('BLUE', mulberry32(6)),
    )
    expect(random.pieces).toHaveLength(42)
    expect(new Set(random.pieces.map((piece) => positionKey(piece.position))).size).toBe(42)
  })
})
