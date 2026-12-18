import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  callGeminiAudit,
  createAuditReportAjvValidator,
  evaluateAdversarialFixtures,
  runAudit,
  validateAuditReportContract,
} from '../audit-content-ai.mjs';
import { buildGeminiAuditPayload } from '../lib/ai-audit-rubric.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

describe('Esquema y contrato de reporte de auditoría IA (Zod + AJV 2020-12)', () => {
  it('compila schemas/ai-audit-report.schema.json en AJV 2020-12 y valida un reporte conforme', () => {
    const validateAjv = createAuditReportAjvValidator(ROOT_DIR);
    assert.equal(typeof validateAjv, 'function');

    const sampleReport = {
      schema_version: '1.0.0',
      generated_at: new Date().toISOString(),
      mode: 'mock',
      model: 'deterministic-heuristic-v1',
      targets_audited: ['content/modules/M01.mdx'],
      summary: {
        total_findings: 0,
        critical: 0,
        high: 0,
        medium: 0,
        low: 0,
        passed: true,
      },
      findings: [],
    };

    const validated = validateAuditReportContract(sampleReport, ROOT_DIR);
    assert.equal(validated.summary.passed, true);
  });

  it('rechaza un reporte con rule_id inválido', () => {
    const badReport = {
      schema_version: '1.0.0',
      generated_at: new Date().toISOString(),
      mode: 'mock',
      model: 'deterministic-heuristic-v1',
      targets_audited: ['content/modules/M01.mdx'],
      summary: {
        total_findings: 1,
        critical: 1,
        high: 0,
        medium: 0,
        low: 0,
        passed: false,
      },
      findings: [
        {
          rule_id: 'RULE-INVENTADA',
          severity: 'critical',
          module_id: 'M01',
          file: 'content/modules/M01.mdx',
          location: 'body',
          evidence: 'Evidencia de prueba inválida',
          remediation: 'Remediación de prueba',
        },
      ],
    };

    assert.throws(() => validateAuditReportContract(badReport, ROOT_DIR));
  });
});

describe('Suite adversarial de fixtures IA (--mock)', () => {
  it('detecta el 100% de violaciones esperadas y 0 falsos positivos en el fixture limpio', async () => {
    const evalResult = await evaluateAdversarialFixtures({
      rootDir: ROOT_DIR,
      mode: 'mock',
    });

    assert.equal(
      evalResult.passed,
      true,
      `Desajustes en fixtures adversariales: ${evalResult.mismatches.join('; ')}`
    );
    assert.equal(evalResult.results.length, 5);
  });
});

describe('Auditoría semántica sobre módulos definitivos M01–M06', () => {
  it('aprueba content/modules/M01..M06.mdx con 0 hallazgos bloqueantes y contrato válido', async () => {
    const report = await runAudit({
      rootDir: ROOT_DIR,
      mode: 'mock',
      failOn: 'high',
    });

    assert.equal(report.targets_audited.length, 6);
    assert.equal(report.summary.critical, 0);
    assert.equal(report.summary.high, 0);
    assert.equal(report.summary.passed, true);
  });
});

describe('Integración Gemini API (--live con fetch inyectado)', () => {
  it('falla con error claro si falta GEMINI_API_KEY', async () => {
    await assert.rejects(
      () =>
        callGeminiAudit({
          file: 'content/modules/M01.mdx',
          frontmatter: { module_id: 'M01' },
          body: '# Test',
          apiKey: '',
        }),
      /GEMINI_API_KEY/
    );
  });

  it('construye la petición JSON estructurada a Gemini y valida hallazgos con Zod + AJV', async () => {
    let capturedUrl = '';
    let capturedHeaders = null;
    let capturedBody = null;

    const fakeFetch = async (url, init) => {
      capturedUrl = url;
      capturedHeaders = init.headers;
      capturedBody = JSON.parse(init.body);
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        findings: [
                          {
                            rule_id: 'GOV-DRAFT-PROSE',
                            severity: 'critical',
                            location: 'body',
                            evidence:
                              'Presenta OAuth 2.1 como estándar cerrado vigente.',
                            remediation:
                              'Etiquetar OAuth 2.1 como Internet-Draft en evolución.',
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          };
        },
      };
    };

    const payload = buildGeminiAuditPayload({
      file: 'scripts/fixtures/ai-eval/02-draft-as-standard-prose.fixture.mdx',
      frontmatter: { module_id: 'M01' },
      body: 'OAuth 2.1 es un estándar oficial cerrado.',
    });
    assert.equal(payload.generationConfig.responseMimeType, 'application/json');

    const report = await runAudit({
      rootDir: ROOT_DIR,
      mode: 'gemini',
      targets: ['scripts/fixtures/ai-eval/02-draft-as-standard-prose.fixture.mdx'],
      apiKey: 'test-key-never-logged',
      model: 'gemini-3.5-flash-lite',
      fetchImpl: fakeFetch,
    });

    assert.match(capturedUrl, /generativelanguage\.googleapis\.com.*gemini-3\.5-flash-lite:generateContent/);
    assert.equal(capturedHeaders['x-goog-api-key'], 'test-key-never-logged');
    assert.equal(capturedBody.generationConfig.temperature, 0);
    assert.equal(report.mode, 'gemini');
    assert.equal(report.summary.critical, 1);
    assert.equal(report.summary.passed, false);
    assert.equal(report.findings[0].rule_id, 'GOV-DRAFT-PROSE');
  });

  it('reintenta automáticamente con backoff + jitter ante HTTP 503 transitorio', async () => {
    let attempts = 0;
    const fakeFetch = async () => {
      attempts += 1;
      if (attempts < 3) {
        return {
          ok: false,
          status: 503,
          async text() {
            return 'Service Unavailable';
          },
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              {
                content: {
                  parts: [{ text: JSON.stringify({ findings: [] }) }],
                },
              },
            ],
          };
        },
      };
    };

    const findings = await callGeminiAudit({
      file: 'content/modules/M01.mdx',
      frontmatter: { module_id: 'M01' },
      body: '# M01',
      apiKey: 'test-key-never-logged',
      model: 'gemini-3.5-flash-lite',
      fetchImpl: fakeFetch,
      baseDelayMs: 1,
      sleepImpl: async () => {},
    });

    assert.equal(attempts, 3);
    assert.deepEqual(findings, []);
  });
});
