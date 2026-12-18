import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { stringify as stringifyYaml } from 'yaml';
import { validateDevContainer } from '../validate-devcontainer.mjs';
import {
  createAjvValidators,
  parseMdxFrontmatter,
  validateCatalogDocument,
  validateCrossModuleInvariants,
  validateMdxCatalogParity,
  validateModuleDocument,
  validateProject,
} from '../validate-project.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

const validators = createAjvValidators(ROOT_DIR);

function loadBaseCatalogFixture() {
  return JSON.parse(
    fs.readFileSync(
      path.join(ROOT_DIR, 'scripts/fixtures/sample-syllabus.fixture.json'),
      'utf8'
    )
  );
}

function loadBaseModuleFixture() {
  return structuredClone(loadBaseCatalogFixture().modules[0]);
}

function makeDefinitiveModule(moduleId, incidentId) {
  const mod = loadBaseModuleFixture();
  mod.module_id = moduleId;
  mod.status = 'draft';
  mod.axes[0].axis_id = `${moduleId}-A1`;
  mod.tradeoff_cards[0].card_id = `TO-${moduleId}-01`;
  mod.challenges[0].challenge_id = `CH-${moduleId}-PM1`;
  mod.challenges[0].incident_id = incidentId;
  mod.challenges[1].challenge_id = `CH-${moduleId}-ADR1`;
  mod.incidents = [incidentId];
  return mod;
}

function createTempWorkspace() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-validate-'));
  const filesToCopy = [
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
    'scripts/validate-project.mjs',
    'scripts/validate-devcontainer.mjs',
    'scripts/fixtures/sample-module.fixture.mdx',
    'scripts/fixtures/sample-syllabus.fixture.json',
  ];

  for (const rel of filesToCopy) {
    const src = path.join(ROOT_DIR, rel);
    const dest = path.join(tmpDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }

  fs.mkdirSync(path.join(tmpDir, 'content/modules'), { recursive: true });
  fs.mkdirSync(path.join(tmpDir, 'data'), { recursive: true });

  return tmpDir;
}

describe('parseMdxFrontmatter (parser YAML estándar)', () => {
  it('parsea el fixture MDX oficial sin errores', () => {
    const raw = fs.readFileSync(
      path.join(ROOT_DIR, 'scripts/fixtures/sample-module.fixture.mdx'),
      'utf8'
    );
    const fm = parseMdxFrontmatter(raw);
    assert.equal(fm.module_id, 'M01');
    assert.equal(fm.status, 'fixture');
    assert.equal(fm.references.length, 2);
  });

  it('soporta escalares multilínea YAML (| y >) y comas dentro de strings en arrays inline', () => {
    const mdx = `---
module_id: "M01"
title: "Módulo con YAML completo"
goal: |
  Línea uno del objetivo del módulo.
  Línea dos con detalle técnico y: dos puntos.
options_inline: ["Consistencia fuerte, linealizable", "Disponibilidad eventual"]
---

# Cuerpo MDX
`;
    const fm = parseMdxFrontmatter(mdx);
    assert.equal(fm.module_id, 'M01');
    assert.match(fm.goal, /Línea uno[\s\S]*Línea dos/);
    assert.deepEqual(fm.options_inline, [
      'Consistencia fuerte, linealizable',
      'Disponibilidad eventual',
    ]);
  });

  it('falla cuando no existe bloque de frontmatter delimitado por ---', () => {
    assert.throws(
      () => parseMdxFrontmatter('# Sin frontmatter'),
      /frontmatter delimitado/
    );
  });
});

