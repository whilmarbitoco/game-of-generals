import { RANK_STRENGTH } from './constants'
import type { CombatResult, Piece, PieceRank } from './types'

/**
 * The challenge resolver.
 *
 * In Game of the Generals a player who moves onto an occupied enemy cell
 * "challenges" it. An arbiter compares the two ranks privately and removes the
 * loser; neither rank is announced. This function is that arbiter.
 *
 * Rules, in strict precedence order:
 *
 *   1. Flag vs Flag        -> the challenger wins.
 *   2. Defender is a Flag  -> attacker wins (and the game ends; see victory.ts).
 *   3. Attacker is a Flag  -> the flag loses to anything that is not a flag.
 *   4. Spy vs Spy          -> both eliminated (equal ranks).
 *   5. Spy vs Private      -> the Private wins, whichever side initiated.
 *   6. Spy vs anything     -> the Spy wins.
 *   7. Equal ranks         -> both eliminated.
 *   8. Otherwise           -> the higher rank wins.
 *
 * Deterministic and total: every one of the 225 ordered rank pairs resolves.
 */
export function resolveCombat(attacker: Piece, defender: Piece): CombatResult {
  return fromOutcome(attacker, defender, resolveRanks(attacker.rank, defender.rank))
}

/** Which side of a challenge survives, expressed without piece identity. */
export type RankOutcome = 'ATTACKER' | 'DEFENDER' | 'BOTH_ELIMINATED'

/**
 * The rank-only core of the resolver. Exported so the combat matrix can be
 * enumerated exhaustively in tests and rendered in an in-game rules reference
 * without fabricating `Piece` objects.
 */
export function resolveRanks(attacker: PieceRank, defender: PieceRank): RankOutcome {
  // 1-3. The flag is the lowest rank, but a flag that challenges another flag
  // captures it — otherwise a game with two adjacent flags could never resolve.
  if (attacker === 'FLAG' && defender === 'FLAG') return 'ATTACKER'
  if (defender === 'FLAG') return 'ATTACKER'
  if (attacker === 'FLAG') return 'DEFENDER'

  // 4-6. The Spy outranks every officer but is undone by the lowliest soldier.
  const attackerIsSpy = attacker === 'SPY'
  const defenderIsSpy = defender === 'SPY'
  if (attackerIsSpy && defenderIsSpy) return 'BOTH_ELIMINATED'
  if (attackerIsSpy) return defender === 'PRIVATE' ? 'DEFENDER' : 'ATTACKER'
  if (defenderIsSpy) return attacker === 'PRIVATE' ? 'ATTACKER' : 'DEFENDER'

  // 7-8. Plain officers compare by the rank ladder.
  if (attacker === defender) return 'BOTH_ELIMINATED'
  return RANK_STRENGTH[attacker] > RANK_STRENGTH[defender] ? 'ATTACKER' : 'DEFENDER'
}

function fromOutcome(attacker: Piece, defender: Piece, outcome: RankOutcome): CombatResult {
  switch (outcome) {
    case 'ATTACKER':
      return { type: 'ATTACKER_WINS', winnerId: attacker.id, loserId: defender.id }
    case 'DEFENDER':
      return { type: 'DEFENDER_WINS', winnerId: defender.id, loserId: attacker.id }
    case 'BOTH_ELIMINATED':
      return { type: 'BOTH_ELIMINATED', attackerId: attacker.id, defenderId: defender.id }
  }
}

/** The piece ids removed from the board by a challenge. */
export function eliminatedIds(result: CombatResult): readonly string[] {
  switch (result.type) {
    case 'ATTACKER_WINS':
    case 'DEFENDER_WINS':
      return [result.loserId]
    case 'BOTH_ELIMINATED':
      return [result.attackerId, result.defenderId]
  }
}

/** Whether the attacking piece ends the challenge standing on the target cell. */
export function attackerAdvances(result: CombatResult): boolean {
  return result.type === 'ATTACKER_WINS'
}
