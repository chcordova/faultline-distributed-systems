#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const sourceCatalog = path.join(ROOT_DIR, 'data/syllabus-booster.json');
const targetDir = path.join(ROOT_DIR, 'functions/data');
const targetCatalog = path.join(targetDir, 'syllabus-booster.json');

if (!fs.existsSync(sourceCatalog)) {
  console.error(
    '[FAIL] No existe data/syllabus-booster.json. Ejecuta primero "npm run build:catalog".'
  );
  process.exit(1);
}

const raw = fs.readFileSync(sourceCatalog, 'utf8');
const parsed = JSON.parse(raw);

if (!parsed?.schema_version || !Array.isArray(parsed?.modules) || parsed.modules.length !== 6) {
  console.error(
    '[FAIL] data/syllabus-booster.json no contiene el catálogo canónico completo de 6 módulos.'
  );
  process.exit(1);
}

fs.mkdirSync(targetDir, { recursive: true });
fs.writeFileSync(targetCatalog, raw, 'utf8');

console.log(
  `[PASS] Catálogo v${parsed.schema_version} (${parsed.modules.length} módulos) empaquetado en functions/data/syllabus-booster.json.`
);
