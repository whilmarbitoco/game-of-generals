import { ARMY_COMPOSITION, ARMY_SIZE, RANK_LABEL, RANK_SHORT_LABEL, RANK_STRENGTH } from './constants'
import type { ArmySetup, Piece, PieceId, PieceRank, PlayerColor } from './types'

/**
 * Piece identity and army construction.
 *
 * Ids are deterministic (`RED-PRIVATE-3`) rather than random so that the same
 * setup always produces the same state — a precondition for replaying a move
 * log and for testing without stubbing a random source.
 */

export function makePieceId(color: PlayerColor, rank: PieceRank, index: number): PieceId {
  return `${color}-${rank}-${index}`
}

/** The full multiset of ranks in one army, 21 entries long. */
export function getArmyRanks(): readonly PieceRank[] {
  const ranks: PieceRank[] = []
  for (const [rank, count] of Object.entries(ARMY_COMPOSITION) as [PieceRank, number][]) {
    for (let i = 0; i < count; i += 1) ranks.push(rank)
  }
  return ranks
}

/**
 * Turn a validated setup into pieces. Callers must run `validateSetup` first;
 * this function assumes a well-formed army and does not re-check composition.
 */
export function buildArmy(setup: ArmySetup): readonly Piece[] {
  const nextIndexByRank = new Map<PieceRank, number>()
  return setup.placements.map((placement) => {
    const index = nextIndexByRank.get(placement.rank) ?? 0
    nextIndexByRank.set(placement.rank, index + 1)
    return {
      id: makePieceId(setup.color, placement.rank, index),
      owner: setup.color,
      rank: placement.rank,
      position: placement.position,
    }
  })
}

export function countByRank(ranks: readonly PieceRank[]): Readonly<Record<string, number>> {
  const counts: Record<string, number> = {}
  for (const rank of ranks) counts[rank] = (counts[rank] ?? 0) + 1
  return counts
}

export function getPieceById(pieces: readonly Piece[], id: PieceId): Piece | undefined {
  return pieces.find((piece) => piece.id === id)
}

export function getPiecesOwnedBy(
  pieces: readonly Piece[],
  color: PlayerColor,
): readonly Piece[] {
  return pieces.filter((piece) => piece.owner === color)
}

export function findFlag(pieces: readonly Piece[], color: PlayerColor): Piece | undefined {
  return pieces.find((piece) => piece.owner === color && piece.rank === 'FLAG')
}

export function rankLabel(rank: PieceRank): string {
  return RANK_LABEL[rank]
}

export function rankShortLabel(rank: PieceRank): string {
  return RANK_SHORT_LABEL[rank]
}

export function rankStrength(rank: PieceRank): number {
  return RANK_STRENGTH[rank]
}

export { ARMY_SIZE }
