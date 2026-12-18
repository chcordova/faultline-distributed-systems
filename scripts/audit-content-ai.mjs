#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import {
  AuditReportSchema,
  GeminiFindingsResponseSchema,
  buildGeminiAuditPayload,
  runHeuristicAudit,
  splitMdxDocument,
} from './lib/ai-audit-rubric.mjs';
import { parseMdxFrontmatter } from './validate-project.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const SEVERITY_RANK = { critical: 4, high: 3, medium: 2, low: 1 };
const RETRYABLE_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createAuditReportAjvValidator(rootDir = ROOT_DIR) {
  const schemaPath = path.join(rootDir, 'schemas/ai-audit-report.schema.json');
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  return ajv.compile(schema);
}

export function validateAuditReportContract(report, rootDir = ROOT_DIR) {
  const zodParsed = AuditReportSchema.parse(report);
  const validateAjv = createAuditReportAjvValidator(rootDir);
  if (!validateAjv(zodParsed)) {
    const details = (validateAjv.errors ?? [])
      .map((e) => `${e.instancePath || '/'}: ${e.message}`)
      .join('; ');
    throw new Error(`Reporte de auditoría IA inválido contra JSON Schema: ${details}`);
  }
  return zodParsed;
}

export async function callGeminiAudit({
  file,
  frontmatter,
  body,
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
  fetchImpl = globalThis.fetch,
  maxRetries = 4,
  baseDelayMs = 1000,
  sleepImpl = defaultSleep,
}) {
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length === 0) {
    throw new Error(
      'Falta la variable de entorno GEMINI_API_KEY para ejecutar la auditoría en modo --live.'
    );
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('fetch no está disponible en este runtime de Node.js');
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const payload = buildGeminiAuditPayload({ file, frontmatter, body });

  let response;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify(payload),
    });

    if (response.ok) break;

    if (RETRYABLE_HTTP_STATUSES.has(response.status) && attempt < maxRetries) {
      const capMs = Math.min(16000, baseDelayMs * 2 ** attempt);
      const delayMs = Math.floor(Math.random() * capMs) + 250;
      await sleepImpl(delayMs);
      continue;
    }

    const errText = await response.text().catch(() => '');
    throw new Error(
      `Gemini API respondió HTTP ${response.status} al auditar ${file}: ${errText.slice(0, 300)}`
    );
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    throw new Error(
      `Gemini API devolvió una respuesta vacía o sin texto JSON para ${file}`
    );
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(rawText);
  } catch (err) {
    throw new Error(
      `Gemini API devolvió JSON malformado para ${file}: ${err.message}`
    );
  }

  const validated = GeminiFindingsResponseSchema.parse(parsedJson);
  return validated.findings.map((finding) => ({
    ...finding,
    module_id: frontmatter.module_id,
    file,
  }));
}

export function resolveTargets({ rootDir = ROOT_DIR, target = null } = {}) {
  if (!target) {
    const modulesDir = path.join(rootDir, 'content/modules');
    return fs
      .readdirSync(modulesDir)
      .filter((f) => f.endsWith('.mdx'))
      .sort()
      .map((f) => path.posix.join('content/modules', f));
  }

  const abs = path.isAbsolute(target) ? target : path.join(rootDir, target);
  if (!fs.existsSync(abs)) {
    throw new Error(`No existe la ruta objetivo para auditoría: ${target}`);
  }
  const stat = fs.statSync(abs);
  if (stat.isDirectory()) {
    return fs
      .readdirSync(abs)
      .filter((f) => f.endsWith('.mdx'))
      .sort()
      .map((f) =>
        path.relative(rootDir, path.join(abs, f)).split(path.sep).join('/')
      );
  }
  return [path.relative(rootDir, abs).split(path.sep).join('/')];
}

export async function runAudit({
  rootDir = ROOT_DIR,
  mode = 'mock',
  targets = null,
  failOn = 'high',
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
  fetchImpl = globalThis.fetch,
} = {}) {
  const targetFiles = Array.isArray(targets)
    ? targets
    : resolveTargets({ rootDir });

  if (targetFiles.length === 0) {
    throw new Error('No se encontraron archivos .mdx para auditar');
  }

  const allFindings = [];
  for (const relPath of targetFiles) {
    const absPath = path.join(rootDir, relPath);
    const raw = fs.readFileSync(absPath, 'utf8');
    const frontmatter = parseMdxFrontmatter(raw);
    const { body } = splitMdxDocument(raw);

    if (mode === 'gemini') {
      const geminiFindings = await callGeminiAudit({
        file: relPath,
        frontmatter,
        body,
        apiKey,
        model,
        fetchImpl,
      });
      allFindings.push(...geminiFindings);
    } else {
      const heuristicFindings = runHeuristicAudit({
        file: relPath,
        frontmatter,
        body,
      });
      allFindings.push(...heuristicFindings);
    }
  }

  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of allFindings) {
    counts[f.severity] += 1;
  }

  const threshold = SEVERITY_RANK[failOn] ?? SEVERITY_RANK.high;
  const blockingCount = allFindings.filter(
    (f) => SEVERITY_RANK[f.severity] >= threshold
  ).length;

  const report = {
    schema_version: '1.0.0',
    generated_at: new Date().toISOString(),
    mode,
    model: mode === 'gemini' ? model : 'deterministic-heuristic-v1',
    targets_audited: targetFiles,
    summary: {
      total_findings: allFindings.length,
      ...counts,
      passed: blockingCount === 0,
    },
    findings: allFindings,
  };

  return validateAuditReportContract(report, rootDir);
}

