/**
 * The Firebase Web SDK singleton.
 *
 * SSR NOTE: this module is imported by components that render on the server, so
 * nothing here may touch `window`, `document` or `navigator` at module scope.
 * `initializeApp`/`getAuth`/`getFirestore` are all safe in Node - they only open
 * network connections lazily - so the app itself is created eagerly and only the
 * emulator wiring is deferred behind a browser check.
 */
import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore'

const firebaseConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

/** Reusing an existing app keeps Vite HMR from throwing `duplicate-app`. */
export const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig)

export const auth: Auth = getAuth(app)
export const db: Firestore = getFirestore(app)

export const usingEmulators = import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true'

/**
 * The "connected once" flag lives on `globalThis`, not in a module-level `let`.
 *
 * HMR re-evaluates this module while the underlying `FirebaseApp` survives, so a
 * plain module variable would reset and we would call
 * `connectFirestoreEmulator` a second time on an already-started Firestore -
 * which throws.
 */
interface EmulatorFlagHolder {
  __gogEmulatorsConnected__?: boolean
}
const flagHolder = globalThis as typeof globalThis & EmulatorFlagHolder

function connectEmulatorsOnce(): void {
  if (!usingEmulators || flagHolder.__gogEmulatorsConnected__ === true) return
  flagHolder.__gogEmulatorsConnected__ = true

  // 127.0.0.1 rather than localhost: on Windows `localhost` can resolve to ::1
  // first, which the emulators do not listen on.
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

if (typeof window !== 'undefined') {
  connectEmulatorsOnce()
}
