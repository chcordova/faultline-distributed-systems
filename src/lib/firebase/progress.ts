import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { getCurrentIdToken, getFirebaseServices } from './client';

export const CATALOG_VERSION = '1.0.0';

export interface AxisLevelProgress {
  level_1: boolean;
  level_2: boolean;
  level_3: boolean;
  updated_at?: string;
}

export interface ChallengeEvaluation {
  score_0_100: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  governance_checks: string[];
  next_steps: string[];
  model?: string;
  evaluated_at?: string;
}

export interface ChallengeSubmission {
  module_id: string;
  challenge_id: string;
  catalog_version: string;
  response_text: string;
  evaluation?: ChallengeEvaluation;
  updated_at: string;
}

const PROGRESS_KEY_PREFIX = 'sb:progress:v2:';
const SUBMISSIONS_KEY_PREFIX = 'sb:submissions:v2:';

function progressStorageKey(uid?: string | null): string {
  return `${PROGRESS_KEY_PREFIX}${uid || 'guest'}`;
}

function submissionsStorageKey(uid?: string | null): string {
  return `${SUBMISSIONS_KEY_PREFIX}${uid || 'guest'}`;
}

function purgeLegacyUnscopedKeys(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem('sb:progress:v1');
    window.localStorage.removeItem('sb:submissions:v1');
    window.localStorage.removeItem('sb:checklist:v1');
  } catch {
    // Ignore storage errors
  }
}

