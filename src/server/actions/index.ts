/**
 * The complete server-authoritative surface.
 *
 * Every mutation of a game goes through one of these six functions. Clients
 * write only their own presence document; everything else is refused by the
 * security rules and only ever changed here, inside a transaction, after the
 * engine has approved it.
 */
export { createGame, type CreateGameResult } from './createGame'
export { joinGame, type JoinGameResult } from './joinGame'
export { submitSetup, type SubmitSetupResult } from './submitSetup'
export { makeMove, type MakeMoveResult } from './makeMove'
export { surrender, type SurrenderResult } from './surrender'
export { requestRematch, type RequestRematchResult } from './requestRematch'
