import { MAX_TURNS, OPPONENT, TARGET_ROW } from './constants'
import { hasAnyLegalMove } from './movement'
import { findFlag, getPieceById } from './pieces'
import type { GameState, VictoryResult } from './types'

/**
 * Victory conditions, evaluated as a pure function of state so the server can
 * call it after every mutation and tests can call it on hand-built positions.
 *
 * Checked in priority order — a captured flag beats a pending home run, which
 * is what makes "challenge the runaway flag" a real defensive option.
 */
export function checkVictory(state: GameState): VictoryResult | null {
  if (state.status === 'FINISHED') return state.result

  // 1. A missing flag ends the game immediately, however it was lost.
  const redFlag = findFlag(state.pieces, 'RED')
  const blueFlag = findFlag(state.pieces, 'BLUE')
  if (!redFlag) return { outcome: 'WIN', winner: 'BLUE', loser: 'RED', reason: 'FLAG_CAPTURED' }
  if (!blueFlag) return { outcome: 'WIN', winner: 'RED', loser: 'BLUE', reason: 'FLAG_CAPTURED' }

  // 2. A flag that reached the far row wins once it survives the opponent's
  //    reply — i.e. when play comes back around to the player who declared it.
  const run = state.pendingFlagRun
  if (run && state.turn === run.color && state.turnNumber > run.declaredOnTurn) {
    const flag = getPieceById(state.pieces, run.pieceId)
    if (flag && flag.position.row === TARGET_ROW[run.color]) {
      return {
        outcome: 'WIN',
        winner: run.color,
        loser: OPPONENT[run.color],
        reason: 'FLAG_REACHED_HOME',
      }
    }
  }

  // 3. Draw by turn cap. Not an official rule; it exists so an online game
  //    cannot run forever, and it costs neither player the match.
  if (state.turnNumber > MAX_TURNS) {
    return { outcome: 'DRAW', reason: 'TURN_LIMIT_REACHED' }
  }

  // 4. A player who cannot move loses. Effectively unreachable with 21 pieces
  //    on 72 cells, but the engine must be total.
  if (!hasAnyLegalMove(state, state.turn)) {
    return {
      outcome: 'WIN',
      winner: OPPONENT[state.turn],
      loser: state.turn,
      reason: 'OPPONENT_HAS_NO_MOVES',
    }
  }

  return null
}

/** Whether a flag standing on `row` for `color` qualifies as a home run. */
export function isHomeRunRow(color: GameState['turn'], row: number): boolean {
  return TARGET_ROW[color] === row
}