function readLocalMap<T>(key: string): Record<string, T> {
  if (typeof window === 'undefined') return {};
  purgeLegacyUnscopedKeys();
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function writeLocalMap<T>(key: string, map: Record<string, T>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadAllProgress(): Promise<
  Record<string, AxisLevelProgress>
> {
  const services = getFirebaseServices();
  const uid = services?.auth.currentUser?.uid ?? null;
  const storageKey = progressStorageKey(uid);
  const local = readLocalMap<AxisLevelProgress>(storageKey);

  if (!services || !uid) {
    return local;
  }

  try {
    const snap = await getDocs(collection(services.db, 'users', uid, 'progress'));
    const cloud: Record<string, AxisLevelProgress> = {};
    snap.forEach((docSnap) => {
      const data = docSnap.data() as AxisLevelProgress;
      cloud[docSnap.id] = {
        level_1: Boolean(data.level_1),
        level_2: Boolean(data.level_2),
        level_3: Boolean(data.level_3),
        updated_at: data.updated_at,
      };
    });
    writeLocalMap(storageKey, cloud);
    return cloud;
  } catch {
    return local;
  }
}

export async function loadModuleProgress(
  moduleId: string
): Promise<Record<string, AxisLevelProgress>> {
  const services = getFirebaseServices();
  const uid = services?.auth.currentUser?.uid ?? null;
  const storageKey = progressStorageKey(uid);
  const local = readLocalMap<AxisLevelProgress>(storageKey);

  if (!services || !uid) {
    return local;
  }

  try {
    const q = query(
      collection(services.db, 'users', uid, 'progress'),
      where('module_id', '==', moduleId)
    );
    const snap = await getDocs(q);
    const next: Record<string, AxisLevelProgress> = { ...local };
    for (const key of Object.keys(next)) {
      if (key.startsWith(`${moduleId}-`)) {
        delete next[key];
      }
    }
    snap.forEach((docSnap) => {
      const data = docSnap.data() as AxisLevelProgress;
      next[docSnap.id] = {
        level_1: Boolean(data.level_1),
        level_2: Boolean(data.level_2),
        level_3: Boolean(data.level_3),
        updated_at: data.updated_at,
      };
    });
    writeLocalMap(storageKey, next);
    return next;
  } catch {
    return local;
  }
}

export async function saveAxisProgress(
  moduleId: string,
  axisId: string,
  state: AxisLevelProgress
): Promise<{ syncedToCloud: boolean }> {
  const payload = {
    module_id: moduleId,
    axis_id: axisId,
    catalog_version: CATALOG_VERSION,
    level_1: Boolean(state.level_1),
    level_2: Boolean(state.level_2),
    level_3: Boolean(state.level_3),
    updated_at: new Date().toISOString(),
  };

  const services = getFirebaseServices();
  const uid = services?.auth.currentUser?.uid ?? null;
  const storageKey = progressStorageKey(uid);

  const local = readLocalMap<AxisLevelProgress>(storageKey);
  local[axisId] = {
    level_1: payload.level_1,
    level_2: payload.level_2,
    level_3: payload.level_3,
    updated_at: payload.updated_at,
  };
  writeLocalMap(storageKey, local);

  if (!services || !uid) {
    return { syncedToCloud: false };
  }

  await setDoc(doc(services.db, 'users', uid, 'progress', axisId), payload, {
    merge: true,
  });
  return { syncedToCloud: true };
}

export async function loadChallengeSubmission(
  challengeId: string
): Promise<ChallengeSubmission | null> {
  const services = getFirebaseServices();
  const uid = services?.auth.currentUser?.uid ?? null;
  const storageKey = submissionsStorageKey(uid);
  const local = readLocalMap<ChallengeSubmission>(storageKey);

  if (!services || !uid) {
    return local[challengeId] ?? null;
  }

  try {
    const snap = await getDoc(
      doc(services.db, 'users', uid, 'submissions', challengeId)
    );
    if (snap.exists()) {
      const data = snap.data() as ChallengeSubmission;
      local[challengeId] = data;
      writeLocalMap(storageKey, local);
      return data;
    }
    delete local[challengeId];
    writeLocalMap(storageKey, local);
    return null;
  } catch {
    return local[challengeId] ?? null;
  }
}

export async function saveChallengeSubmission(
  moduleId: string,
  challengeId: string,
  responseText: string,
  evaluation?: ChallengeEvaluation
): Promise<{ syncedToCloud: boolean; submission: ChallengeSubmission }> {
  const submission: ChallengeSubmission = {
    module_id: moduleId,
    challenge_id: challengeId,
    catalog_version: CATALOG_VERSION,
    response_text: responseText,
    updated_at: new Date().toISOString(),
    ...(evaluation ? { evaluation } : {}),
  };

  const services = getFirebaseServices();
  const uid = services?.auth.currentUser?.uid ?? null;
  const storageKey = submissionsStorageKey(uid);

  const local = readLocalMap<ChallengeSubmission>(storageKey);
  local[challengeId] = submission;
  writeLocalMap(storageKey, local);

  if (!services || !uid) {
    return { syncedToCloud: false, submission };
  }

  await setDoc(
    doc(services.db, 'users', uid, 'submissions', challengeId),
    submission,
    { merge: true }
  );
  return { syncedToCloud: true, submission };
}

export async function requestAiChallengeEvaluation(params: {
  moduleId: string;
  challengeId: string;
  responseText: string;
}): Promise<{ evaluation: ChallengeEvaluation; cached: boolean }> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error(
      'Configura Firebase (o Emulators locales) e inicia sesión para evaluar retos con IA.'
    );
  }
  const token = await getCurrentIdToken();
  if (!token) {
    throw new Error(
      'Debes iniciar sesión con Firebase Auth para enviar un reto a evaluación IA.'
    );
  }

  const res = await fetch(services.evaluateUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      module_id: params.moduleId,
      challenge_id: params.challengeId,
      response_text: params.responseText,
      catalog_version: CATALOG_VERSION,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    evaluation?: ChallengeEvaluation;
    cached?: boolean;
    error?: string;
  };

  if (!res.ok || !data.evaluation) {
    throw new Error(
      data.error || `Error HTTP ${res.status} al evaluar el reto con IA.`
    );
  }

  return {
    evaluation: data.evaluation,
    cached: Boolean(data.cached),
  };
}
