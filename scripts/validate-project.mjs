#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse as parseYaml } from 'yaml';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const MODULE_ID_RE = /^M0[1-6]$/;
const MODULE_FILENAME_RE = /^(M0[1-6])\.mdx$/;

export class Report {
  constructor() {
    this.passed = [];
    this.warnings = [];
    this.errors = [];
  }

  pass(message) {
    this.passed.push(message);
  }

  warn(message) {
    this.warnings.push(message);
  }

  error(message) {
    this.errors.push(message);
  }
}

export function createAjvValidators(rootDir = ROOT_DIR) {
  const moduleSchemaPath = path.join(
    rootDir,
    'schemas/module-frontmatter.schema.json'
  );
  const syllabusSchemaPath = path.join(
    rootDir,
    'schemas/syllabus-booster.schema.json'
  );

  const moduleSchema = JSON.parse(fs.readFileSync(moduleSchemaPath, 'utf8'));
  const syllabusSchema = JSON.parse(fs.readFileSync(syllabusSchemaPath, 'utf8'));

  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  ajv.addSchema(moduleSchema);

  const validateModuleSchema = ajv.getSchema(moduleSchema.$id);
  const validateSyllabusSchema = ajv.compile(syllabusSchema);

  if (!validateModuleSchema) {
    throw new Error(
      `No se pudo registrar el esquema de módulo con $id="${moduleSchema.$id}"`
    );
  }

  return {
    moduleSchema,
    syllabusSchema,
    validateModuleSchema,
    validateSyllabusSchema,
  };
}

export function formatAjvErrors(errors, sourceLabel) {
  if (!Array.isArray(errors) || errors.length === 0) return [];
  const seen = new Set();
  const formatted = [];
  for (const err of errors) {
    const loc = err.instancePath || '/';
    const extra =
      err.keyword === 'additionalProperties' && err.params?.additionalProperty
        ? ` ("${err.params.additionalProperty}")`
        : '';
    const msg = `${sourceLabel} [AJV ${loc}]: ${err.message}${extra}`;
    if (!seen.has(msg)) {
      seen.add(msg);
      formatted.push(msg);
    }
  }
  return formatted;
}

export function parseMdxFrontmatter(content) {
  const normalized = content.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!match) {
    throw new Error(
      'No se encontró frontmatter delimitado por --- al inicio del MDX'
    );
  }

  const parsed = parseYaml(match[1], { prettyErrors: true });
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('El frontmatter MDX debe ser un objeto YAML válido');
  }
  return parsed;
}

