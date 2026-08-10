/**
 * Error handling for the server actions.
 *
 * Two invariants live here:
 *
 *  1. The browser only ever sees an `AppErrorCode`. Firestore permission
 *     errors, credential problems and stack traces stay on the server, because
 *     their text can describe document paths and internal structure.
 *  2. Nothing that identifies a piece's rank or a caller's ID token is ever
 *     written to a log line. Logs are the easiest place to leak a game.
 *
 * This module deliberately imports nothing from Firebase so it stays trivially
 * testable and so the modules that depend on it do not inherit an SDK.
 */
import {
  ERROR_MESSAGES,
  isSerializedAppError,
  type AppErrorCode,
  type SerializedAppError,
} from '@/lib/contracts'

/** The only error type a handler is allowed to surface to a client. */
export class AppError extends Error {
  readonly __appError = true as const

  constructor(readonly code: AppErrorCode) {
    super(ERROR_MESSAGES[code])
    this.name = 'AppError'
    // Subclassing a builtin loses the prototype chain under some transpile
    // targets; restore it so `instanceof AppError` is reliable in handlers.
    Object.setPrototypeOf(this, AppError.prototype)
    // `Error#message` is non-enumerable, so a structural clone across the
    // server-function boundary would drop it. Re-declare it as an own
    // enumerable property so the wire shape matches `SerializedAppError`.
    Object.defineProperty(this, 'message', {
      value: ERROR_MESSAGES[code],
      enumerable: true,
      writable: true,
      configurable: true,
    })
  }

  toJSON(): SerializedAppError {
    return { __appError: true, code: this.code, message: this.message }
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError
}

/** Normalise anything thrown into the shape the client knows how to read. */
export function toSerializedAppError(err: unknown): SerializedAppError {
  const code = isAppError(err) ? err.code : 'INTERNAL'
  return { __appError: true, code, message: ERROR_MESSAGES[code] }
}

/* ------------------------------------------------------- error translation -- */

function isAppErrorCode(value: unknown): value is AppErrorCode {
  return typeof value === 'string' && Object.hasOwn(ERROR_MESSAGES, value)
}

function errorCode(err: unknown): string | null {
  if (typeof err !== 'object' || err === null || !('code' in err)) return null
  const code = (err as { code: unknown }).code
  return typeof code === 'string' ? code : null
}

/** Auth failures the user can actually fix by signing in again. */
const EXPIRED_TOKEN_CODES = new Set([
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/session-cookie-expired',
  'auth/session-cookie-revoked',
  'auth/user-token-expired',
  'auth/user-disabled',
])

function toAppError(err: unknown): AppError {
  if (isAppError(err)) return err

  // Other server-side modules (notably the admin auth wrapper) raise errors
  // that already carry an `AppErrorCode` in the serialized shape. Preserve the
  // code instead of flattening a "sign in again" into "something went wrong".
  if (isSerializedAppError(err) && isAppErrorCode(err.code)) return new AppError(err.code)

  const code = errorCode(err)
  if (code !== null && code.startsWith('auth/')) {
    return new AppError(EXPIRED_TOKEN_CODES.has(code) ? 'SESSION_EXPIRED' : 'UNAUTHENTICATED')
  }

  return new AppError('INTERNAL')
}

/**
 * The single exit point of every action.
 *
 * Expected, rule-level failures (`NOT_YOUR_TURN`, `STALE_TURN`, ...) are normal
 * traffic in a multiplayer game, so they are logged as structured events rather
 * than as errors. Anything unrecognised is a genuine defect or an infrastructure
 * fault: it is logged in full server-side and replaced with `INTERNAL` before it
 * crosses the wire.
 */
export function handleActionError(err: unknown, context = 'action'): never {
  const appError = toAppError(err)

  if (isAppError(err) || isSerializedAppError(err)) {
    logGameEvent(`${context}.rejected`, { code: appError.code })
  } else {
    console.error(`[gog:${context}] unhandled error`, err)
  }

  throw appError
}

/* ------------------------------------------------------------------ logging -- */

export type LogValue = string | number | boolean | null | undefined
export type LogFields = Readonly<Record<string, LogValue>>

/**
 * Keys whose values must never reach a log sink. Ranks are the game's only
 * secret and tokens are bearer credentials, so both are redacted structurally
 * rather than by remembering not to pass them.
 */
const REDACTED_KEY = /rank|token|secret|password|credential/i

/** Structured, single-line logger for game lifecycle events. */
export function logGameEvent(label: string, fields: LogFields = {}): void {
  const safe: Record<string, LogValue> = {}
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue
    safe[key] = REDACTED_KEY.test(key) ? '[redacted]' : value
  }
  console.info(JSON.stringify({ at: new Date().toISOString(), event: label, ...safe }))
}
