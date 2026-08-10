import { ARMY_COMPOSITION, ARMY_SIZE, RANK_LABEL, RANK_SHORT_LABEL, RANK_STRENGTH } from './constants'
import type { ArmySetup, Piece, PieceId, PieceRank, PlayerColor } from './types'

/**
 * Piece identity and army construction.
 *
 * PRIVACY — READ BEFORE CHANGING THIS.
 *
 * A piece id is written into the PUBLIC game document (`PublicPiece.id`), which
 * both players can read. It must therefore carry no information about rank.
 * Ids used to be `RED-PRIVATE-3`, which handed the opponent the entire army —
 * including the flag's square — through a document the security rules quite
 * correctly allowed them to read. The private subcollection, the rules and the
 * visibility projection were all working; the id name defeated all three.
 *
 * The invariant now: an id is derived ONLY from data that is already public.
 * `buildArmy` numbers pieces by their starting square in row-major order, so
 * the id is a function of the position the opponent can already see, and adds
 * nothing. Ids stay deterministic — the same setup yields the same state, which
 * replay and tests depend on — without being derived from rank.
 *
 * Never put a rank, or anything ordered by rank, into this string.
 */

export function makePieceId(color: PlayerColor, index: number): PieceId {
  return `${color}-${index}`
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
 *
 * Pieces are numbered in row-major order of their STARTING square, never in the
 * order the client submitted them. Submission order would leak: the default and
 * random arrangements both emit placements grouped by rank, so `RED-0` would
 * reliably be the flag. Sorting by a position the opponent can already see
 * removes the correlation entirely — see the privacy note at the top.
 */
export function buildArmy(setup: ArmySetup): readonly Piece[] {
  return [...setup.placements]
    .sort((a, b) =>
      a.position.row === b.position.row
        ? a.position.col - b.position.col
        : a.position.row - b.position.row,
    )
    .map((placement, index) => ({
      id: makePieceId(setup.color, index),
      owner: setup.color,
      rank: placement.rank,
      position: placement.position,
    }))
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