describe('Validación de módulo (AJV 2020-12 + semántica)', () => {
  it('acepta el módulo fixture cuando isDefinitive=false', () => {
    const mod = loadBaseModuleFixture();
    const errors = validateModuleDocument(mod, 'fixture', validators, {
      isDefinitive: false,
    });
    assert.deepEqual(errors, []);
  });

  it('rechaza status="fixture" en archivos definitivos', () => {
    const mod = loadBaseModuleFixture();
    const errors = validateModuleDocument(mod, 'content/modules/M01.mdx', validators, {
      isDefinitive: true,
      expectedModuleId: 'M01',
    });
    assert.ok(errors.some((e) => e.includes('"fixture" no está permitido')));
  });

  it('rechaza module_id que no coincide con el nombre de archivo esperado', () => {
    const mod = makeDefinitiveModule('M02', 'INC-TEST-02');
    const errors = validateModuleDocument(mod, 'content/modules/M01.mdx', validators, {
      isDefinitive: true,
      expectedModuleId: 'M01',
    });
    assert.ok(errors.some((e) => e.includes('no coincide con el archivo esperado')));
  });

  it('exige scope_boundaries y references como campos obligatorios', () => {
    const mod = makeDefinitiveModule('M01', 'INC-TEST-01');
    delete mod.scope_boundaries;
    delete mod.references;
    const errors = validateModuleDocument(mod, 'M01', validators, {
      isDefinitive: true,
    });
    assert.ok(errors.some((e) => e.includes('scope_boundaries')));
    assert.ok(errors.some((e) => e.includes('references')));
  });

  it('detecta axis_id de otro módulo', () => {
    const mod = makeDefinitiveModule('M01', 'INC-TEST-01');
    mod.axes[0].axis_id = 'M02-A1';
    const errors = validateModuleDocument(mod, 'M01', validators, {
      isDefinitive: true,
    });
    assert.ok(errors.some((e) => e.includes('no pertenece al módulo "M01"')));
  });

  it('detecta reto post-mortem con ID ADR', () => {
    const mod = makeDefinitiveModule('M01', 'INC-TEST-01');
    mod.challenges[0].challenge_id = 'CH-M01-ADR9';
    const errors = validateModuleDocument(mod, 'M01', validators, {
      isDefinitive: true,
    });
    assert.ok(errors.length > 0);
  });

  it('exige incident_id en retos post-mortem y que exista en incidents del módulo', () => {
    const modMissing = makeDefinitiveModule('M01', 'INC-TEST-01');
    delete modMissing.challenges[0].incident_id;
    const errorsMissing = validateModuleDocument(modMissing, 'M01', validators, {
      isDefinitive: true,
    });
    assert.ok(errorsMissing.some((e) => e.includes('incident_id')));

    const modUndeclared = makeDefinitiveModule('M01', 'INC-TEST-01');
    modUndeclared.incidents = [];
    const errorsUndeclared = validateModuleDocument(
      modUndeclared,
      'M01',
      validators,
      { isDefinitive: true }
    );
    assert.ok(
      errorsUndeclared.some((e) =>
        e.includes('debe estar declarado en "M01.incidents"')
      )
    );
  });

  it('detecta ietf-draft marcado como standard y rfc marcado como draft', () => {
    const modBadDraft = makeDefinitiveModule('M01', 'INC-TEST-01');
    modBadDraft.references[1].normative_status = 'standard';
    const errDraft = validateModuleDocument(modBadDraft, 'M01', validators, {
      isDefinitive: true,
    });
    assert.ok(errDraft.length > 0);

    const modBadRfc = makeDefinitiveModule('M01', 'INC-TEST-01');
    modBadRfc.references[0].normative_status = 'draft';
    const errRfc = validateModuleDocument(modBadRfc, 'M01', validators, {
      isDefinitive: true,
    });
    assert.ok(errRfc.length > 0);
  });
});

