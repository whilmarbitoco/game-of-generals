/**
 * Core domain types for Game of the Generals.
 *
 * This module — and everything else under `src/game` — is a pure, deterministic
 * engine. It must never import React, Firebase, or any browser/Node API. The
 * same code runs in the browser (for previews and legal-move highlighting), on
 * the server (as the sole authority), and in tests.
 */

export type PlayerColor = 'RED' | 'BLUE'

/**
 * The 15 distinct ranks of an authentic Game of the Generals army.
 *
 * Rank *behaviour* lives in `combat.ts` and `pieces.ts` only. No UI component
 * or server handler may branch on a specific rank.
 */
export type PieceRank =
  | 'FLAG'
  | 'PRIVATE'
  | 'SERGEANT'
  | 'SECOND_LIEUTENANT'
  | 'FIRST_LIEUTENANT'
  | 'CAPTAIN'
  | 'MAJOR'
  | 'LIEUTENANT_COLONEL'
  | 'COLONEL'
  | 'ONE_STAR_GENERAL'
  | 'TWO_STAR_GENERAL'
  | 'THREE_STAR_GENERAL'
  | 'FOUR_STAR_GENERAL'
  | 'FIVE_STAR_GENERAL'
  | 'SPY'

export type PieceId = string

export interface Position {
  readonly row: number
  readonly col: number
}

/** A piece with full information. Only ever exists server-side or in tests. */
export interface Piece {
  readonly id: PieceId
  readonly owner: PlayerColor
  readonly rank: PieceRank
  readonly position: Position
}

/**
 * A piece as a specific player is allowed to see it.
 *
 * `rank` is `null` for enemy pieces. In the authentic ruleset ranks are never
 * revealed by combat (an arbiter resolves challenges privately), so
 * `isRevealed` is only ever true for your own pieces and for a flag that has
 * declared a home run. It exists so variants can widen the reveal policy
 * without changing the transport shape.
 */
export interface VisiblePiece {
  readonly id: PieceId
  readonly owner: PlayerColor
  readonly position: Position
  readonly rank: PieceRank | null
  readonly isRevealed: boolean
}

export type GameStatus = 'WAITING' | 'SETUP' | 'PLAYING' | 'FINISHED'

/** A single orthogonal step. Positions are validated by the engine, not trusted. */
export interface Move {
  readonly pieceId: PieceId
  readonly from: Position
  readonly to: Position
}

export type CombatResult =
  | { readonly type: 'ATTACKER_WINS'; readonly winnerId: PieceId; readonly loserId: PieceId }
  | { readonly type: 'DEFENDER_WINS'; readonly winnerId: PieceId; readonly loserId: PieceId }
  | { readonly type: 'BOTH_ELIMINATED'; readonly attackerId: PieceId; readonly defenderId: PieceId }

export type WinReason =
  | 'FLAG_CAPTURED'
  | 'FLAG_REACHED_HOME'
  | 'SURRENDER'
  | 'OPPONENT_HAS_NO_MOVES'

/**
 * Only one draw condition is reachable. A challenge removes at most one flag
 * (flag-vs-flag awards the challenger the win), so both flags can never leave
 * the board simultaneously.
 */
export type DrawReason = 'TURN_LIMIT_REACHED'

export type VictoryResult =
  | {
      readonly outcome: 'WIN'
      readonly winner: PlayerColor
      readonly loser: PlayerColor
      readonly reason: WinReason
    }
  | { readonly outcome: 'DRAW'; readonly reason: DrawReason }

/**
 * A flag that has reached the opponent's back row but has not yet survived the
 * opponent's reply. Public information: both players can see a flag is one turn
 * from winning, which is what makes the rule tense rather than arbitrary.
 */
export interface PendingFlagRun {
  readonly color: PlayerColor
  readonly pieceId: PieceId
  /** The turn number on which the flag arrived. */
  readonly declaredOnTurn: number
}

/** Full-information game state. Server-authoritative; never sent to a client. */
export interface GameState {
  readonly status: GameStatus
  readonly turn: PlayerColor
  readonly turnNumber: number
  /** Living pieces only. Eliminated pieces are removed, not flagged. */
  readonly pieces: readonly Piece[]
  readonly pendingFlagRun: PendingFlagRun | null
  readonly result: VictoryResult | null
}

/** The projection of `GameState` a given player is permitted to receive. */
export interface VisibleGameState {
  readonly status: GameStatus
  readonly turn: PlayerColor
  readonly turnNumber: number
  readonly pieces: readonly VisiblePiece[]
  readonly pendingFlagRun: PendingFlagRun | null
  readonly result: VictoryResult | null
  /** Which side the viewer is playing. Drives board orientation. */
  readonly viewer: PlayerColor
}

/** One piece placement submitted during the setup phase. */
export interface Placement {
  readonly rank: PieceRank
  readonly position: Position
}

export interface ArmySetup {
  readonly color: PlayerColor
  readonly placements: readonly Placement[]
}

export type SetupError =
  | { readonly code: 'WRONG_PIECE_COUNT'; readonly expected: number; readonly received: number }
  | { readonly code: 'WRONG_ARMY_COMPOSITION'; readonly rank: PieceRank; readonly expected: number; readonly received: number }
  | { readonly code: 'POSITION_OFF_BOARD'; readonly position: Position }
  | { readonly code: 'POSITION_OUTSIDE_SETUP_ZONE'; readonly position: Position }
  | { readonly code: 'DUPLICATE_POSITION'; readonly position: Position }

export type SetupValidation =
  | { readonly valid: true }
  | { readonly valid: false; readonly errors: readonly SetupError[] }

export type MoveErrorCode =
  | 'GAME_NOT_ACTIVE'
  | 'NOT_YOUR_TURN'
  | 'PIECE_NOT_FOUND'
  | 'NOT_YOUR_PIECE'
  | 'DESTINATION_OFF_BOARD'
  | 'NOT_ADJACENT'
  | 'DESTINATION_OCCUPIED_BY_ALLY'
  | 'FROM_DOES_NOT_MATCH_PIECE'

export type MoveValidation =
  | { readonly valid: true }
  | { readonly valid: false; readonly code: MoveErrorCode }

/**
 * An event appended to the public move log.
 *
 * Deliberately contains no ranks. Both players can already observe which cells
 * changed and which pieces vanished, so publishing the outcome leaks nothing —
 * publishing ranks would.
 */
export type GameEvent =
  | { readonly type: 'GAME_STARTED'; readonly turnNumber: number }
  | {
      readonly type: 'MOVE'
      readonly turnNumber: number
      readonly player: PlayerColor
      readonly pieceId: PieceId
      readonly from: Position
      readonly to: Position
    }
  | {
      readonly type: 'CHALLENGE'
      readonly turnNumber: number
      readonly player: PlayerColor
      readonly from: Position
      readonly to: Position
      readonly result: CombatResult
    }
  | {
      readonly type: 'FLAG_RUN_DECLARED'
      readonly turnNumber: number
      readonly player: PlayerColor
      readonly pieceId: PieceId
    }
  | { readonly type: 'SURRENDER'; readonly turnNumber: number; readonly player: PlayerColor }
  | {
      readonly type: 'GAME_FINISHED'
      readonly turnNumber: number
      readonly result: VictoryResult
    }

/** The result of applying a move: the next state plus the events it produced. */
export interface MoveOutcome {
  readonly state: GameState
  readonly events: readonly GameEvent[]
  readonly combat: CombatResult | null
}
