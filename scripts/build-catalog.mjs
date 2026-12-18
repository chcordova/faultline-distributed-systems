#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createAjvValidators,
  parseMdxFrontmatter,
  validateCatalogDocument,
  validateCrossModuleInvariants,
  validateMdxCatalogParity,
  validateModuleDocument,
} from './validate-project.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const EXPECTED_MODULE_IDS = ['M01', 'M02', 'M03', 'M04', 'M05', 'M06'];
export const DEFAULT_SCHEMA_VERSION = '1.0.0';

export function buildCatalogObject({
  rootDir = ROOT_DIR,
  schemaVersion = DEFAULT_SCHEMA_VERSION,
} = {}) {
  const modulesDir = path.join(rootDir, 'content/modules');
  if (!fs.existsSync(modulesDir)) {
    throw new Error('No existe el directorio content/modules');
  }

  const validators = createAjvValidators(rootDir);
  const mdxFiles = fs
    .readdirSync(modulesDir)
    .filter((f) => f.endsWith('.mdx'))
    .sort();

  const expectedFiles = EXPECTED_MODULE_IDS.map((id) => `${id}.mdx`);
  const missingFiles = expectedFiles.filter((f) => !mdxFiles.includes(f));
  const extraFiles = mdxFiles.filter((f) => !expectedFiles.includes(f));

  if (missingFiles.length > 0 || extraFiles.length > 0) {
    const parts = [];
    if (missingFiles.length > 0) {
      parts.push(`faltan: ${missingFiles.join(', ')}`);
    }
    if (extraFiles.length > 0) {
      parts.push(`archivos inesperados: ${extraFiles.join(', ')}`);
    }
    throw new Error(
      `Conjunto incompleto o inválido en content/modules/ (${parts.join('; ')})`
    );
  }

  const parsedEntries = [];
  const errors = [];

  for (const fileName of expectedFiles) {
    const relPath = path.posix.join('content/modules', fileName);
    const fullPath = path.join(modulesDir, fileName);
    const expectedModuleId = fileName.replace(/\.mdx$/, '');
    const raw = fs.readFileSync(fullPath, 'utf8');
    const mod = parseMdxFrontmatter(raw);

    const modErrors = validateModuleDocument(mod, relPath, validators, {
      isDefinitive: true,
      expectedModuleId,
    });
    errors.push(...modErrors);
    parsedEntries.push({ mod, sourceLabel: relPath });
  }

  errors.push(...validateCrossModuleInvariants(parsedEntries));

  const catalog = {
    project: 'Syllabus Booster: Arquitectura de Sistemas Distribuidos',
    schema_version: schemaVersion,
    reference_notebook: 'Syllabus Booster: Arquitectura de Sistemas Distribuidos',
    governance: {
      primary_sources_only: true,
      distinguish_standards_vs_drafts: true,
      unique_incident_per_module: true,
      non_overlapping_module_boundaries: true,
    },
    modules: parsedEntries.map((entry) => entry.mod),
  };

  errors.push(
    ...validateCatalogDocument(
      catalog,
      'data/syllabus-booster.json',
      validators,
      { isDefinitive: true }
    )
  );

  errors.push(
    ...validateMdxCatalogParity(
      parsedEntries,
      catalog,
      'data/syllabus-booster.json'
    )
  );

  if (errors.length > 0) {
    throw new Error(
      `No se puede generar data/syllabus-booster.json por ${errors.length} error(es):\n - ${errors.join('\n - ')}`
    );
  }

  return catalog;
}

export function serializeCatalog(catalog) {
  return `${JSON.stringify(catalog, null, 2)}\n`;
}

export function writeCatalog({
  rootDir = ROOT_DIR,
  checkOnly = false,
  schemaVersion = DEFAULT_SCHEMA_VERSION,
} = {}) {
  const catalog = buildCatalogObject({ rootDir, schemaVersion });
  const serialized = serializeCatalog(catalog);
  const outPath = path.join(rootDir, 'data/syllabus-booster.json');

  if (checkOnly) {
    if (!fs.existsSync(outPath)) {
      throw new Error(
        'data/syllabus-booster.json no existe. Ejecuta "npm run build:catalog".'
      );
    }
    const existing = fs.readFileSync(outPath, 'utf8');
    if (existing !== serialized) {
      throw new Error(
        'data/syllabus-booster.json está desactualizado respecto a content/modules/M01..M06.mdx. Ejecuta "npm run build:catalog".'
      );
    }
    return { status: 'in-sync', outPath, moduleCount: catalog.modules.length };
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, serialized, 'utf8');
  return { status: 'written', outPath, moduleCount: catalog.modules.length };
}

function main() {
  const checkOnly = process.argv.includes('--check');
  const result = writeCatalog({ rootDir: ROOT_DIR, checkOnly });
  if (result.status === 'in-sync') {
    console.log(
      `[PASS] data/syllabus-booster.json sincronizado (${result.moduleCount}/6 módulos, byte-for-byte idempotente).`
    );
  } else {
    console.log(
      `[PASS] Generado data/syllabus-booster.json (${result.moduleCount}/6 módulos) desde content/modules/M01..M06.mdx.`
    );
  }
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isMain) {
  try {
    main();
  } catch (err) {
    console.error(`[FAIL] ${err.message}`);
    process.exit(1);
  }
}