export async function evaluateAdversarialFixtures({
  rootDir = ROOT_DIR,
  mode = 'mock',
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
  fetchImpl = globalThis.fetch,
} = {}) {
  const manifestPath = path.join(
    rootDir,
    'scripts/fixtures/ai-eval/expected-findings.json'
  );
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const results = [];
  const mismatches = [];

  for (const testCase of manifest.cases) {
    const report = await runAudit({
      rootDir,
      mode,
      targets: [testCase.fixture],
      failOn: 'critical',
      apiKey,
      model,
      fetchImpl,
    });

    const detectedRules = [...new Set(report.findings.map((f) => f.rule_id))].sort();
    const expectedRules = [...testCase.expected_rules].sort();

    const missing = expectedRules.filter((r) => !detectedRules.includes(r));
    const unexpected =
      testCase.max_findings === 0 && report.findings.length > 0
        ? detectedRules
        : [];

    const ok = missing.length === 0 && unexpected.length === 0;
    results.push({
      fixture: testCase.fixture,
      ok,
      expectedRules,
      detectedRules,
      findingCount: report.findings.length,
    });

    if (!ok) {
      mismatches.push(
        `${testCase.fixture}: esperadas=[${expectedRules.join(', ')}], detectadas=[${detectedRules.join(', ')}]`
      );
    }
  }

  return { passed: mismatches.length === 0, results, mismatches };
}

function parseCliArgs(argv) {
  const args = {
    mode: argv.includes('--live') ? 'gemini' : 'mock',
    fixtures: argv.includes('--fixtures'),
    target: null,
    out: null,
    failOn: 'high',
  };

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--target' && argv[i + 1]) {
      args.target = argv[i + 1];
      i += 1;
    } else if (argv[i] === '--out' && argv[i + 1]) {
      args.out = argv[i + 1];
      i += 1;
    } else if (argv[i] === '--fail-on' && argv[i + 1]) {
      args.failOn = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

async function main() {
  const cli = parseCliArgs(process.argv.slice(2));

  if (cli.fixtures) {
    const evalResult = await evaluateAdversarialFixtures({
      rootDir: ROOT_DIR,
      mode: cli.mode,
    });

    console.log('\n=== Syllabus Booster — Evaluación de Fixtures Adversariales IA ===');
    console.log(`Modo: ${cli.mode}`);
    for (const r of evalResult.results) {
      const tag = r.ok ? 'PASS' : 'FAIL';
      console.log(
        `  [${tag}] ${r.fixture} (esperadas: [${r.expectedRules.join(', ')}] | detectadas: [${r.detectedRules.join(', ')}])`
      );
    }
    if (!evalResult.passed) {
      console.error('\nDesajustes detectados:');
      for (const m of evalResult.mismatches) {
        console.error(`  - ${m}`);
      }
      process.exitCode = 1;
      return;
    }
    console.log('\nEstado fixtures adversariales: OK');
    return;
  }

  const targets = resolveTargets({ rootDir: ROOT_DIR, target: cli.target });
  const report = await runAudit({
    rootDir: ROOT_DIR,
    mode: cli.mode,
    targets,
    failOn: cli.failOn,
  });

  if (cli.out) {
    const outAbs = path.isAbsolute(cli.out)
      ? cli.out
      : path.join(ROOT_DIR, cli.out);
    fs.mkdirSync(path.dirname(outAbs), { recursive: true });
    fs.writeFileSync(outAbs, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  }

  console.log('\n=== Syllabus Booster — Auditoría Semántica Automática ===');
  console.log(`Modo: ${report.mode} (${report.model})`);
  console.log(`Archivos auditados: ${report.targets_audited.length}`);
  console.log(
    `Hallazgos: ${report.summary.total_findings} (critical=${report.summary.critical}, high=${report.summary.high}, medium=${report.summary.medium}, low=${report.summary.low})`
  );

  for (const f of report.findings) {
    console.log(
      `  [${f.severity.toUpperCase()}] ${f.rule_id} | ${f.file} (${f.location}): ${f.evidence}`
    );
  }

  if (!report.summary.passed) {
    console.error(`\nEstado general: FAIL (umbral --fail-on=${cli.failOn})`);
    process.exitCode = 1;
    return;
  }

  console.log('\nEstado general: OK');
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isMain) {
  main().catch((err) => {
    console.error(`[FAIL] ${err.message}`);
    process.exit(1);
  });
}