describe('Invariantes cross-módulo, catálogo JSON y paridad MDX↔JSON', () => {
  it('detecta incidente repetido entre dos módulos en catálogo JSON', () => {
    const catalog = loadBaseCatalogFixture();
    const m1 = makeDefinitiveModule('M01', 'INC-SHARED-01');
    const m2 = makeDefinitiveModule('M02', 'INC-SHARED-01');
    catalog.modules = [m1, m2];

    const errors = validateCatalogDocument(catalog, 'data/syllabus-booster.json', validators, {
      isDefinitive: true,
    });
    assert.ok(errors.some((e) => e.includes('ya asignado al módulo "M01"')));
  });

  it('detecta colisión de module_id e INC-* entre múltiples MDX', () => {
    const m1 = makeDefinitiveModule('M01', 'INC-DUP-99');
    const m2 = makeDefinitiveModule('M02', 'INC-DUP-99');
    const errors = validateCrossModuleInvariants([
      { mod: m1, sourceLabel: 'content/modules/M01.mdx' },
      { mod: m2, sourceLabel: 'content/modules/M02.mdx' },
    ]);
    assert.ok(errors.some((e) => e.includes('INC-DUP-99')));
  });

  it('verifica paridad MDX ↔ data/syllabus-booster.json independientemente del orden de claves y detecta desfases', () => {
    const m1 = makeDefinitiveModule('M01', 'INC-PARITY-01');
    const catalog = loadBaseCatalogFixture();
    // Reordena claves intencionalmente en el catálogo
    catalog.modules = [{ title: m1.title, ...m1 }];

    assert.deepEqual(
      validateMdxCatalogParity(
        [{ mod: m1, sourceLabel: 'content/modules/M01.mdx' }],
        catalog,
        'data/syllabus-booster.json'
      ),
      []
    );

    const driftedCatalog = structuredClone(catalog);
    driftedCatalog.modules[0].title = 'Título divergente en catálogo JSON';
    const driftErrors = validateMdxCatalogParity(
      [{ mod: m1, sourceLabel: 'content/modules/M01.mdx' }],
      driftedCatalog,
      'data/syllabus-booster.json'
    );
    assert.ok(driftErrors.some((e) => e.includes('desfase en módulo "M01"') && e.includes('title')));
  });

  it('valida end-to-end un workspace temporal con MDX definitivos y catálogo sincronizado', () => {
    const tmpDir = createTempWorkspace();
    try {
      const m1 = makeDefinitiveModule('M01', 'INC-E2E-01');
      const m2 = makeDefinitiveModule('M02', 'INC-E2E-02');

      fs.writeFileSync(
        path.join(tmpDir, 'content/modules/M01.mdx'),
        `---\n${stringifyYaml(m1)}---\n\n# Módulo M01\n`
      );
      fs.writeFileSync(
        path.join(tmpDir, 'content/modules/M02.mdx'),
        `---\n${stringifyYaml(m2)}---\n\n# Módulo M02\n`
      );

      const catalog = loadBaseCatalogFixture();
      catalog.modules = [m1, m2];
      fs.writeFileSync(
        path.join(tmpDir, 'data/syllabus-booster.json'),
        JSON.stringify(catalog, null, 2)
      );

      const report = validateProject({ rootDir: tmpDir });
      assert.deepEqual(report.errors, []);
      assert.deepEqual(report.warnings, []);
      assert.ok(
        report.passed.some((p) =>
          p.includes('Paridad estricta MDX ↔ data/syllabus-booster.json')
        )
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('falla end-to-end si un MDX definitivo tiene nombre inválido o status="fixture"', () => {
    const tmpDir = createTempWorkspace();
    try {
      const m1 = loadBaseModuleFixture(); // status: "fixture"
      fs.writeFileSync(
        path.join(tmpDir, 'content/modules/modulo-uno.mdx'),
        `---\n${stringifyYaml(m1)}---\n\n# Módulo inválido\n`
      );

      const report = validateProject({ rootDir: tmpDir, mdxOnly: true });
      assert.ok(
        report.errors.some((e) => e.includes('nombre de archivo inválido'))
      );
      assert.ok(
        report.errors.some((e) => e.includes('"fixture" no está permitido'))
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('Validación estática de Dev Container', () => {
  it('aprueba la configuración actual del Dev Container sin errores', () => {
    const report = validateDevContainer(ROOT_DIR);
    assert.deepEqual(report.errors, []);
  });
});
