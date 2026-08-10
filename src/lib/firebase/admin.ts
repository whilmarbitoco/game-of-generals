/**
 * The `firebase-admin` singleton. SERVER ONLY.
 *
 * This module holds privileged credentials and bypasses every security rule, so
 * it must never end up in a browser bundle. There is no `server-only` package
 * here, so we enforce the same guarantee with a hard runtime failure below: if
 * this file is ever evaluated in a browser, the app breaks loudly at import
 * time rather than quietly shipping a service account to the client.
 *
 * EMULATORS: the admin SDK reads `FIRESTORE_EMULATOR_HOST` and
 * `FIREBASE_AUTH_EMULATOR_HOST` from the environment on its own. When those are
 * set (see `.env.example`) every call below is routed to the local Emulator
 * Suite and the credential is never actually used - no extra wiring needed.
 */
import {
  applicationDefault,
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app'
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { ERROR_MESSAGES, type AppErrorCode } from '@/lib/contracts'

if (typeof window !== 'undefined') {
  throw new Error(
    'src/lib/firebase/admin.ts was imported from browser code. It is server-only - ' +
      'call a server function instead.',
  )
}

/**
 * An error that carries an `AppErrorCode`.
 *
 * Shaped so `isSerializedAppError()` from the contract recognises it, which lets
 * server handlers forward it to the client without unwrapping it first.
 */
export class AdminAuthError extends Error {
  readonly __appError = true as const
  readonly code: AppErrorCode

  constructor(code: AppErrorCode) {
    super(ERROR_MESSAGES[code])
    this.name = 'AdminAuthError'
    this.code = code
  }
}

function createAdminApp(): App {
  // `FIREBASE_PROJECT_ID` is optional: ADC and the emulators both infer it.
  const projectId = process.env.FIREBASE_PROJECT_ID
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON

  if (serviceAccountJson !== undefined && serviceAccountJson.trim() !== '') {
    const serviceAccount = JSON.parse(serviceAccountJson) as ServiceAccount
    return initializeApp({ credential: cert(serviceAccount), projectId })
  }

  // Application Default Credentials: the preferred path on GCP, and what the
  // emulators fall back to locally.
  return initializeApp({ credential: applicationDefault(), projectId })
}

/** Reused across hot reloads and across server function invocations. */
export const adminApp: App = getApps().length > 0 ? getApp() : createAdminApp()

export const adminAuth: Auth = getAuth(adminApp)
export const adminDb: Firestore = getFirestore(adminApp)

/**
 * Verify a client-supplied Firebase ID token.
 *
 * Every server action starts here: the uid returned by this function is the only
 * identity the server trusts. A uid sent in the request body is never trusted.
 */
export async function verifyIdToken(idToken: string): Promise<DecodedIdToken> {
  if (idToken.trim() === '') {
    throw new AdminAuthError('UNAUTHENTICATED')
  }

  try {
    return await adminAuth.verifyIdToken(idToken)
  } catch {
    // Expired, revoked, malformed or issued for another project - all of which
    // the user fixes the same way: sign in again.
    throw new AdminAuthError('SESSION_EXPIRED')
  }
}