export function validateModuleSemantics(mod, sourceLabel, options = {}) {
  const { isDefinitive = false, expectedModuleId = null } = options;
  const errors = [];

  if (!mod || typeof mod !== 'object' || Array.isArray(mod)) {
    return errors;
  }

  const moduleId = mod.module_id;

  if (isDefinitive && mod.status === 'fixture') {
    errors.push(
      `${sourceLabel}.status: "fixture" no está permitido en archivos definitivos`
    );
  }

  if (expectedModuleId && moduleId !== expectedModuleId) {
    errors.push(
      `${sourceLabel}.module_id: "${String(moduleId)}" no coincide con el archivo esperado "${expectedModuleId}.mdx"`
    );
  }

  const hasValidModuleId =
    typeof moduleId === 'string' && MODULE_ID_RE.test(moduleId);

  const seenAxes = new Set();
  for (const [idx, axis] of (mod.axes ?? []).entries()) {
    const axisId = axis?.axis_id;
    if (typeof axisId !== 'string') continue;
    const ctx = `${sourceLabel}.axes[${idx}].axis_id`;
    if (hasValidModuleId && !axisId.startsWith(`${moduleId}-A`)) {
      errors.push(`${ctx}: "${axisId}" no pertenece al módulo "${moduleId}"`);
    }
    if (seenAxes.has(axisId)) {
      errors.push(`${ctx}: duplicado "${axisId}"`);
    }
    seenAxes.add(axisId);
  }

  const seenCards = new Set();
  for (const [idx, card] of (mod.tradeoff_cards ?? []).entries()) {
    const cardId = card?.card_id;
    if (typeof cardId !== 'string') continue;
    const ctx = `${sourceLabel}.tradeoff_cards[${idx}].card_id`;
    if (hasValidModuleId && !cardId.startsWith(`TO-${moduleId}-`)) {
      errors.push(`${ctx}: "${cardId}" no pertenece al módulo "${moduleId}"`);
    }
    if (seenCards.has(cardId)) {
      errors.push(`${ctx}: duplicado "${cardId}"`);
    }
    seenCards.add(cardId);
  }

  const declaredIncidents = new Set(
    Array.isArray(mod.incidents) ? mod.incidents : []
  );

  const seenChallenges = new Set();
  for (const [idx, ch] of (mod.challenges ?? []).entries()) {
    const challengeId = ch?.challenge_id;
    const ctx = `${sourceLabel}.challenges[${idx}]`;

    if (typeof challengeId === 'string') {
      if (hasValidModuleId) {
        const expectedPrefix =
          ch.type === 'post-mortem'
            ? `CH-${moduleId}-PM`
            : ch.type === 'adr'
              ? `CH-${moduleId}-ADR`
              : `CH-${moduleId}-`;
        if (!challengeId.startsWith(expectedPrefix)) {
          errors.push(
            `${ctx}.challenge_id: "${challengeId}" no corresponde al módulo "${moduleId}"`
          );
        }
      }
      if (seenChallenges.has(challengeId)) {
        errors.push(`${ctx}.challenge_id: duplicado "${challengeId}"`);
      }
      seenChallenges.add(challengeId);
    }

    if (
      typeof ch?.incident_id === 'string' &&
      !declaredIncidents.has(ch.incident_id)
    ) {
      errors.push(
        `${ctx}.incident_id: "${ch.incident_id}" debe estar declarado en "${sourceLabel}.incidents"`
      );
    }
  }

  const seenReferences = new Set();
  for (const [idx, ref] of (mod.references ?? []).entries()) {
    const refId = ref?.id;
    if (typeof refId !== 'string') continue;
    if (seenReferences.has(refId)) {
      errors.push(`${sourceLabel}.references[${idx}].id: duplicado "${refId}"`);
    }
    seenReferences.add(refId);
  }

  return errors;
}

export function validateCrossModuleInvariants(entries) {
  const errors = [];
  const seenModules = new Map();
  const seenAxes = new Map();
  const seenCards = new Map();
  const seenChallenges = new Map();
  const incidentOwners = new Map();

  for (const { mod, sourceLabel } of entries) {
    if (!mod || typeof mod !== 'object' || Array.isArray(mod)) continue;
    const moduleId = mod.module_id;

    if (typeof moduleId === 'string') {
      if (seenModules.has(moduleId)) {
        errors.push(
          `${sourceLabel}: module_id duplicado "${moduleId}" (ya definido en ${seenModules.get(moduleId)})`
        );
      } else {
        seenModules.set(moduleId, sourceLabel);
      }
    }

    for (const axis of mod.axes ?? []) {
      const axisId = axis?.axis_id;
      if (typeof axisId !== 'string') continue;
      if (seenAxes.has(axisId)) {
        errors.push(
          `${sourceLabel}: axis_id duplicado globalmente "${axisId}" (ya definido en ${seenAxes.get(axisId)})`
        );
      } else {
        seenAxes.set(axisId, sourceLabel);
      }
    }

    for (const card of mod.tradeoff_cards ?? []) {
      const cardId = card?.card_id;
      if (typeof cardId !== 'string') continue;
      if (seenCards.has(cardId)) {
        errors.push(
          `${sourceLabel}: card_id duplicado globalmente "${cardId}" (ya definido en ${seenCards.get(cardId)})`
        );
      } else {
        seenCards.set(cardId, sourceLabel);
      }
    }

    for (const ch of mod.challenges ?? []) {
      const chId = ch?.challenge_id;
      if (typeof chId === 'string') {
        if (seenChallenges.has(chId)) {
          errors.push(
            `${sourceLabel}: challenge_id duplicado globalmente "${chId}" (ya definido en ${seenChallenges.get(chId)})`
          );
        } else {
          seenChallenges.set(chId, sourceLabel);
        }
      }

      if (typeof ch?.incident_id === 'string' && typeof moduleId === 'string') {
        const owner = incidentOwners.get(ch.incident_id);
        if (owner && owner.moduleId !== moduleId) {
          errors.push(
            `${sourceLabel}: incidente "${ch.incident_id}" ya asignado al módulo "${owner.moduleId}" (${owner.sourceLabel})`
          );
        } else if (!owner) {
          incidentOwners.set(ch.incident_id, { moduleId, sourceLabel });
        }
      }
    }

    for (const inc of mod.incidents ?? []) {
      if (typeof inc !== 'string' || typeof moduleId !== 'string') continue;
      const owner = incidentOwners.get(inc);
      if (owner && owner.moduleId !== moduleId) {
        errors.push(
          `${sourceLabel}: incidente "${inc}" ya asignado al módulo "${owner.moduleId}" (${owner.sourceLabel})`
        );
      } else if (!owner) {
        incidentOwners.set(inc, { moduleId, sourceLabel });
      }
    }
  }

  return errors;
}

