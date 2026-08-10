import { OPPONENT } from '@/game/constants'
import type {
  GameStatus,
  PieceRank,
  PlayerColor,
  Position,
  VictoryResult,
  VisibleGameState,
  VisiblePiece,
  WinReason,
} from '@/game/types'
import type { GameDoc, GameEventDoc, PrivatePlayerDoc } from './contracts'

/**
 * Client-side assembly of the board a player is allowed to see.
 *
 * This is the structural reason the game cannot leak: the browser is never sent
 * the opponent's ranks in the first place. It receives public positions from
 * `games/{id}` and its own ranks from `games/{id}/players/{uid}` — a document
 * security rules make unreadable to anyone else — and joins them here. An enemy
 * rank is `null` because there is nothing to fill it with, not because we chose
 * to hide it.
 */
export function buildVisibleState(
  game: GameDoc,
  own: PrivatePlayerDoc | null,
  viewer: PlayerColor,
): VisibleGameState {
  const ownRanks = own?.ranks ?? {}
  const declaredFlagId = game.pendingFlagRun?.pieceId ?? null

  const pieces: VisiblePiece[] = game.pieces.map((piece) => {
    const position: Position = { row: piece.row, col: piece.col }

    if (piece.owner === viewer) {
      const rank = ownRanks[piece.id]
      return {
        id: piece.id,
        owner: piece.owner,
        position,
        rank: rank ?? null,
        isRevealed: rank !== undefined,
      }
    }

    // A declared home run is public by rule — both players must be able to see
    // that a flag is one turn from winning.
    const isDeclaredFlag = piece.id === declaredFlagId
    return {
      id: piece.id,
      owner: piece.owner,
      position,
      rank: isDeclaredFlag ? 'FLAG' : null,
      isRevealed: isDeclaredFlag,
    }
  })

  return {
    status: game.status,
    turn: game.turn ?? 'RED',
    turnNumber: game.turnNumber,
    pieces,
    pendingFlagRun: game.pendingFlagRun,
    result: toVictoryResult(game),
    viewer,
  }
}

function toVictoryResult(game: GameDoc): VictoryResult | null {
  if (game.status !== 'FINISHED' || !game.winReason) return null

  if (game.isDraw) {
    return { outcome: 'DRAW', reason: 'TURN_LIMIT_REACHED' }
  }

  const winner = game.winnerId === game.redPlayerId ? 'RED' : 'BLUE'
  return {
    outcome: 'WIN',
    winner,
    loser: OPPONENT[winner],
    reason: parseWinReason(game.winReason),
  }
}

const WIN_REASONS: readonly WinReason[] = [
  'FLAG_CAPTURED',
  'FLAG_REACHED_HOME',
  'SURRENDER',
  'OPPONENT_HAS_NO_MOVES',
]

/**
 * `winReason` is a plain string in Firestore, so it is untrusted input like any
 * other stored value. Fall back rather than widening the type with a cast.
 */
function parseWinReason(value: string): WinReason {
  return WIN_REASONS.find((reason) => reason === value) ?? 'FLAG_CAPTURED'
}

/** Which colour a uid is playing, or `null` when they are only a bystander. */
export function colorForUid(game: GameDoc, uid: string | null): PlayerColor | null {
  if (!uid) return null
  if (game.redPlayerId === uid) return 'RED'
  if (game.bluePlayerId === uid) return 'BLUE'
  return null
}

export function opponentIdOf(game: GameDoc, uid: string): string | null {
  return game.redPlayerId === uid ? game.bluePlayerId : game.redPlayerId
}

/** Which route a game should be showing, derived from its status. */
export function routeForStatus(status: GameStatus): 'lobby' | 'setup' | 'play' | 'result' {
  switch (status) {
    case 'WAITING':
      return 'lobby'
    case 'SETUP':
      return 'setup'
    case 'PLAYING':
      return 'play'
    case 'FINISHED':
      return 'result'
  }
}

export interface MoveLogEntry {
  id: string
  turnNumber: number
  text: string
  tone: 'neutral' | 'friendly' | 'hostile' | 'alert'
}

/**
 * Turn the public event log into sentences.
 *
 * Deliberately never names a rank: the log is derived from `GameEventDoc`,
 * which carries outcomes only. "Your piece was eliminated" is all either player
 * is entitled to know.
 */
export function toMoveLog(
  events: readonly GameEventDoc[],
  viewer: PlayerColor,
  ownRanks: Record<string, PieceRank>,
): MoveLogEntry[] {
  return events.map((event) => {
    const mine = event.player === viewer
    const who = mine ? 'You' : 'Opponent'

    switch (event.type) {
      case 'GAME_STARTED':
        return { id: event.id, turnNumber: event.turnNumber, text: 'Battle begins.', tone: 'neutral' }

      case 'MOVE':
        return {
          id: event.id,
          turnNumber: event.turnNumber,
          text: `${who} moved to ${squareName(event.to)}.`,
          tone: mine ? 'friendly' : 'hostile',
        }

      case 'CHALLENGE':
        return {
          id: event.id,
          turnNumber: event.turnNumber,
          text: `${who} challenged ${squareName(event.to)} — ${challengeText(event, viewer, ownRanks)}`,
          tone: mine ? 'friendly' : 'hostile',
        }

      case 'FLAG_RUN_DECLARED':
        return {
          id: event.id,
          turnNumber: event.turnNumber,
          text: mine
            ? 'Your flag reached the far side. Survive one turn to win.'
            : "Enemy flag reached your back row. Challenge it or lose.",
          tone: 'alert',
        }

      case 'SURRENDER':
        return {
          id: event.id,
          turnNumber: event.turnNumber,
          text: `${who} surrendered.`,
          tone: 'alert',
        }

      case 'GAME_FINISHED':
        return { id: event.id, turnNumber: event.turnNumber, text: 'Game over.', tone: 'alert' }
    }
  })
}

function challengeText(
  event: GameEventDoc,
  viewer: PlayerColor,
  ownRanks: Record<string, PieceRank>,
): string {
  const combat = event.combat
  if (!combat) return 'the outcome was recorded.'

  if (combat.type === 'BOTH_ELIMINATED') return 'both pieces were lost.'

  const winnerIsMine = ownRanks[combat.winnerId] !== undefined
  const attackerWon = combat.type === 'ATTACKER_WINS'
  const challengerIsViewer = event.player === viewer

  if (winnerIsMine) return 'your piece survived.'
  if (attackerWon === challengerIsViewer) return 'your piece survived.'
  return 'your piece was eliminated.'
}

function squareName(position: Position | null): string {
  if (!position) return 'the board'
  // Columns as letters, rows numbered from the bottom, the way players describe
  // a board out loud.
  const file = String.fromCharCode(97 + position.col)
  return `${file}${8 - position.row}`
}
