import { getSetupZoneCells, isInSetupZone, isValidPosition, positionKey } from './board'
import { ARMY_COMPOSITION, ARMY_SIZE } from './constants'
import { buildArmy, countByRank, getArmyRanks } from './pieces'
import type {
  ArmySetup,
  GameState,
  PieceRank,
  PlayerColor,
  Placement,
  SetupError,
  SetupValidation,
} from './types'

/**
 * Setup-phase rules.
 *
 * `validateSetup` is the same function the client uses to enable its Ready
 * button and the server uses to accept a submission. The client's copy is a
 * convenience; the server's is the authority.
 */
export function validateSetup(setup: ArmySetup): SetupValidation {
  const errors: SetupError[] = []
  const { color, placements } = setup

  if (placements.length !== ARMY_SIZE) {
    errors.push({ code: 'WRONG_PIECE_COUNT', expected: ARMY_SIZE, received: placements.length })
  }

  const counts = countByRank(placements.map((placement) => placement.rank))
  for (const [rank, expected] of Object.entries(ARMY_COMPOSITION) as [PieceRank, number][]) {
    const received = counts[rank] ?? 0
    if (received !== expected) {
      errors.push({ code: 'WRONG_ARMY_COMPOSITION', rank, expected, received })
    }
  }

  const seen = new Set<string>()
  for (const placement of placements) {
    if (!isValidPosition(placement.position)) {
      errors.push({ code: 'POSITION_OFF_BOARD', position: placement.position })
      continue
    }
    if (!isInSetupZone(placement.position, color)) {
      errors.push({ code: 'POSITION_OUTSIDE_SETUP_ZONE', position: placement.position })
    }
    const key = positionKey(placement.position)
    if (seen.has(key)) {
      errors.push({ code: 'DUPLICATE_POSITION', position: placement.position })
    }
    seen.add(key)
  }

  return errors.length === 0 ? { valid: true } : { valid: false, errors }
}

/**
 * A deterministic default arrangement, used to prefill the setup board so a
 * player is never staring at an empty grid. Flag tucked into the back rank
 * behind other pieces; everything else laid out in rank order.
 */
export function createDefaultSetup(color: PlayerColor): ArmySetup {
  // Fill from the player's own back row outward, so the flag ends up deepest.
  const ordered = [...getSetupZoneCells(color)].sort((a, b) =>
    color === 'RED' ? b.row - a.row || a.col - b.col : a.row - b.row || a.col - b.col,
  )
  const ranks = [...getArmyRanks()].sort((a, b) => rankSetupOrder(a) - rankSetupOrder(b))
  // 21 ranks into 27 ordered cells: the tail of the zone stays empty.
  const placements: Placement[] = []
  for (let i = 0; i < ranks.length; i += 1) {
    const rank = ranks[i]
    const position = ordered[i]
    if (rank && position) placements.push({ rank, position })
  }
  return { color, placements }
}

/** Flag first (deepest), then privates as a screen, then officers. */
function rankSetupOrder(rank: PieceRank): number {
  if (rank === 'FLAG') return 0
  if (rank === 'PRIVATE') return 1
  if (rank === 'SPY') return 2
  return 3
}

/**
 * Shuffle an army into the setup zone using a caller-supplied random source.
 * The engine never calls `Math.random` itself; the adapter injects it, which
 * keeps this function reproducible under test with a seeded generator.
 */
export function createRandomSetup(color: PlayerColor, random: () => number): ArmySetup {
  const cells = [...getSetupZoneCells(color)]
  for (let i = cells.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    const a = cells[i]
    const b = cells[j]
    if (a && b) {
      cells[i] = b
      cells[j] = a
    }
  }
  const ranks = getArmyRanks()
  const placements: Placement[] = []
  for (let i = 0; i < ranks.length; i += 1) {
    const rank = ranks[i]
    const position = cells[i]
    if (rank && position) placements.push({ rank, position })
  }
  return { color, placements }
}

/**
 * Combine two validated setups into a playable state. RED moves first.
 */
export function createInitialState(redSetup: ArmySetup, blueSetup: ArmySetup): GameState {
  return {
    status: 'PLAYING',
    turn: 'RED',
    turnNumber: 1,
    pieces: [...buildArmy(redSetup), ...buildArmy(blueSetup)],
    pendingFlagRun: null,
    result: null,
  }
}
