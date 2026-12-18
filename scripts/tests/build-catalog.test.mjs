import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  EXPECTED_MODULE_IDS,
  buildCatalogObject,
  serializeCatalog,
  writeCatalog,
} from '../build-catalog.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

function cloneWorkspaceToTemp() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-catalog-'));
  const relPaths = [
    'schemas/module-frontmatter.schema.json',
    'schemas/syllabus-booster.schema.json',
    ...EXPECTED_MODULE_IDS.map((id) => `content/modules/${id}.mdx`),
  ];

  for (const rel of relPaths) {
    const src = path.join(ROOT_DIR, rel);
    const dest = path.join(tmpDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
  fs.mkdirSync(path.join(tmpDir, 'data'), { recursive: true });
  return tmpDir;
}

describe('build-catalog.mjs (consolidación determinista M01–M06)', () => {
  it('genera el catálogo con los 6 módulos M01–M06 ordenados y flags de gobernanza en true', () => {
    const catalog = buildCatalogObject({ rootDir: ROOT_DIR });
    assert.deepEqual(
      catalog.modules.map((m) => m.module_id),
      EXPECTED_MODULE_IDS
    );
    assert.equal(catalog.governance.primary_sources_only, true);
    assert.equal(catalog.governance.distinguish_standards_vs_drafts, true);
    assert.equal(catalog.governance.unique_incident_per_module, true);
    assert.equal(catalog.governance.non_overlapping_module_boundaries, true);
    assert.ok(catalog.modules.every((m) => m.status !== 'fixture'));
  });

  it('es idempotente byte a byte y coincide exactamente con data/syllabus-booster.json', () => {
    const run1 = serializeCatalog(buildCatalogObject({ rootDir: ROOT_DIR }));
    const run2 = serializeCatalog(buildCatalogObject({ rootDir: ROOT_DIR }));
    assert.equal(run1, run2);

    const checkResult = writeCatalog({ rootDir: ROOT_DIR, checkOnly: true });
    assert.equal(checkResult.status, 'in-sync');
    assert.equal(checkResult.moduleCount, 6);
  });

  it('falla en --check si data/syllabus-booster.json diverge de los MDX', () => {
    const tmpDir = cloneWorkspaceToTemp();
    try {
      writeCatalog({ rootDir: tmpDir, checkOnly: false });
      assert.equal(
        writeCatalog({ rootDir: tmpDir, checkOnly: true }).status,
        'in-sync'
      );

      const outPath = path.join(tmpDir, 'data/syllabus-booster.json');
      const mutated = JSON.parse(fs.readFileSync(outPath, 'utf8'));
      mutated.modules[0].title = 'Título editado manualmente fuera de MDX';
      fs.writeFileSync(outPath, `${JSON.stringify(mutated, null, 2)}\n`, 'utf8');

      assert.throws(
        () => writeCatalog({ rootDir: tmpDir, checkOnly: true }),
        /desactualizado/
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('falla si falta alguno de los 6 módulos M01–M06 en content/modules/', () => {
    const tmpDir = cloneWorkspaceToTemp();
    try {
      fs.unlinkSync(path.join(tmpDir, 'content/modules/M06.mdx'));
      assert.throws(
        () => buildCatalogObject({ rootDir: tmpDir }),
        /faltan: M06\.mdx/
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
