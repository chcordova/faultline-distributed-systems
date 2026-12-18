import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  connectAuthEmulator,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  type Firestore,
} from 'firebase/firestore';

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  projectId: string;
  measurementId: string;
  isEmulator: boolean;
  evaluateUrl: string;
}

let cachedServices: FirebaseServices | null = null;
let emulatorsConnected = false;

export function getFirebaseServices(): FirebaseServices | null {
  if (typeof window === 'undefined') return null;
  if (cachedServices) return cachedServices;

  const isEmulator =
    import.meta.env.PUBLIC_USE_FIREBASE_EMULATORS === 'true';
  const projectId =
    import.meta.env.PUBLIC_FIREBASE_PROJECT_ID ||
    (isEmulator ? 'demo-syllabus-booster' : '');

  if (!projectId) {
    return null;
  }

  const measurementId =
    import.meta.env.PUBLIC_FIREBASE_MEASUREMENT_ID || '';

  const config = {
    apiKey:
      import.meta.env.PUBLIC_FIREBASE_API_KEY ||
      (isEmulator ? 'demo-api-key' : ''),
    authDomain:
      import.meta.env.PUBLIC_FIREBASE_AUTH_DOMAIN ||
      `${projectId}.firebaseapp.com`,
    projectId,
    appId:
      import.meta.env.PUBLIC_FIREBASE_APP_ID ||
      (isEmulator ? '1:000000000000:web:demo' : ''),
    ...(measurementId ? { measurementId } : {}),
  };

  if (!config.apiKey) {
    return null;
  }

  const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);

  if (isEmulator && !emulatorsConnected) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    emulatorsConnected = true;
  }

  const evaluateUrl =
    import.meta.env.PUBLIC_FUNCTIONS_EVALUATE_URL ||
    (isEmulator
      ? `http://127.0.0.1:5001/${projectId}/us-central1/evaluateChallenge`
      : `/api/evaluateChallenge`);

  cachedServices = {
    app,
    auth,
    db,
    projectId,
    measurementId,
    isEmulator,
    evaluateUrl,
  };
  return cachedServices;
}

export function onAuthChange(cb: (user: User | null) => void): () => void {
  const services = getFirebaseServices();
  if (!services) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(services.auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase no está configurado en las variables PUBLIC_FIREBASE_*.');
  }
  if (services.isEmulator) {
    return signInDemoEmulator();
  }
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(services.auth, provider);
  return cred.user;
}

export async function signInDemoEmulator(): Promise<User> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase Emulator no está habilitado.');
  }
  const email = 'architect@syllabus.local';
  const pass = 'SyllabusDemo2026!';
  try {
    const cred = await signInWithEmailAndPassword(services.auth, email, pass);
    return cred.user;
  } catch {
    const cred = await createUserWithEmailAndPassword(
      services.auth,
      email,
      pass
    );
    return cred.user;
  }
}

export function clearAuthenticatedLocalCaches(): void {
  if (typeof window === 'undefined') return;
  try {
    // Limpia claves legacy v1 sin aislamiento de usuario
    window.localStorage.removeItem('sb:progress:v1');
    window.localStorage.removeItem('sb:submissions:v1');
    window.localStorage.removeItem('sb:checklist:v1');

    // Limpia cualquier caché v2 asociada a un uid autenticado (preserva solo :guest)
    const prefixes = ['sb:progress:v2:', 'sb:submissions:v2:', 'sb:checklist:v2:'];
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (
        prefixes.some((p) => key.startsWith(p)) &&
        !key.endsWith(':guest')
      ) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function signOutUser(): Promise<void> {
  clearAuthenticatedLocalCaches();
  const services = getFirebaseServices();
  if (!services) return;
  await signOut(services.auth);
}

export async function getCurrentIdToken(): Promise<string | null> {
  const services = getFirebaseServices();
  if (!services?.auth.currentUser) return null;
  return services.auth.currentUser.getIdToken();
}
