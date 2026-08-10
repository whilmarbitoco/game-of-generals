import { describe, expect, it } from 'vitest'

import { attackerAdvances, eliminatedIds, resolveCombat, resolveRanks } from './combat'
import type { RankOutcome } from './combat'
import { ALL_RANKS, RANK_STRENGTH } from './constants'
import type { CombatResult, Piece, PieceRank, PlayerColor, Position } from './types'

/**
 * An independent restatement of the combat rules.
 *
 * Deliberately written from the ruleset rather than derived from `resolveRanks`
 * -- comparing the engine against itself would prove nothing. The rank ladder is
 * re-declared locally too, so a corrupted RANK_STRENGTH table would be caught
 * instead of silently agreeing with the engine.
 */
const LADDER: readonly PieceRank[] = [
  'FLAG',
  'PRIVATE',
  'SERGEANT',
  'SECOND_LIEUTENANT',
  'FIRST_LIEUTENANT',
  'CAPTAIN',
  'MAJOR',
  'LIEUTENANT_COLONEL',
  'COLONEL',
  'ONE_STAR_GENERAL',
  'TWO_STAR_GENERAL',
  'THREE_STAR_GENERAL',
  'FOUR_STAR_GENERAL',
  'FIVE_STAR_GENERAL',
  'SPY',
]

function strength(rank: PieceRank): number {
  const index = LADDER.indexOf(rank)
  if (index < 0) throw new Error(`rank missing from the local ladder: ${rank}`)
  return index
}

function expectedOutcome(attacker: PieceRank, defender: PieceRank): RankOutcome {
  // 1. Flag vs Flag -> the challenger wins.
  if (attacker === 'FLAG' && defender === 'FLAG') return 'ATTACKER'
  // 2. Capturing a flag always succeeds.
  if (defender === 'FLAG') return 'ATTACKER'
  // 3. A flag that challenges anything else loses.
  if (attacker === 'FLAG') return 'DEFENDER'
  // 4. Spy vs Spy -> mutual destruction.
  if (attacker === 'SPY' && defender === 'SPY') return 'BOTH_ELIMINATED'
  // 5-6. The spy beats every officer but falls to a private, either direction.
  if (attacker === 'SPY') return defender === 'PRIVATE' ? 'DEFENDER' : 'ATTACKER'
  if (defender === 'SPY') return attacker === 'PRIVATE' ? 'ATTACKER' : 'DEFENDER'
  // 7. Equal ranks -> mutual destruction.
  if (attacker === defender) return 'BOTH_ELIMINATED'
  // 8. Otherwise the stronger rank survives.
  return strength(attacker) > strength(defender) ? 'ATTACKER' : 'DEFENDER'
}

const ORIGIN: Position = { row: 3, col: 4 }

function makePiece(
  id: string,
  rank: PieceRank,
  owner: PlayerColor = 'RED',
  position: Position = ORIGIN,
): Piece {
  return { id, owner, rank, position }
}

function expectedResult(attacker: Piece, defender: Piece): CombatResult {
  switch (expectedOutcome(attacker.rank, defender.rank)) {
    case 'ATTACKER':
      return { type: 'ATTACKER_WINS', winnerId: attacker.id, loserId: defender.id }
    case 'DEFENDER':
      return { type: 'DEFENDER_WINS', winnerId: defender.id, loserId: attacker.id }
    case 'BOTH_ELIMINATED':
      return { type: 'BOTH_ELIMINATED', attackerId: attacker.id, defenderId: defender.id }
  }
}

describe('the local expectation table itself', () => {
  it('covers all 15 ranks exactly once', () => {
    expect(LADDER).toHaveLength(15)
    expect(new Set(LADDER).size).toBe(15)
    expect([...ALL_RANKS].sort()).toEqual([...LADDER].sort())
  })

  it('agrees with the engine RANK_STRENGTH ordering', () => {
    for (const rank of LADDER) {
      expect(strength(rank)).toBe(RANK_STRENGTH[rank])
    }
  })
})