export function validateModuleDocument(
  mod,
  sourceLabel,
  validators,
  options = {}
) {
  const errors = [];
  const ok = validators.validateModuleSchema(mod);
  if (!ok) {
    errors.push(...formatAjvErrors(validators.validateModuleSchema.errors, sourceLabel));
  }
  errors.push(...validateModuleSemantics(mod, sourceLabel, options));
  return errors;
}

export function validateCatalogDocument(
  catalog,
  sourceLabel,
  validators,
  options = {}
) {
  const { isDefinitive = false } = options;
  const errors = [];

  const ok = validators.validateSyllabusSchema(catalog);
  if (!ok) {
    errors.push(
      ...formatAjvErrors(validators.validateSyllabusSchema.errors, sourceLabel)
    );
  }

  if (Array.isArray(catalog?.modules)) {
    const entries = catalog.modules.map((mod, idx) => ({
      mod,
      sourceLabel: `${sourceLabel}.modules[${idx}]`,
    }));

    for (const entry of entries) {
      errors.push(
        ...validateModuleSemantics(entry.mod, entry.sourceLabel, {
          isDefinitive,
        })
      );
    }

    errors.push(...validateCrossModuleInvariants(entries));
  }

  return errors;
}

export function canonicalizeValue(value) {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (value && typeof value === 'object') {
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      if (value[key] !== undefined) {
        sorted[key] = canonicalizeValue(value[key]);
      }
    }
    return sorted;
  }
  return value;
}

export function validateMdxCatalogParity(mdxEntries, catalog, catalogLabel) {
  const errors = [];
  if (!Array.isArray(mdxEntries) || !Array.isArray(catalog?.modules)) {
    return errors;
  }

  const mdxById = new Map();
  for (const { mod, sourceLabel } of mdxEntries) {
    if (typeof mod?.module_id === 'string') {
      mdxById.set(mod.module_id, { mod, sourceLabel });
    }
  }

  const catalogById = new Map();
  for (const mod of catalog.modules) {
    if (typeof mod?.module_id === 'string') {
      catalogById.set(mod.module_id, mod);
    }
  }

  const allIds = [...new Set([...mdxById.keys(), ...catalogById.keys()])].sort();

  for (const moduleId of allIds) {
    const mdxItem = mdxById.get(moduleId);
    const catMod = catalogById.get(moduleId);

    if (!mdxItem) {
      errors.push(
        `Paridad MDX↔JSON (${catalogLabel}): módulo "${moduleId}" existe en el catálogo JSON pero falta content/modules/${moduleId}.mdx`
      );
      continue;
    }

    if (!catMod) {
      errors.push(
        `Paridad MDX↔JSON (${catalogLabel}): módulo "${moduleId}" existe en ${mdxItem.sourceLabel} pero falta en ${catalogLabel}`
      );
      continue;
    }

    const mdxNorm = canonicalizeValue(mdxItem.mod);
    const catNorm = canonicalizeValue(catMod);

    if (JSON.stringify(mdxNorm) !== JSON.stringify(catNorm)) {
      const keys = [
        ...new Set([...Object.keys(mdxNorm), ...Object.keys(catNorm)]),
      ].sort();
      const diffKeys = keys.filter(
        (k) => JSON.stringify(mdxNorm[k]) !== JSON.stringify(catNorm[k])
      );
      errors.push(
        `Paridad MDX↔JSON (${catalogLabel}): desfase en módulo "${moduleId}" entre ${mdxItem.sourceLabel} y ${catalogLabel} en campos: ${diffKeys.join(', ')}`
      );
    }
  }

  return errors;
}

