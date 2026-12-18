import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';
import { createEvaluateChallengeHandler } from './lib/evaluate-challenge.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (process.env.FUNCTIONS_EMULATOR === 'true' && !process.env.GEMINI_API_KEY) {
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
  },
  handler
);
