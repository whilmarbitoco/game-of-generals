/**
 * The wire contract shared by the client, the server actions, and the Firestore
 * security rules.
 *
 * This file is the agreement between layers. It contains no Firebase imports so
 * both the browser bundle and the server can depend on it freely.
 *
 * PRIVACY INVARIANT: no type in this file that is readable by both players may
 * contain a `PieceRank`. Ranks live only in `PrivatePlayerDoc`, which security
 * rules restrict to its owner.
 */
import { z } from 'zod'
import type {
  CombatResult,
  GameStatus,
  PendingFlagRun,
  PieceId,
  PieceRank,
  PlayerColor,
  Position,
  VictoryResult,
} from '@/game/types'

/* ------------------------------------------------------------------ paths -- */

export const COLLECTIONS = {
  users: 'users',
  games: 'games',
  inviteCodes: 'inviteCodes',
} as const

export const paths = {
  user: (uid: string) => `${COLLECTIONS.users}/${uid}`,
  game: (gameId: string) => `${COLLECTIONS.games}/${gameId}`,
  players: (gameId: string) => `${COLLECTIONS.games}/${gameId}/players`,
  player: (gameId: string, uid: string) => `${COLLECTIONS.games}/${gameId}/players/${uid}`,
  presenceCollection: (gameId: string) => `${COLLECTIONS.games}/${gameId}/presence`,
  presence: (gameId: string, uid: string) => `${COLLECTIONS.games}/${gameId}/presence/${uid}`,
  events: (gameId: string) => `${COLLECTIONS.games}/${gameId}/events`,
  inviteCode: (code: string) => `${COLLECTIONS.inviteCodes}/${code}`,
} as const

/* ------------------------------------------------------- firestore shapes -- */

/** Millis since epoch. Firestore Timestamps are converted at the boundary. */
export type Millis = number

export interface UserDoc {
  uid: string
  displayName: string
  photoURL: string | null
  isGuest: boolean
  createdAt: Millis
  stats: { wins: number; losses: number; draws: number; played: number }
}

/**
 * A piece as stored in the PUBLIC game document.
 *
 * Position and ownership only. There is deliberately no `rank` field and no
 * `revealed` field - adding either would leak the game.
 */
export interface PublicPiece {
  id: PieceId
  owner: PlayerColor
  row: number
  col: number
}

/** `games/{gameId}` - readable by both participants, writable by nobody. */
export interface GameDoc {
  id: string
  inviteCode: string
  status: GameStatus
  redPlayerId: string | null
  bluePlayerId: string | null
  redReady: boolean
  blueReady: boolean
  turn: PlayerColor | null
  turnNumber: number
  pieces: PublicPiece[]
  pendingFlagRun: PendingFlagRun | null
  winnerId: string | null
  loserId: string | null
  /** A `WinReason` or `DrawReason`, stored as a string for Firestore. */
  winReason: string | null
  isDraw: boolean
  createdAt: Millis
  updatedAt: Millis
  startedAt: Millis | null
  finishedAt: Millis | null
  createdBy: string
  /** Set on the finished game when a rematch is created from it. */
  rematchGameId: string | null
  rematchRequestedBy: string | null
  /** Set on the new game, pointing back at the game it replaced. */
  rematchOf: string | null
}

/**
 * `games/{gameId}/players/{uid}` - readable ONLY by `uid`.
 *
 * Holds the rank assignment and nothing about geometry: positions live in the
 * public document, so the two can never drift out of sync.
 */
export interface PrivatePlayerDoc {
  uid: string
  color: PlayerColor
  ready: boolean
  /** pieceId to rank. The only place ranks are ever persisted. */
  ranks: Record<PieceId, PieceRank>
  submittedAt: Millis | null
}

/** `games/{gameId}/presence/{uid}` - the only client-writable game data. */
export interface PresenceDoc {
  uid: string
  connected: boolean
  lastSeenAt: Millis
}

export type GameEventType =
  | 'GAME_STARTED'
  | 'MOVE'
  | 'CHALLENGE'
  | 'FLAG_RUN_DECLARED'
  | 'SURRENDER'
  | 'GAME_FINISHED'

/**
 * `games/{gameId}/events/{eventId}` - the public log.
 *
 * Carries outcomes, never ranks. Both players already watch pieces appear and
 * vanish, so an outcome leaks nothing; a rank would leak everything.
 */
export interface GameEventDoc {
  id: string
  type: GameEventType
  turnNumber: number
  player: PlayerColor | null
  playerId: string | null
  from: Position | null
  to: Position | null
  pieceId: PieceId | null
  combat: CombatResult | null
  result: VictoryResult | null
  createdAt: Millis
}

