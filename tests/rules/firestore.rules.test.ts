// @vitest-environment node
/**
 * Security-rules tests for `firestore.rules`, run against the Firestore emulator.
 *
 * These are the tests that make the privacy claim in the README true rather than
 * aspirational. The one that matters most is "a player cannot read the opponent's
 * private document" - that document holds the ranks, and every other protection
 * in the app is downstream of it.
 *
 * The suite skips itself, loudly, when the emulator is not running, so a machine
 * or CI job without the Firebase CLI still gets a green `npm test` instead of a
 * wall of connection errors. Run it for real with:
 *
 *   npx firebase emulators:exec --only firestore "npx vitest run tests/rules"
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@/lib/contracts'
import type { GameDoc, PresenceDoc, PrivatePlayerDoc, UserDoc } from '@/lib/contracts'

/* --------------------------------------------------------------- emulator -- */

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080'
const [EMULATOR_HOSTNAME = '127.0.0.1', EMULATOR_PORT = '8080'] = EMULATOR_HOST.split(':')
const RULES_PATH = fileURLToPath(new URL('../../firestore.rules', import.meta.url))

/**
 * The emulator answers any HTTP request on its port; we only care that something
 * is listening and speaking HTTP, not what it says.
 */
async function emulatorIsRunning(): Promise<boolean> {
  try {
    await fetch(`http://${EMULATOR_HOST}/`, { signal: AbortSignal.timeout(2000) })
    return true
  } catch {
    return false
  }
}

const emulatorUp = await emulatorIsRunning()

if (!emulatorUp) {
  console.warn(
    [
      '',
      `[rules] Firestore emulator not reachable at ${EMULATOR_HOST} - skipping security rules tests.`,
      '[rules] Start it with:  npm run emulators',
      '[rules] Or run this suite standalone:',
      '[rules]   npx firebase emulators:exec --only firestore "npx vitest run tests/rules"',
      '',
    ].join('\n'),
  )
}

const describeRules = emulatorUp ? describe : describe.skip

/* -------------------------------------------------------------- test data -- */

const GAME_ID = 'game-active'
const FINISHED_GAME_ID = 'game-finished'
const RED_UID = 'uid-red'
const BLUE_UID = 'uid-blue'
const STRANGER_UID = 'uid-stranger'
const INVITE_CODE = 'ABC234'
const NOW = 1_700_000_000_000

function makeGame(overrides: Partial<GameDoc> = {}): GameDoc {
  return {
    id: GAME_ID,
    inviteCode: INVITE_CODE,
    status: 'PLAYING',
    redPlayerId: RED_UID,
    bluePlayerId: BLUE_UID,
    redReady: true,
    blueReady: true,
    turn: 'RED',
    turnNumber: 7,
    pieces: [{ id: 'RED-FLAG-0', owner: 'RED', row: 7, col: 4 }],
    pendingFlagRun: null,
    winnerId: null,
    loserId: null,
    winReason: null,
    isDraw: false,
    createdAt: NOW,
    updatedAt: NOW,
    startedAt: NOW,
    finishedAt: null,
    createdBy: RED_UID,
    rematchGameId: null,
    rematchRequestedBy: null,
    rematchOf: null,
    ...overrides,
  }
}

function makePlayerDoc(uid: string, color: PrivatePlayerDoc['color']): PrivatePlayerDoc {
  return {
    uid,
    color,
    ready: true,
    ranks: { [`${color}-FLAG-0`]: 'FLAG', [`${color}-SPY-0`]: 'SPY' },
    submittedAt: NOW,
  }
}

function makeUser(uid: string, overrides: Partial<UserDoc> = {}): UserDoc {
  return {
    uid,
    displayName: 'Kapitan',
    photoURL: null,
    isGuest: false,
    createdAt: NOW,
    stats: { wins: 0, losses: 0, draws: 0, played: 0 },
    ...overrides,
  }
}

function makePresence(uid: string): PresenceDoc {
  return { uid, connected: true, lastSeenAt: NOW }
}

/* --------------------------------------------------------------- plumbing -- */

/**
 * `context.firestore()` returns a compat instance. The modular SDK unwraps it at
 * runtime, but the two type hierarchies do not overlap, so the cast states what
 * is already true instead of pretending otherwise.
 */
function dbOf(context: RulesTestContext): Firestore {
  return context.firestore() as unknown as Firestore
}

/**
 * The contract interfaces deliberately have no index signature; the SDK's write
 * signatures demand one. Values are still type-checked by the factories above.
 */
function asData(value: object): Record<string, unknown> {
  return value as Record<string, unknown>
}

let testEnv: RulesTestEnvironment