function checkProjectStructure(rootDir, report) {
  const requiredPaths = [
    '.agents/rules/governance.md',
    'AGENTS.md',
    'package.json',
    'astro.config.mjs',
    '.gitignore',
    '.gitattributes',
    'README.md',
    'docs/governance.md',
    'schemas/module-frontmatter.schema.json',
    'schemas/syllabus-booster.schema.json',
    'content/modules',
    'data',
    'scripts/validate-project.mjs',
    'scripts/validate-devcontainer.mjs',
  ];

  for (const relPath of requiredPaths) {
    if (fs.existsSync(path.join(rootDir, relPath))) {
      report.pass(`Existe: ${relPath}`);
    } else {
      report.error(`Falta ruta requerida: ${relPath}`);
    }
  }
}

function checkSchemasMeta(moduleSchema, syllabusSchema, report) {
  if (
    moduleSchema.$schema === 'https://json-schema.org/draft/2020-12/schema' &&
    moduleSchema.properties?.module_id?.pattern === '^M0[1-6]$' &&
    moduleSchema.properties?.axes?.items?.properties?.axis_id?.pattern ===
      '^M0[1-6]-A[1-9]\\d*$'
  ) {
    report.pass('Meta-validación de schemas/module-frontmatter.schema.json OK');
  } else {
    report.error(
      'schemas/module-frontmatter.schema.json no cumple meta-reglas esperadas'
    );
  }

  if (
    syllabusSchema.$schema === 'https://json-schema.org/draft/2020-12/schema' &&
    syllabusSchema.properties?.modules?.items?.$ref ===
      './module-frontmatter.schema.json'
  ) {
    report.pass(
      'Meta-validación de schemas/syllabus-booster.schema.json OK (deduplicado con $ref)'
    );
  } else {
    report.error(
      'schemas/syllabus-booster.schema.json debe referenciar ./module-frontmatter.schema.json vía $ref'
    );
  }
}