describe('resolveRanks -- exhaustive 15x15 matrix', () => {
  it('enumerates exactly 225 ordered rank pairs', () => {
    const pairs = ALL_RANKS.flatMap((a) => ALL_RANKS.map((d) => `${a}>${d}`))
    expect(pairs).toHaveLength(225)
    expect(new Set(pairs).size).toBe(225)
  })

  for (const attacker of ALL_RANKS) {
    for (const defender of ALL_RANKS) {
      it(`${attacker} attacks ${defender}`, () => {
        expect(resolveRanks(attacker, defender)).toBe(expectedOutcome(attacker, defender))

        const attackingPiece = makePiece('A', attacker, 'RED')
        const defendingPiece = makePiece('D', defender, 'BLUE')
        expect(resolveCombat(attackingPiece, defendingPiece)).toEqual(
          expectedResult(attackingPiece, defendingPiece),
        )
      })
    }
  }

  it('is total: every pair resolves to one of the three outcomes', () => {
    const seen = new Set<RankOutcome>()
    for (const attacker of ALL_RANKS) {
      for (const defender of ALL_RANKS) {
        const outcome = resolveRanks(attacker, defender)
        expect(['ATTACKER', 'DEFENDER', 'BOTH_ELIMINATED']).toContain(outcome)
        seen.add(outcome)
      }
    }
    expect(seen.size).toBe(3)
  })

  it('is symmetric in the sense that swapping sides swaps the winner', () => {
    for (const a of ALL_RANKS) {
      for (const d of ALL_RANKS) {
        const forward = resolveRanks(a, d)
        const backward = resolveRanks(d, a)
        if (forward === 'BOTH_ELIMINATED') {
          expect(backward).toBe('BOTH_ELIMINATED')
          continue
        }
        // Flag-vs-anything is the one intentionally asymmetric rule: whoever
        // initiates against a flag wins, so both directions favour the attacker.
        if (a === 'FLAG' || d === 'FLAG') continue
        const forwardWinner = forward === 'ATTACKER' ? a : d
        const backwardWinner = backward === 'ATTACKER' ? d : a
        expect(forwardWinner).toBe(backwardWinner)
      }
    }
  })
})

describe('named combat rules', () => {
  it('spy beats the five-star general in both directions', () => {
    expect(resolveRanks('SPY', 'FIVE_STAR_GENERAL')).toBe('ATTACKER')
    expect(resolveRanks('FIVE_STAR_GENERAL', 'SPY')).toBe('DEFENDER')
  })

  it('spy beats every officer above private', () => {
    for (const rank of ALL_RANKS) {
      if (rank === 'SPY' || rank === 'PRIVATE' || rank === 'FLAG') continue
      expect(resolveRanks('SPY', rank)).toBe('ATTACKER')
      expect(resolveRanks(rank, 'SPY')).toBe('DEFENDER')
    }
  })

  it('private beats spy in both directions', () => {
    expect(resolveRanks('PRIVATE', 'SPY')).toBe('ATTACKER')
    expect(resolveRanks('SPY', 'PRIVATE')).toBe('DEFENDER')

    const privateAttacks = resolveCombat(
      makePiece('pvt', 'PRIVATE', 'RED'),
      makePiece('spy', 'SPY', 'BLUE'),
    )
    expect(privateAttacks).toEqual({ type: 'ATTACKER_WINS', winnerId: 'pvt', loserId: 'spy' })

    const spyAttacks = resolveCombat(
      makePiece('spy', 'SPY', 'RED'),
      makePiece('pvt', 'PRIVATE', 'BLUE'),
    )
    expect(spyAttacks).toEqual({ type: 'DEFENDER_WINS', winnerId: 'pvt', loserId: 'spy' })
  })

  it('spy vs spy eliminates both', () => {
    expect(resolveRanks('SPY', 'SPY')).toBe('BOTH_ELIMINATED')
    expect(
      resolveCombat(makePiece('red-spy', 'SPY', 'RED'), makePiece('blue-spy', 'SPY', 'BLUE')),
    ).toEqual({ type: 'BOTH_ELIMINATED', attackerId: 'red-spy', defenderId: 'blue-spy' })
  })

  it('flag vs flag: the attacking flag wins', () => {
    expect(resolveRanks('FLAG', 'FLAG')).toBe('ATTACKER')
    expect(
      resolveCombat(makePiece('red-flag', 'FLAG', 'RED'), makePiece('blue-flag', 'FLAG', 'BLUE')),
    ).toEqual({ type: 'ATTACKER_WINS', winnerId: 'red-flag', loserId: 'blue-flag' })
  })

  it('any piece capturing a flag wins', () => {
    for (const rank of ALL_RANKS) {
      expect(resolveRanks(rank, 'FLAG')).toBe('ATTACKER')
      expect(
        resolveCombat(makePiece('a', rank, 'RED'), makePiece('flag', 'FLAG', 'BLUE')),
      ).toEqual({ type: 'ATTACKER_WINS', winnerId: 'a', loserId: 'flag' })
    }
  })

  it('a flag attacking a private loses', () => {
    expect(resolveRanks('FLAG', 'PRIVATE')).toBe('DEFENDER')
    expect(
      resolveCombat(makePiece('flag', 'FLAG', 'RED'), makePiece('pvt', 'PRIVATE', 'BLUE')),
    ).toEqual({ type: 'DEFENDER_WINS', winnerId: 'pvt', loserId: 'flag' })
  })

  it('a flag attacking anything that is not a flag loses', () => {
    for (const rank of ALL_RANKS) {
      if (rank === 'FLAG') continue
      expect(resolveRanks('FLAG', rank)).toBe('DEFENDER')
    }
  })

  it('equal officers eliminate each other', () => {
    for (const rank of ALL_RANKS) {
      if (rank === 'FLAG') continue
      expect(resolveRanks(rank, rank)).toBe('BOTH_ELIMINATED')
    }
    expect(resolveRanks('MAJOR', 'MAJOR')).toBe('BOTH_ELIMINATED')
    expect(resolveRanks('CAPTAIN', 'CAPTAIN')).toBe('BOTH_ELIMINATED')
  })

  it('a general beats a colonel from either side of the challenge', () => {
    expect(resolveRanks('ONE_STAR_GENERAL', 'COLONEL')).toBe('ATTACKER')
    expect(resolveRanks('COLONEL', 'ONE_STAR_GENERAL')).toBe('DEFENDER')
    expect(resolveRanks('FIVE_STAR_GENERAL', 'COLONEL')).toBe('ATTACKER')
    expect(resolveRanks('COLONEL', 'FIVE_STAR_GENERAL')).toBe('DEFENDER')
  })

  it('the officer ladder is strictly ordered', () => {
    const officers = LADDER.filter((rank) => rank !== 'FLAG' && rank !== 'SPY')
    for (let i = 0; i < officers.length; i += 1) {
      for (let j = 0; j < officers.length; j += 1) {
        const a = officers[i]!
        const b = officers[j]!
        if (i === j) {
          expect(resolveRanks(a, b)).toBe('BOTH_ELIMINATED')
        } else {
          expect(resolveRanks(a, b)).toBe(i > j ? 'ATTACKER' : 'DEFENDER')
        }
      }
    }
  })

  it('every rank loses to something: there is no invincible piece', () => {
    for (const rank of ALL_RANKS) {
      const beatable = ALL_RANKS.some((other) => resolveRanks(other, rank) !== 'DEFENDER')
      expect(beatable).toBe(true)
    }
  })
})