/** `inviteCodes/{code}` - server-only; clients never read this collection. */
export interface InviteCodeDoc {
  code: string
  gameId: string
  createdAt: Millis
}

/* ------------------------------------------------------- action contracts -- */

export const positionSchema = z.object({
  row: z.number().int().min(0).max(7),
  col: z.number().int().min(0).max(8),
})

export const gameIdSchema = z.string().min(1).max(128)

export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[0-9A-HJ-NP-TV-Z]{6}$/, 'Invite codes are 6 characters')

export const pieceRankSchema = z.enum([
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
])

/** Every action carries the caller's Firebase ID token; the server verifies it. */
export const authedSchema = z.object({ idToken: z.string().min(1) })

export const createGameInput = authedSchema
export const joinGameInput = authedSchema.extend({ code: inviteCodeSchema })
export const submitSetupInput = authedSchema.extend({
  gameId: gameIdSchema,
  placements: z.array(z.object({ rank: pieceRankSchema, position: positionSchema })).length(21),
})
export const makeMoveInput = authedSchema.extend({
  gameId: gameIdSchema,
  pieceId: z.string().min(1).max(64),
  from: positionSchema,
  to: positionSchema,
  /**
   * The turn the client believed it was acting on. Rejecting a mismatch turns a
   * double-submitted move into a clean error instead of two moves.
   */
  expectedTurnNumber: z.number().int().min(1),
})
export const surrenderInput = authedSchema.extend({ gameId: gameIdSchema })
export const rematchInput = authedSchema.extend({ gameId: gameIdSchema })

export type CreateGameInput = z.infer<typeof createGameInput>
export type JoinGameInput = z.infer<typeof joinGameInput>
export type SubmitSetupInput = z.infer<typeof submitSetupInput>
export type MakeMoveInput = z.infer<typeof makeMoveInput>
export type SurrenderInput = z.infer<typeof surrenderInput>
export type RematchInput = z.infer<typeof rematchInput>

/* ------------------------------------------------------------------ errors -- */

/**
 * User-facing error codes. Handlers throw these; the UI maps them to sentences.
 * Raw Firebase errors never reach the browser.
 */
export type AppErrorCode =
  | 'UNAUTHENTICATED'
  | 'SESSION_EXPIRED'
  | 'GAME_NOT_FOUND'
  | 'INVALID_INVITE_CODE'
  | 'GAME_FULL'
  | 'ALREADY_IN_GAME'
  | 'NOT_A_PARTICIPANT'
  | 'WRONG_PHASE'
  | 'ALREADY_READY'
  | 'INVALID_SETUP'
  | 'NOT_YOUR_TURN'
  | 'ILLEGAL_MOVE'
  | 'GAME_ALREADY_FINISHED'
  | 'STALE_TURN'
  | 'REMATCH_ALREADY_CREATED'
  | 'INTERNAL'

export const ERROR_MESSAGES: Readonly<Record<AppErrorCode, string>> = {
  UNAUTHENTICATED: 'You need to sign in to do that.',
  SESSION_EXPIRED: 'Your session has expired. Please sign in again.',
  GAME_NOT_FOUND: 'That game no longer exists.',
  INVALID_INVITE_CODE: 'We could not find a game with that code.',
  GAME_FULL: 'That game already has two players.',
  ALREADY_IN_GAME: 'You are already in this game.',
  NOT_A_PARTICIPANT: 'You are not part of this game.',
  WRONG_PHASE: 'That action is not available right now.',
  ALREADY_READY: 'You have already locked in your formation.',
  INVALID_SETUP: 'That army arrangement is not legal.',
  NOT_YOUR_TURN: 'It is not your turn.',
  ILLEGAL_MOVE: 'That piece cannot move there.',
  GAME_ALREADY_FINISHED: 'This game has already ended.',
  STALE_TURN: 'The board moved on. Try again.',
  REMATCH_ALREADY_CREATED: 'A rematch has already been started.',
  INTERNAL: 'Something went wrong. Please try again.',
}

export interface SerializedAppError {
  __appError: true
  code: AppErrorCode
  message: string
}

export function isSerializedAppError(value: unknown): value is SerializedAppError {
  return (
    typeof value === 'object' &&
    value !== null &&
    '__appError' in value &&
    (value as { __appError: unknown }).__appError === true
  )
}

export function messageForError(code: AppErrorCode): string {
  return ERROR_MESSAGES[code]
}
