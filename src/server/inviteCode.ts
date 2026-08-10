/**
 * Invite codes: the only way a second player finds a game.
 *
 * `inviteCodes/{code}` is a server-only collection. Clients cannot read it, so
 * a code cannot be enumerated or reverse-looked-up from the browser; it can
 * only be redeemed through `joinGame`.
 */
import { AppError, logGameEvent } from './errors'
import { adminDb } from '@/lib/firebase/admin'
import { paths, type InviteCodeDoc, type Millis } from '@/lib/contracts'
import type { Transaction } from 'firebase-admin/firestore'

/**
 * Crockford-style alphabet: no I, L, O or U.
 *
 * Codes get read aloud over voice chat and typed from a screenshot, so the
 * glyphs that are routinely confused (I/1, L/1, O/0) and the letter that forms
 * unfortunate words (U) are excluded. 32 symbols over 6 characters is ~1.07e9
 * codes, which is ample for a collision-retry strategy.
 */
export const INVITE_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
export const INVITE_CODE_LENGTH = 6
const MAX_ATTEMPTS = 5

/** Raised only inside this module; `createUniqueInviteCode` retries on it. */
class InviteCodeTakenError extends Error {
  constructor(readonly code: string) {
    super('Invite code already reserved')
    this.name = 'InviteCodeTakenError'
  }
}

export function generateInviteCode(random: () => number = Math.random): string {
  let code = ''
  for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
    const index = Math.floor(random() * INVITE_CODE_ALPHABET.length)
    code += INVITE_CODE_ALPHABET[index] ?? INVITE_CODE_ALPHABET[0]
  }
  return code
}

/**
 * Claim one code for one game inside the caller's transaction.
 *
 * The read guards against an already-committed code and `create` guards against
 * a concurrent transaction claiming the same code in the same instant: it fails
 * the whole commit if the document came into existence meanwhile.
 */
export async function reserveInviteCode(
  tx: Transaction,
  code: string,
  gameId: string,
  now: Millis = Date.now(),
): Promise<void> {
  const ref = adminDb.doc(paths.inviteCode(code))
  const existing = await tx.get(ref)
  if (existing.exists) throw new InviteCodeTakenError(code)

  const doc: InviteCodeDoc = { code, gameId, createdAt: now }
  tx.create(ref, doc)
}

/**
 * Reserve a code, retrying on collision.
 *
 * Every attempt reads before it writes, and a losing attempt writes nothing, so
 * the loop never violates Firestore's reads-before-writes rule.
 */
export async function createUniqueInviteCode(
  tx: Transaction,
  gameId: string,
  now: Millis = Date.now(),
  random: () => number = Math.random,
): Promise<string> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const code = generateInviteCode(random)
    try {
      await reserveInviteCode(tx, code, gameId, now)
      return code
    } catch (err) {
      if (!(err instanceof InviteCodeTakenError)) throw err
      logGameEvent('inviteCode.collision', { gameId, attempt })
    }
  }
  // Five collisions across a billion-code space means something is wrong with
  // the random source, not with the caller.
  throw new AppError('INTERNAL')
}
