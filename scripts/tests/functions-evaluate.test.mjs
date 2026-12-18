import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createEvaluateChallengeHandler } from '../../functions/lib/evaluate-challenge.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

const catalog = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'data/syllabus-booster.json'), 'utf8')
);

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe('Firebase Function v2: evaluateChallenge', () => {
  it('rechaza con 405 métodos distintos a POST', async () => {
    const handler = createEvaluateChallengeHandler({
      verifyIdToken: async () => ({ uid: 'u1' }),
      catalog,
    });
    const res = createMockRes();
    await handler({ method: 'GET', headers: {} }, res);
    assert.equal(res.statusCode, 405);
  });

  it('rechaza con 401 si falta cabecera Authorization Bearer o el token es inválido', async () => {
    const handler = createEvaluateChallengeHandler({
      verifyIdToken: async () => {
        throw new Error('invalid token');
      },
      catalog,
    });

    const resMissing = createMockRes();
    await handler({ method: 'POST', headers: {}, body: {} }, resMissing);
    assert.equal(resMissing.statusCode, 401);

    const resBad = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer bad-token' },
        body: {},
      },
      resBad
    );
    assert.equal(resBad.statusCode, 401);
  });

  it('rechaza con 400 payload inválido o challenge_id que no pertenece al módulo', async () => {
    const handler = createEvaluateChallengeHandler({
      verifyIdToken: async () => ({ uid: 'u1' }),
      catalog,
      getApiKey: () => '',
    });

    const resShort = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid' },
        body: {
          module_id: 'M01',
          challenge_id: 'CH-M01-PM1',
          response_text: 'Muy corto',
        },
      },
      resShort
    );
    assert.equal(resShort.statusCode, 400);

    const resMismatch = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid' },
        body: {
          module_id: 'M01',
          challenge_id: 'CH-M02-PM2',
          response_text:
            'Respuesta suficientemente larga para probar validación cruzada de módulo y reto.',
        },
      },
      resMismatch
    );
    assert.equal(resMismatch.statusCode, 400);
  });

  it('evalúa con rúbrica offline en emulador sin API key y persiste submission por uid', async () => {
    let persisted = null;
    const handler = createEvaluateChallengeHandler({
      verifyIdToken: async () => ({ uid: 'user-abc' }),
      catalog,
      getApiKey: () => '',
      saveSubmission: async (uid, sub) => {
        persisted = { uid, sub };
      },
    });

    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid' },
        body: {
          module_id: 'M01',
          challenge_id: 'CH-M01-PM1',
          response_text:
            'Diagnóstico de causa raíz: replicación instantánea de políticas defectuosas, acoplamiento del tablero de estado y herd effect al reiniciar sin randomized exponential backoff ni jitter. Mitigación con staggered data rollout, fail-open selectivo, load shedding y telemetría out-of-band.',
        },
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.evaluation.model, 'emulator-rubric-v1');
    assert.ok(res.body.evaluation.score_0_100 >= 60);
    assert.equal(persisted.uid, 'user-abc');
    assert.equal(persisted.sub.challenge_id, 'CH-M01-PM1');
  });

  it('evalúa con Gemini API cuando GEMINI_API_KEY está configurada y valida esquema Zod', async () => {
    const fakeFetch = async () => ({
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
                      score_0_100: 92,
                      summary:
                        'Solución sólida que cubre diagnóstico, mitigación escalonada y desacople de telemetría.',
                      strengths: [
                        'Identifica el herd effect y exige exponential backoff con jitter.',
                      ],
                      gaps: ['Detallar umbrales específicos de load shedding por prioridad.'],
                      governance_checks: [
                        'Respeta fuentes primarias y fronteras de M01.',
                      ],
                      next_steps: ['Agregar métricas de recuperación p99.'],
                    }),
                  },
                ],
              },
            },
          ],
        };
      },
    });

    const handler = createEvaluateChallengeHandler({
      verifyIdToken: async () => ({ uid: 'user-xyz' }),
      catalog,
      getApiKey: () => 'fake-secret-key',
      fetchImpl: fakeFetch,
    });

    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid' },
        body: {
          module_id: 'M01',
          challenge_id: 'CH-M01-ADR1',
          response_text:
            'Diseñamos Idempotency-Key (Internet-Draft en evolución) con fingerprint, bloqueo 409 en vuelo, RFC 9457, balanceo L7 HTTP/2 para evitar connection pinning en gRPC y seguridad OAuth 2.0 RFC 9700 + JWT RFC 8725 + DPoP RFC 9449.',
        },
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.evaluation.score_0_100, 92);
    assert.equal(res.body.evaluation.model, 'gemini-3.5-flash-lite');
  });

  it('falla cerrado con 503 en producción cuando falta GEMINI_API_KEY', async () => {
    const handler = createEvaluateChallengeHandler({
      verifyIdToken: async () => ({ uid: 'user-prd' }),
      catalog,
      getApiKey: () => '',
      allowOfflineFallback: false,
    });

    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid' },
        body: {
          module_id: 'M01',
          challenge_id: 'CH-M01-PM1',
          response_text:
            'Diagnóstico de producción con staggered rollout, backoff con jitter y desacople de telemetría.',
        },
      },
      res
    );

    assert.equal(res.statusCode, 503);
    assert.match(res.body.error, /GEMINI_API_KEY/);
  });
});
