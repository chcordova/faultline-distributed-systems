#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val)
      ? { integerValue: String(val) }
      : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function toFirestoreDocument(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = toFirestoreValue(v);
  }
  return { fields };
}

export function loadCanonicalCatalog(rootDir = ROOT_DIR) {
  const catalogPath = path.join(rootDir, 'data/syllabus-booster.json');
  const raw = fs.readFileSync(catalogPath, 'utf8');
  const catalog = JSON.parse(raw);
  const sha256 = crypto.createHash('sha256').update(raw).digest('hex');
  return { catalog, sha256 };
}

export async function syncCatalogToEmulator({
  rootDir = ROOT_DIR,
  emulatorHost = process.env.FIRESTORE_EMULATOR_HOST,
  projectId = process.env.GCLOUD_PROJECT ||
    process.env.PUBLIC_FIREBASE_PROJECT_ID ||
    'demo-syllabus-booster',
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!emulatorHost) {
    throw new Error(
      'Define FIRESTORE_EMULATOR_HOST (p. ej. 127.0.0.1:8080) para sincronizar contra Firestore Emulator.'
    );
  }

  const { catalog, sha256 } = loadCanonicalCatalog(rootDir);
  const syncedAt = new Date().toISOString();
  const baseUrl = `http://${emulatorHost}/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents`;

  const writeDoc = async (docPath, data) => {
    const res = await fetchImpl(`${baseUrl}/${docPath}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer owner',
      },
      body: JSON.stringify(toFirestoreDocument(data)),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(
        `Error escribiendo ${docPath} en Firestore Emulator (HTTP ${res.status}): ${txt.slice(0, 200)}`
      );
    }
  };

  await writeDoc(`catalog_versions/${catalog.schema_version}`, {
    project: catalog.project,
    schema_version: catalog.schema_version,
    reference_notebook: catalog.reference_notebook,
    governance: catalog.governance,
    module_ids: catalog.modules.map((m) => m.module_id),
    catalog_sha256: sha256,
    synced_at: syncedAt,
  });

  for (const mod of catalog.modules) {
    await writeDoc(`syllabus_modules/${mod.module_id}`, {
      ...mod,
      schema_version: catalog.schema_version,
      catalog_sha256: sha256,
      synced_at: syncedAt,
    });
  }

  return {
    projectId,
    schemaVersion: catalog.schema_version,
    moduleCount: catalog.modules.length,
    sha256,
  };
}

function resolveProductionProjectId(rootDir = ROOT_DIR) {
  const projectFlagIdx = process.argv.indexOf('--project');
  if (projectFlagIdx !== -1 && process.argv[projectFlagIdx + 1]) {
    return process.argv[projectFlagIdx + 1].trim();
  }
  const envCandidate =
    process.env.GCLOUD_PROJECT ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.PUBLIC_FIREBASE_PROJECT_ID ||
    '';
  if (envCandidate && !envCandidate.startsWith('demo-')) {
    return envCandidate.trim();
  }
  const rcPath = path.join(rootDir, '.firebaserc');
  if (fs.existsSync(rcPath)) {
    const rc = JSON.parse(fs.readFileSync(rcPath, 'utf8'));
    const fallback = rc?.projects?.production || rc?.projects?.default || '';
    if (fallback && !fallback.startsWith('demo-')) {
      return fallback;
    }
  }
  return '';
}

async function main() {
  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
  if (emulatorHost) {
    const res = await syncCatalogToEmulator({ rootDir: ROOT_DIR, emulatorHost });
    console.log(
      `[PASS] Catálogo v${res.schemaVersion} sincronizado en Firestore Emulator (${res.projectId}): ${res.moduleCount} módulos + snapshot catalog_versions/${res.schemaVersion} (sha256=${res.sha256.slice(0, 12)}).`
    );
    return;
  }

  // Modo producción: requiere firebase-admin (instalado en functions/) y ADC
  const { createRequire } = await import('node:module');
  const requireFromFunctions = createRequire(
    path.join(ROOT_DIR, 'functions/package.json')
  );
  const { initializeApp, applicationDefault, getApps } = requireFromFunctions(
    'firebase-admin/app'
  );
  const { getFirestore } = requireFromFunctions('firebase-admin/firestore');

  const projectId = resolveProductionProjectId(ROOT_DIR);
  if (getApps().length === 0) {
    initializeApp({
      credential: applicationDefault(),
      ...(projectId ? { projectId } : {}),
    });
  }
  const db = getFirestore();
  const { catalog, sha256 } = loadCanonicalCatalog(ROOT_DIR);
  const syncedAt = new Date().toISOString();

  const batch = db.batch();
  batch.set(db.doc(`catalog_versions/${catalog.schema_version}`), {
    project: catalog.project,
    schema_version: catalog.schema_version,
    reference_notebook: catalog.reference_notebook,
    governance: catalog.governance,
    module_ids: catalog.modules.map((m) => m.module_id),
    catalog_sha256: sha256,
    synced_at: syncedAt,
  });

  for (const mod of catalog.modules) {
    batch.set(db.doc(`syllabus_modules/${mod.module_id}`), {
      ...mod,
      schema_version: catalog.schema_version,
      catalog_sha256: sha256,
      synced_at: syncedAt,
    });
  }

  await batch.commit();
  console.log(
    `[PASS] Catálogo v${catalog.schema_version} sincronizado en Cloud Firestore (${projectId || 'proyecto ADC'}): ${catalog.modules.length} módulos, sha256=${sha256.slice(0, 12)}.`
  );
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isMain) {
  main().catch((err) => {
    console.error(`[FAIL] ${err.message}`);
    process.exit(1);
  });
}