describeRules('firestore.rules', () => {
  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      // A `demo-` prefix guarantees the SDK can never reach a real project.
      projectId: 'demo-gog-rules',
      firestore: {
        rules: readFileSync(RULES_PATH, 'utf8'),
        host: EMULATOR_HOSTNAME,
        port: Number(EMULATOR_PORT),
      },
    })
  })

  afterAll(async () => {
    await testEnv?.cleanup()
  })

  beforeEach(async () => {
    await testEnv.clearFirestore()
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = dbOf(context)
      await setDoc(doc(db, paths.game(GAME_ID)), asData(makeGame()))
      await setDoc(
        doc(db, paths.game(FINISHED_GAME_ID)),
        asData(
          makeGame({
            id: FINISHED_GAME_ID,
            status: 'FINISHED',
            turn: null,
            winnerId: RED_UID,
            loserId: BLUE_UID,
            winReason: 'FLAG_CAPTURED',
            finishedAt: NOW,
          }),
        ),
      )
      await setDoc(doc(db, paths.player(GAME_ID, RED_UID)), asData(makePlayerDoc(RED_UID, 'RED')))
      await setDoc(doc(db, paths.player(GAME_ID, BLUE_UID)), asData(makePlayerDoc(BLUE_UID, 'BLUE')))
      await setDoc(doc(db, paths.presence(GAME_ID, RED_UID)), asData(makePresence(RED_UID)))
      await setDoc(doc(db, paths.presence(GAME_ID, BLUE_UID)), asData(makePresence(BLUE_UID)))
      await setDoc(
        doc(db, `${paths.events(GAME_ID)}/event-1`),
        asData({
          id: 'event-1',
          type: 'MOVE',
          turnNumber: 6,
          player: 'BLUE',
          playerId: BLUE_UID,
          from: { row: 2, col: 3 },
          to: { row: 3, col: 3 },
          pieceId: 'BLUE-MAJOR-0',
          combat: null,
          result: null,
          createdAt: NOW,
        }),
      )
      await setDoc(
        doc(db, paths.inviteCode(INVITE_CODE)),
        asData({ code: INVITE_CODE, gameId: GAME_ID, createdAt: NOW }),
      )
      await setDoc(doc(db, paths.user(RED_UID)), asData(makeUser(RED_UID)))
      await setDoc(
        doc(db, paths.user(BLUE_UID)),
        asData(makeUser(BLUE_UID, { displayName: 'Heneral' })),
      )
    })
  })

  const red = () => dbOf(testEnv.authenticatedContext(RED_UID))
  const blue = () => dbOf(testEnv.authenticatedContext(BLUE_UID))
  const stranger = () => dbOf(testEnv.authenticatedContext(STRANGER_UID))
  const anonymous = () => dbOf(testEnv.unauthenticatedContext())

  /* ----------------------------------------------------------- game reads -- */

  describe('games/{gameId} reads', () => {
    it('1. denies an unauthenticated client', async () => {
      await assertFails(getDoc(doc(anonymous(), paths.game(GAME_ID))))
    })

    it('2. denies a signed-in user who is not a participant', async () => {
      await assertFails(getDoc(doc(stranger(), paths.game(GAME_ID))))
    })

    it('3. allows both participants', async () => {
      const redSnap = await assertSucceeds(getDoc(doc(red(), paths.game(GAME_ID))))
      expect(redSnap.exists()).toBe(true)
      expect(redSnap.data()?.turn).toBe('RED')
      await assertSucceeds(getDoc(doc(blue(), paths.game(GAME_ID))))
    })
  })

  /* ----------------------------------------------- private player documents -- */

  describe('games/{gameId}/players/{uid} - the rank vault', () => {
    it('4. denies each player the opponent private document, in both directions', async () => {
      // RED reaching for BLUE's ranks.
      await assertFails(getDoc(doc(red(), paths.player(GAME_ID, BLUE_UID))))
      // BLUE reaching for RED's ranks.
      await assertFails(getDoc(doc(blue(), paths.player(GAME_ID, RED_UID))))
      // And nobody else gets in either.
      await assertFails(getDoc(doc(stranger(), paths.player(GAME_ID, RED_UID))))
      await assertFails(getDoc(doc(anonymous(), paths.player(GAME_ID, RED_UID))))
    })

    it('5. allows a player to read their own private document', async () => {
      const snap = await assertSucceeds(getDoc(doc(red(), paths.player(GAME_ID, RED_UID))))
      expect(snap.data()?.ranks).toEqual({ 'RED-FLAG-0': 'FLAG', 'RED-SPY-0': 'SPY' })
    })

    it('7. denies a player writing their own private document (no rank swaps mid-game)', async () => {
      await assertFails(
        updateDoc(doc(red(), paths.player(GAME_ID, RED_UID)), {
          ranks: { 'RED-FLAG-0': 'FIVE_STAR_GENERAL' },
        }),
      )
      await assertFails(
        setDoc(doc(red(), paths.player(GAME_ID, RED_UID)), asData(makePlayerDoc(RED_UID, 'RED'))),
      )
      await assertFails(deleteDoc(doc(red(), paths.player(GAME_ID, RED_UID))))
    })
  })

  /* --------------------------------------------------------- game mutations -- */

  describe('games/{gameId} writes are closed to every client', () => {
    it('6. denies updating turn, winnerId and status', async () => {
      await assertFails(updateDoc(doc(red(), paths.game(GAME_ID)), { turn: 'RED' }))
      await assertFails(updateDoc(doc(blue(), paths.game(GAME_ID)), { turn: 'BLUE' }))
      await assertFails(updateDoc(doc(red(), paths.game(GAME_ID)), { winnerId: RED_UID }))
      await assertFails(updateDoc(doc(blue(), paths.game(GAME_ID)), { status: 'FINISHED' }))
    })

    it('6b. denies creating and deleting a game document', async () => {
      await assertFails(setDoc(doc(red(), paths.game('game-forged')), asData(makeGame())))
      await assertFails(deleteDoc(doc(red(), paths.game(GAME_ID))))
    })

    it('12. denies either participant modifying a finished game', async () => {
      await assertFails(updateDoc(doc(red(), paths.game(FINISHED_GAME_ID)), { status: 'PLAYING' }))
      await assertFails(
        updateDoc(doc(blue(), paths.game(FINISHED_GAME_ID)), {
          winnerId: BLUE_UID,
          loserId: RED_UID,
        }),
      )
      await assertFails(updateDoc(doc(blue(), paths.game(FINISHED_GAME_ID)), { isDraw: true }))
      // Still readable by its participants, which is what the post-game screen needs.
      await assertSucceeds(getDoc(doc(blue(), paths.game(FINISHED_GAME_ID))))
    })
  })

  /* ---------------------------------------------------------------- presence -- */

  describe('games/{gameId}/presence/{uid}', () => {
    it('8a. allows a participant to write exactly {uid, connected, lastSeenAt}', async () => {
      await assertSucceeds(
        setDoc(doc(red(), paths.presence(GAME_ID, RED_UID)), asData(makePresence(RED_UID))),
      )
      await assertSucceeds(
        updateDoc(doc(red(), paths.presence(GAME_ID, RED_UID)), {
          connected: false,
          lastSeenAt: NOW + 1000,
        }),
      )
    })

    it('8b. denies a presence write carrying any extra field', async () => {
      await assertFails(
        setDoc(doc(red(), paths.presence(GAME_ID, RED_UID)), {
          ...makePresence(RED_UID),
          ranks: { 'RED-FLAG-0': 'FLAG' },
        }),
      )
      await assertFails(updateDoc(doc(red(), paths.presence(GAME_ID, RED_UID)), { cheat: true }))
    })

    it('8c. denies a malformed presence document', async () => {
      await assertFails(
        setDoc(doc(red(), paths.presence(GAME_ID, RED_UID)), {
          uid: RED_UID,
          connected: 'yes',
          lastSeenAt: NOW,
        }),
      )
      await assertFails(
        setDoc(doc(red(), paths.presence(GAME_ID, RED_UID)), { uid: RED_UID, connected: true }),
      )
    })

    it('8d. denies writing the opponent presence document', async () => {
      await assertFails(
        setDoc(doc(red(), paths.presence(GAME_ID, BLUE_UID)), asData(makePresence(BLUE_UID))),
      )
      await assertFails(
        updateDoc(doc(blue(), paths.presence(GAME_ID, RED_UID)), { connected: false }),
      )
      await assertFails(deleteDoc(doc(red(), paths.presence(GAME_ID, RED_UID))))
    })

    it('8e. allows a participant to read the opponent presence, denies outsiders', async () => {
      await assertSucceeds(getDoc(doc(red(), paths.presence(GAME_ID, BLUE_UID))))
      await assertFails(getDoc(doc(stranger(), paths.presence(GAME_ID, RED_UID))))
      await assertFails(getDoc(doc(anonymous(), paths.presence(GAME_ID, RED_UID))))
    })
  })

  /* ------------------------------------------------------------------ events -- */

  describe('games/{gameId}/events/{eventId}', () => {
    const forgedEvent = {
      id: 'event-forged',
      type: 'GAME_FINISHED',
      turnNumber: 8,
      player: 'RED',
      playerId: RED_UID,
      from: null,
      to: null,
      pieceId: null,
      combat: null,
      result: { outcome: 'WIN', winner: 'RED', loser: 'BLUE', reason: 'FLAG_CAPTURED' },
      createdAt: NOW,
    }

    it('9. denies every client writing an event', async () => {
      await assertFails(setDoc(doc(red(), `${paths.events(GAME_ID)}/event-forged`), forgedEvent))
      await assertFails(addDoc(collection(blue(), paths.events(GAME_ID)), forgedEvent))
      await assertFails(
        updateDoc(doc(red(), `${paths.events(GAME_ID)}/event-1`), { turnNumber: 99 }),
      )
      await assertFails(deleteDoc(doc(red(), `${paths.events(GAME_ID)}/event-1`)))
      await assertFails(
        setDoc(doc(anonymous(), `${paths.events(GAME_ID)}/event-anon`), forgedEvent),
      )
    })

    it('9b. allows participants to read the log and denies everyone else', async () => {
      await assertSucceeds(getDoc(doc(red(), `${paths.events(GAME_ID)}/event-1`)))
      await assertSucceeds(getDoc(doc(blue(), `${paths.events(GAME_ID)}/event-1`)))
      await assertFails(getDoc(doc(stranger(), `${paths.events(GAME_ID)}/event-1`)))
      await assertFails(getDoc(doc(anonymous(), `${paths.events(GAME_ID)}/event-1`)))
    })
  })

  /* ------------------------------------------------------------- inviteCodes -- */

  describe('inviteCodes/{code}', () => {
    it('10. is unreadable and unwritable by anyone, signed in or not', async () => {
      await assertFails(getDoc(doc(anonymous(), paths.inviteCode(INVITE_CODE))))
      await assertFails(getDoc(doc(red(), paths.inviteCode(INVITE_CODE))))
      await assertFails(getDoc(doc(stranger(), paths.inviteCode(INVITE_CODE))))
      await assertFails(
        setDoc(doc(red(), paths.inviteCode('ZZZ999')), {
          code: 'ZZZ999',
          gameId: GAME_ID,
          createdAt: NOW,
        }),
      )
      await assertFails(deleteDoc(doc(red(), paths.inviteCode(INVITE_CODE))))
    })
  })

  /* ------------------------------------------------------------------- users -- */

  describe('users/{uid}', () => {
    it('11a. allows a user to update their own displayName and photoURL', async () => {
      await assertSucceeds(
        updateDoc(doc(red(), paths.user(RED_UID)), { displayName: 'Bagong Pangalan' }),
      )
      await assertSucceeds(
        updateDoc(doc(red(), paths.user(RED_UID)), { photoURL: 'https://example.com/a.png' }),
      )
    })

    it('11b. denies a user editing their own stats', async () => {
      await assertFails(
        updateDoc(doc(red(), paths.user(RED_UID)), {
          stats: { wins: 99, losses: 0, draws: 0, played: 99 },
        }),
      )
      await assertFails(updateDoc(doc(red(), paths.user(RED_UID)), { 'stats.wins': 99 }))
      // Smuggling stats alongside an allowed field does not help.
      await assertFails(
        updateDoc(doc(red(), paths.user(RED_UID)), {
          displayName: 'Sneaky',
          stats: { wins: 99, losses: 0, draws: 0, played: 99 },
        }),
      )
      await assertFails(updateDoc(doc(red(), paths.user(RED_UID)), { isGuest: true }))
    })

    it('11c. denies writing another user document', async () => {
      await assertFails(updateDoc(doc(red(), paths.user(BLUE_UID)), { displayName: 'Pwned' }))
      await assertFails(setDoc(doc(red(), paths.user(STRANGER_UID)), asData(makeUser(STRANGER_UID))))
      await assertFails(deleteDoc(doc(red(), paths.user(BLUE_UID))))
    })

    it('11d. allows creating an own profile with zeroed stats, denies a pre-loaded one', async () => {
      await assertSucceeds(
        setDoc(doc(stranger(), paths.user(STRANGER_UID)), asData(makeUser(STRANGER_UID))),
      )
      await assertFails(
        setDoc(
          doc(stranger(), paths.user(STRANGER_UID)),
          asData(makeUser(STRANGER_UID, { stats: { wins: 10, losses: 0, draws: 0, played: 10 } })),
        ),
      )
      await assertFails(
        setDoc(doc(stranger(), paths.user(STRANGER_UID)), {
          ...makeUser(STRANGER_UID),
          admin: true,
        }),
      )
    })

    it('11e. lets any signed-in player read a profile but blocks anonymous readers', async () => {
      const snap = await assertSucceeds(getDoc(doc(red(), paths.user(BLUE_UID))))
      expect(snap.data()?.displayName).toBe('Heneral')
      await assertFails(getDoc(doc(anonymous(), paths.user(RED_UID))))
    })
  })
})
