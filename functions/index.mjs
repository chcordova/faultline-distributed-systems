import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import {
  createEvaluateChallengeHandler,
  evaluateRateLimitState,
} from './lib/evaluate-challenge.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isEmulator = process.env.FUNCTIONS_EMULATOR === 'true';

const geminiApiKey = defineSecret('GEMINI_API_KEY');

if (isEmulator && !process.env.GEMINI_API_KEY) {
  const rootEnvPath = path.resolve(__dirname, '../.env');
  if (fs.existsSync(rootEnvPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(rootEnvPath);
  }
}

if (getApps().length === 0) {
  initializeApp();
}

function loadCatalog() {
  const candidates = [
    path.join(__dirname, 'data/syllabus-booster.json'),
    path.resolve(__dirname, '../data/syllabus-booster.json'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return JSON.parse(fs.readFileSync(candidate, 'utf8'));
    }
  }
  throw new Error('No se encontró data/syllabus-booster.json para evaluar retos.');
}

const catalog = loadCatalog();
const db = getFirestore();
const auth = getAuth();

const handler = createEvaluateChallengeHandler({
  verifyIdToken: (token) => auth.verifyIdToken(token),
  catalog,
  getApiKey: () => {
    try {
      const secretVal = geminiApiKey.value();
      if (secretVal && secretVal.trim()) return secretVal.trim();
    } catch {
      // En emulador local sin functions/.secret.local usamos .env de la raíz
    }
    return process.env.GEMINI_API_KEY || '';
  },
  allowOfflineFallback: isEmulator,
  getExistingSubmission: async (uid, challengeId) => {
    const snap = await db.doc(`users/${uid}/submissions/${challengeId}`).get();
    return snap.exists ? snap.data() : null;
  },
  consumeRateLimit: async (uid, nowMs) => {
    const ref = db.doc(`_server_rate_limits/${uid}`);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const decision = evaluateRateLimitState(
        snap.exists ? snap.data() : null,
        nowMs
      );
      if (!decision.allowed) {
        return decision;
      }
      tx.set(ref, decision.nextState, { merge: true });
      return { allowed: true };
    });
  },
  saveSubmission: async (uid, submission) => {
    await db
      .doc(`users/${uid}/submissions/${submission.challenge_id}`)
      .set(submission, { merge: true });
  },
});

export const evaluateChallenge = onRequest(
  {
    region: 'us-central1',
    cors: true,
    maxInstances: 10,
    timeoutSeconds: 60,
    secrets: [geminiApiKey],
  },
  handler
);
