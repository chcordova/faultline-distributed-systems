import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { syncCatalogToEmulator } from '../sync-firestore-catalog.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-syllabus-booster';
const FIRESTORE_HOST = process.env.FIRESTORE_EMULATOR_HOST;
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST;

async function signUpEmulatorUser(email, password) {
  const url = `http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Auth emulator signup failed: ${JSON.stringify(data)}`);
  }
  return { uid: data.localId, idToken: data.idToken };
}

function docUrl(docPath) {
  return `http://${FIRESTORE_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${docPath}`;
}

describe(
  'Firebase Local Emulator Suite: Firestore Rules y sync:firestore',
  { skip: !FIRESTORE_HOST || !AUTH_HOST },
  () => {
    it('sincroniza data/syllabus-booster.json a Firestore y aplica lectura pública / escritura denegada en cliente', async () => {
      const synced = await syncCatalogToEmulator({
        rootDir: ROOT_DIR,
        emulatorHost: FIRESTORE_HOST,
        projectId: PROJECT_ID,
      });
      assert.equal(synced.moduleCount, 6);
      assert.equal(synced.schemaVersion, '1.0.0');

      // Lectura pública de catalog_versions/1.0.0 permitida
      const readCatalog = await fetch(docUrl('catalog_versions/1.0.0'));
      assert.equal(readCatalog.status, 200);

      // Lectura pública de syllabus_modules/M01 permitida
      const readM01 = await fetch(docUrl('syllabus_modules/M01'));
      assert.equal(readM01.status, 200);

      // Escritura cliente a catalog_versions debe ser denegada (403)
      const writeCatalog = await fetch(docUrl('catalog_versions/9.9.9'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: { schema_version: { stringValue: '9.9.9' } },
        }),
      });
      assert.equal(writeCatalog.status, 403);
    });

    it('aisla users/{uid}/progress y submissions por propietario y valida esquema en firestore.rules', async () => {
      const userA = await signUpEmulatorUser('alice@syllabus.local', 'Pass1234!');
      const userB = await signUpEmulatorUser('bob@syllabus.local', 'Pass1234!');

      const validProgressBody = JSON.stringify({
        fields: {
          module_id: { stringValue: 'M01' },
          axis_id: { stringValue: 'M01-A1' },
          catalog_version: { stringValue: '1.0.0' },
          level_1: { booleanValue: true },
          level_2: { booleanValue: false },
          level_3: { booleanValue: false },
          updated_at: { stringValue: new Date().toISOString() },
        },
      });

      // Usuario A puede escribir su propio progreso
      const writeOwn = await fetch(
        docUrl(`users/${userA.uid}/progress/M01-A1`),
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.idToken}`,
          },
          body: validProgressBody,
        }
      );
      assert.equal(writeOwn.status, 200);

      // Usuario A puede leer su propio progreso
      const readOwn = await fetch(
        docUrl(`users/${userA.uid}/progress/M01-A1`),
        {
          headers: { Authorization: `Bearer ${userA.idToken}` },
        }
      );
      assert.equal(readOwn.status, 200);

      // Usuario B NO puede leer ni escribir el progreso de Usuario A
      const readCross = await fetch(
        docUrl(`users/${userA.uid}/progress/M01-A1`),
        {
          headers: { Authorization: `Bearer ${userB.idToken}` },
        }
      );
      assert.equal(readCross.status, 403);

      const writeCross = await fetch(
        docUrl(`users/${userA.uid}/progress/M01-A1`),
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userB.idToken}`,
          },
          body: validProgressBody,
        }
      );
      assert.equal(writeCross.status, 403);

      // Usuario A NO puede escribir module_id inválido (M99)
      const writeInvalid = await fetch(
        docUrl(`users/${userA.uid}/progress/M99-A1`),
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.idToken}`,
          },
          body: JSON.stringify({
            fields: {
              module_id: { stringValue: 'M99' },
              axis_id: { stringValue: 'M99-A1' },
              catalog_version: { stringValue: '1.0.0' },
              level_1: { booleanValue: true },
              level_2: { booleanValue: false },
              level_3: { booleanValue: false },
              updated_at: { stringValue: new Date().toISOString() },
            },
          }),
        }
      );
      assert.equal(writeInvalid.status, 403);

      // Usuario A puede guardar una entrega válida en submissions
      const writeSub = await fetch(
        docUrl(`users/${userA.uid}/submissions/CH-M01-PM1`),
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.idToken}`,
          },
          body: JSON.stringify({
            fields: {
              module_id: { stringValue: 'M01' },
              challenge_id: { stringValue: 'CH-M01-PM1' },
              catalog_version: { stringValue: '1.0.0' },
              response_text: { stringValue: 'Análisis post-mortem válido de prueba.' },
              updated_at: { stringValue: new Date().toISOString() },
            },
          }),
        }
      );
      assert.equal(writeSub.status, 200);
    });
  }
);