export function validateProject({ rootDir = ROOT_DIR, mdxOnly = false } = {}) {
  const report = new Report();
  const resolvePath = (...parts) => path.join(rootDir, ...parts);

  let validators;
  try {
    validators = createAjvValidators(rootDir);
    report.pass('JSON válido: schemas/module-frontmatter.schema.json');
    report.pass('JSON válido: schemas/syllabus-booster.schema.json');
    report.pass('Motor AJV 2020-12 cargado y esquemas compilados con $ref');
  } catch (err) {
    report.error(`Error cargando esquemas/AJV: ${err.message}`);
    return report;
  }

  if (!mdxOnly) {
    checkProjectStructure(rootDir, report);
    try {
      JSON.parse(fs.readFileSync(resolvePath('package.json'), 'utf8'));
      report.pass('JSON válido: package.json');
    } catch (err) {
      report.error(`Error al parsear package.json: ${err.message}`);
    }
    checkSchemasMeta(validators.moduleSchema, validators.syllabusSchema, report);
  }

  // 1. Validar archivos MDX
  const modulesDir = resolvePath('content/modules');
  const realMdxFiles = fs.existsSync(modulesDir)
    ? fs
        .readdirSync(modulesDir)
        .filter((f) => f.endsWith('.mdx'))
        .sort()
        .map((f) => path.posix.join('content/modules', f))
    : [];

  const mdxTargets =
    realMdxFiles.length > 0
      ? realMdxFiles.map((relPath) => ({ relPath, isDefinitive: true }))
      : [
          {
            relPath: 'scripts/fixtures/sample-module.fixture.mdx',
            isDefinitive: false,
          },
        ];

  if (realMdxFiles.length === 0) {
    report.warn(
      'content/modules/ no contiene archivos .mdx definitivos aún; validando fixture scripts/fixtures/sample-module.fixture.mdx'
    );
  }

  const parsedDefinitiveMdx = [];

  for (const { relPath, isDefinitive } of mdxTargets) {
    try {
      const fullPath = resolvePath(relPath);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const frontmatter = parseMdxFrontmatter(raw);

      let expectedModuleId = null;
      const fileErrors = [];

      if (isDefinitive) {
        const baseName = path.posix.basename(relPath);
        const nameMatch = baseName.match(MODULE_FILENAME_RE);
        if (!nameMatch) {
          fileErrors.push(
            `${relPath}: nombre de archivo inválido; los módulos definitivos deben llamarse M01.mdx–M06.mdx`
          );
        } else {
          expectedModuleId = nameMatch[1];
        }
      }

      fileErrors.push(
        ...validateModuleDocument(frontmatter, relPath, validators, {
          isDefinitive,
          expectedModuleId,
        })
      );

      if (isDefinitive) {
        parsedDefinitiveMdx.push({ mod: frontmatter, sourceLabel: relPath });
      }

      if (fileErrors.length === 0) {
        report.pass(`Frontmatter MDX válido: ${relPath}`);
      } else {
        for (const msg of fileErrors) {
          report.error(msg);
        }
      }
    } catch (err) {
      report.error(`Error procesando MDX ${relPath}: ${err.message}`);
    }
  }

  if (parsedDefinitiveMdx.length > 0) {
    const crossMdxErrors = validateCrossModuleInvariants(parsedDefinitiveMdx);
    if (crossMdxErrors.length === 0) {
      report.pass(
        `Invariantes cross-módulo MDX OK (${parsedDefinitiveMdx.length} módulo(s))`
      );
    } else {
      for (const msg of crossMdxErrors) {
        report.error(msg);
      }
    }
  }

  // 2. Validar catálogos JSON y paridad MDX <-> JSON
  if (!mdxOnly) {
    const dataDir = resolvePath('data');
    const realDataFiles = fs.existsSync(dataDir)
      ? fs
          .readdirSync(dataDir)
          .filter((f) => f.endsWith('.json'))
          .sort()
          .map((f) => path.posix.join('data', f))
      : [];

    const dataTargets = [
      {
        relPath: 'scripts/fixtures/sample-syllabus.fixture.json',
        isDefinitive: false,
      },
      ...realDataFiles.map((relPath) => ({ relPath, isDefinitive: true })),
    ];

    if (realDataFiles.length === 0) {
      report.warn(
        'data/ no contiene catálogos JSON definitivos aún; validando fixture scripts/fixtures/sample-syllabus.fixture.json'
      );
    }

    let canonicalCatalog = null;

    for (const { relPath, isDefinitive } of dataTargets) {
      let parsed;
      try {
        parsed = JSON.parse(fs.readFileSync(resolvePath(relPath), 'utf8'));
        report.pass(`JSON válido: ${relPath}`);
      } catch (err) {
        report.error(`Error al parsear JSON en ${relPath}: ${err.message}`);
        continue;
      }

      const catalogErrors = validateCatalogDocument(parsed, relPath, validators, {
        isDefinitive,
      });

      if (catalogErrors.length === 0) {
        report.pass(`Catálogo JSON válido y consistente: ${relPath}`);
      } else {
        for (const msg of catalogErrors) {
          report.error(msg);
        }
      }

      if (relPath === 'data/syllabus-booster.json') {
        canonicalCatalog = parsed;
      }
    }

    if (parsedDefinitiveMdx.length > 0 && canonicalCatalog) {
      const parityErrors = validateMdxCatalogParity(
        parsedDefinitiveMdx,
        canonicalCatalog,
        'data/syllabus-booster.json'
      );
      if (parityErrors.length === 0) {
        report.pass(
          'Paridad estricta MDX ↔ data/syllabus-booster.json verificada'
        );
      } else {
        for (const msg of parityErrors) {
          report.error(msg);
        }
      }
    }
  }

  return report;
}

function main() {
  const mdxOnly = process.argv.includes('--mdx-only');
  const report = validateProject({ rootDir: ROOT_DIR, mdxOnly });

  console.log('\n=== Syllabus Booster — Reporte de Validación ===');
  console.log(`Modo: ${mdxOnly ? 'MDX únicamente (--mdx-only)' : 'Completo'}`);
  console.log(`Comprobaciones exitosas: ${report.passed.length}`);
  console.log(`Advertencias: ${report.warnings.length}`);
  console.log(`Errores: ${report.errors.length}`);

  for (const msg of report.passed) {
    console.log(`  [PASS] ${msg}`);
  }
  for (const msg of report.warnings) {
    console.log(`  [WARN] ${msg}`);
  }
  for (const msg of report.errors) {
    console.error(`  [FAIL] ${msg}`);
  }

  if (report.errors.length > 0) {
    process.exitCode = 1;
    return;
  }

  console.log('\nEstado general: OK');
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isMain) {
  main();
}
