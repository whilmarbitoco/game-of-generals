import { getPieceAt, positionsEqual } from './board'
import { attackerAdvances, eliminatedIds, resolveCombat } from './combat'
import { OPPONENT, TARGET_ROW } from './constants'
import { validateMove } from './movement'
import { getPieceById } from './pieces'
import { checkVictory } from './victory'
import type {
  CombatResult,
  GameEvent,
  GameState,
  Move,
  MoveOutcome,
  PendingFlagRun,
  Piece,
  PlayerColor,
  VictoryResult,
} from './types'

/**
 * The state-transition core.
 *
 * `applyMove` is total and deterministic: the same state and move always yield
 * the same next state and the same events. No clocks, no randomness — the
 * caller supplies both. That is what lets the server replay, the client
 * preview, and the tests assert on identical code.
 */

export class IllegalMoveError extends Error {
  constructor(readonly code: string) {
    super(`Illegal move: ${code}`)
    this.name = 'IllegalMoveError'
  }
}

export class IllegalTransitionError extends Error {
  constructor(from: GameState['status'], to: GameState['status']) {
    super(`Illegal game state transition: ${from} -> ${to}`)
    this.name = 'IllegalTransitionError'
  }
}

/** Which lifecycle transitions the game is allowed to make. */
const ALLOWED_TRANSITIONS: Readonly<Record<GameState['status'], readonly GameState['status'][]>> = {
  WAITING: ['SETUP'],
  SETUP: ['PLAYING'],
  PLAYING: ['FINISHED'],
  FINISHED: [],
}

export function canTransition(from: GameState['status'], to: GameState['status']): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to)
}

export function assertTransition(from: GameState['status'], to: GameState['status']): void {
  if (!canTransition(from, to)) throw new IllegalTransitionError(from, to)
}

/**
 * Apply a move that has already been attributed to a player.
 *
 * Re-validates rather than trusting the caller: this is the last line before
 * state changes, and it is reached from an HTTP handler.
 */
export function applyMove(state: GameState, move: Move, actor: PlayerColor): MoveOutcome {
  const validation = validateMove(state, move, actor)
  if (!validation.valid) throw new IllegalMoveError(validation.code)

  const mover = getPieceById(state.pieces, move.pieceId)
  if (!mover) throw new IllegalMoveError('PIECE_NOT_FOUND')

  const defender = getPieceAt(state.pieces, move.to)
  const events: GameEvent[] = []

  const { pieces, combat } = defender
    ? resolveChallenge(state.pieces, mover, defender, move, events, actor)
    : { pieces: movePiece(state.pieces, mover, move), combat: null }

  if (!defender) {
    events.push({
      type: 'MOVE',
      turnNumber: state.turnNumber,
      player: actor,
      pieceId: mover.id,
      from: move.from,
      to: move.to,
    })
  }

  const pendingFlagRun = nextFlagRun(state, pieces, mover, actor, events)

  const advanced: GameState = {
    ...state,
    pieces,
    pendingFlagRun,
    turn: OPPONENT[actor],
    turnNumber: state.turnNumber + 1,
  }

  return finalize(advanced, events, combat)
}

function resolveChallenge(
  pieces: readonly Piece[],
  attacker: Piece,
  defender: Piece,
  move: Move,
  events: GameEvent[],
  actor: PlayerColor,
): { pieces: readonly Piece[]; combat: CombatResult } {
  const combat = resolveCombat(attacker, defender)
  const removed = new Set(eliminatedIds(combat))

  let survivors = pieces.filter((piece) => !removed.has(piece.id))
  if (attackerAdvances(combat)) {
    survivors = survivors.map((piece) =>
      piece.id === attacker.id ? { ...piece, position: move.to } : piece,
    )
  }

  events.push({
    type: 'CHALLENGE',
    turnNumber: 0, // replaced below by the caller's turn number
    player: actor,
    from: move.from,
    to: move.to,
    result: combat,
  })

  return { pieces: survivors, combat }
}

function movePiece(pieces: readonly Piece[], mover: Piece, move: Move): readonly Piece[] {
  return pieces.map((piece) =>
    piece.id === mover.id ? { ...piece, position: move.to } : piece,
  )
}

/**
 * Maintain the pending home run.
 *
 * A run is declared when a flag lands on the opponent's back row, and cleared
 * the moment that flag leaves the row or is captured. The win itself is awarded
 * by `checkVictory` one full turn later.
 */
function nextFlagRun(
  state: GameState,
  pieces: readonly Piece[],
  mover: Piece,
  actor: PlayerColor,
  events: GameEvent[],
): PendingFlagRun | null {
  const existing = state.pendingFlagRun
  if (existing) {
    const flag = getPieceById(pieces, existing.pieceId)
    const stillHome = flag !== undefined && flag.position.row === TARGET_ROW[existing.color]
    if (!stillHome) return null
    return existing
  }

  if (mover.rank !== 'FLAG') return null
  const flag = getPieceById(pieces, mover.id)
  if (!flag || flag.position.row !== TARGET_ROW[actor]) return null

  events.push({
    type: 'FLAG_RUN_DECLARED',
    turnNumber: state.turnNumber,
    player: actor,
    pieceId: flag.id,
  })
  return { color: actor, pieceId: flag.id, declaredOnTurn: state.turnNumber }
}

/** Stamp turn numbers, run the victory check, and close the game if it is over. */
function finalize(
  state: GameState,
  events: GameEvent[],
  combat: CombatResult | null,
): MoveOutcome {
  const turnNumber = state.turnNumber - 1
  const stamped = events.map((event) =>
    event.type === 'CHALLENGE' ? { ...event, turnNumber } : event,
  )

  const result = checkVictory(state)
  if (!result) return { state, events: stamped, combat }

  const finished = finishGame(state, result)
  return {
    state: finished,
    events: [...stamped, { type: 'GAME_FINISHED', turnNumber: finished.turnNumber, result }],
    combat,
  }
}

export function finishGame(state: GameState, result: VictoryResult): GameState {
  assertTransition(state.status, 'FINISHED')
  return { ...state, status: 'FINISHED', result }
}

/** Concede. The server attributes `actor`; the client cannot name a winner. */
export function applySurrender(
  state: GameState,
  actor: PlayerColor,
): { state: GameState; events: readonly GameEvent[] } {
  if (state.status !== 'PLAYING') throw new IllegalMoveError('GAME_NOT_ACTIVE')
  const result: VictoryResult = {
    outcome: 'WIN',
    winner: OPPONENT[actor],
    loser: actor,
    reason: 'SURRENDER',
  }
  const finished = finishGame(state, result)
  return {
    state: finished,
    events: [
      { type: 'SURRENDER', turnNumber: state.turnNumber, player: actor },
      { type: 'GAME_FINISHED', turnNumber: state.turnNumber, result },
    ],
  }
}

/** True when `position` holds a piece belonging to `color`. */
export function isOccupiedBy(
  state: GameState,
  position: { row: number; col: number },
  color: PlayerColor,
): boolean {
  return state.pieces.some(
    (piece) => piece.owner === color && positionsEqual(piece.position, position),
  )
}

// The engine's public surface. Adapters import from here, not from internals.
export * from './types'
export * from './constants'
export * from './board'
export * from './pieces'
export * from './movement'
export * from './combat'
export * from './victory'
export * from './setup'
export * from './visibility'