describe('resolveCombat piece identity', () => {
  it('maps ATTACKER to ATTACKER_WINS with the right ids', () => {
    expect(
      resolveCombat(makePiece('a1', 'COLONEL', 'RED'), makePiece('d1', 'MAJOR', 'BLUE')),
    ).toEqual({ type: 'ATTACKER_WINS', winnerId: 'a1', loserId: 'd1' })
  })

  it('maps DEFENDER to DEFENDER_WINS with the right ids', () => {
    expect(
      resolveCombat(makePiece('a1', 'MAJOR', 'RED'), makePiece('d1', 'COLONEL', 'BLUE')),
    ).toEqual({ type: 'DEFENDER_WINS', winnerId: 'd1', loserId: 'a1' })
  })

  it('never reports a rank in the result payload', () => {
    const result = resolveCombat(
      makePiece('a1', 'FIVE_STAR_GENERAL', 'RED'),
      makePiece('d1', 'PRIVATE', 'BLUE'),
    )
    const payload = JSON.stringify(result)
    expect(payload).not.toContain('FIVE_STAR_GENERAL')
    expect(payload).not.toContain('PRIVATE')
  })

  it('ignores piece ownership: an own-colour challenge still resolves by rank', () => {
    expect(
      resolveCombat(makePiece('a', 'MAJOR', 'RED'), makePiece('d', 'CAPTAIN', 'RED')),
    ).toEqual({ type: 'ATTACKER_WINS', winnerId: 'a', loserId: 'd' })
  })
})

describe('eliminatedIds', () => {
  it('removes only the loser on ATTACKER_WINS', () => {
    const result: CombatResult = { type: 'ATTACKER_WINS', winnerId: 'w', loserId: 'l' }
    expect(eliminatedIds(result)).toEqual(['l'])
  })

  it('removes only the loser on DEFENDER_WINS', () => {
    const result: CombatResult = { type: 'DEFENDER_WINS', winnerId: 'w', loserId: 'l' }
    expect(eliminatedIds(result)).toEqual(['l'])
  })

  it('removes both on BOTH_ELIMINATED', () => {
    const result: CombatResult = { type: 'BOTH_ELIMINATED', attackerId: 'a', defenderId: 'd' }
    expect(eliminatedIds(result)).toEqual(['a', 'd'])
  })
})

describe('attackerAdvances', () => {
  it('is true only for ATTACKER_WINS', () => {
    expect(attackerAdvances({ type: 'ATTACKER_WINS', winnerId: 'w', loserId: 'l' })).toBe(true)
    expect(attackerAdvances({ type: 'DEFENDER_WINS', winnerId: 'w', loserId: 'l' })).toBe(false)
    expect(attackerAdvances({ type: 'BOTH_ELIMINATED', attackerId: 'a', defenderId: 'd' })).toBe(
      false,
    )
  })
})
