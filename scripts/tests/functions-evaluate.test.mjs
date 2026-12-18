import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  computeResponseHash,
  createEvaluateChallengeHandler,
  evaluateRateLimitState,
} from '../../functions/lib/evaluate-challenge.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

const catalog = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'data/syllabus-booster.json'), 'utf8')
);

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    set(key, val) {
      this.headers[key] = val;
      return this;
    },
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

  it('devuelve evaluación cacheada sin llamar a Gemini ni consumir cuota si el texto no cambió (idempotencia por SHA-256)', async () => {
    const responseText =
      'Análisis post-mortem idéntico con staggered rollout, fail-open selectivo y backoff con jitter.';
    const cachedEval = {
      score_0_100: 94,
      summary: 'Evaluación previa persistida.',
      strengths: ['Causa raíz precisa.'],
      gaps: [],
      governance_checks: ['Fuentes primarias correctas.'],
      next_steps: ['Ninguno pendiente.'],
      model: 'gemini-3.5-flash-lite',
      evaluated_at: '2026-12-18T18:00:00.000Z',
    };

    let geminiCalls = 0;
    let rateLimitCalls = 0;

    const handler = createEvaluateChallengeHandler({
      verifyIdToken: async () => ({ uid: 'user-cache' }),
      catalog,
      getApiKey: () => 'fake-key',
      getExistingSubmission: async () => ({
        response_text: responseText,
        response_sha256: computeResponseHash(responseText),
        evaluation: cachedEval,
      }),
      consumeRateLimit: async () => {
        rateLimitCalls += 1;
        return { allowed: true };
      },
      fetchImpl: async () => {
        geminiCalls += 1;
        throw new Error('No debería llamar a Gemini');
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
          response_text: `  ${responseText}  `,
        },
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.cached, true);
    assert.equal(res.body.evaluation.score_0_100, 94);
    assert.equal(geminiCalls, 0);
    assert.equal(rateLimitCalls, 0);
  });

  it('bloquea con HTTP 429 y Retry-After cuando se excede el cooldown o el tope diario por uid', async () => {
    const t0 = Date.UTC(2026, 11, 18, 18, 0, 0);
    const first = evaluateRateLimitState(null, t0);
    assert.equal(first.allowed, true);
    assert.equal(first.nextState.daily_count, 1);

    // 10 segundos después -> bloqueado por cooldown de 30s
    const tooSoon = evaluateRateLimitState(first.nextState, t0 + 10_000);
    assert.equal(tooSoon.allowed, false);
    assert.equal(tooSoon.reason, 'cooldown');
    assert.equal(tooSoon.retryAfterSeconds, 20);

    // Tope diario de 20 evaluaciones alcanzado
    const dailyMax = evaluateRateLimitState(
      {
        day_key: '2026-12-18',
        daily_count: 20,
        last_evaluated_ms: t0 - 60_000,
      },
      t0
    );
    assert.equal(dailyMax.allowed, false);
    assert.equal(dailyMax.reason, 'daily_limit');
    assert.ok(dailyMax.retryAfterSeconds > 0);

    // Día siguiente UTC -> se reinicia el contador diario
    const nextDay = evaluateRateLimitState(
      {
        day_key: '2026-12-18',
        daily_count: 20,
        last_evaluated_ms: t0,
      },
      Date.UTC(2026, 11, 19, 0, 5, 0)
    );
    assert.equal(nextDay.allowed, true);
    assert.equal(nextDay.nextState.daily_count, 1);

    // Integración en el handler HTTP -> 429 + cabecera Retry-After
    let geminiCalls = 0;
    const handler = createEvaluateChallengeHandler({
      verifyIdToken: async () => ({ uid: 'user-spam' }),
      catalog,
      getApiKey: () => 'fake-key',
      consumeRateLimit: async () => tooSoon,
      fetchImpl: async () => {
        geminiCalls += 1;
        throw new Error('No debería llamar a Gemini');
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
            'Nuevo análisis distinto que debería detenerse por cooldown de 30 segundos en el servidor.',
        },
      },
      res
    );

    assert.equal(res.statusCode, 429);
    assert.equal(res.headers['Retry-After'], '20');
    assert.equal(res.body.retry_after_seconds, 20);
    assert.equal(geminiCalls, 0);
  });
});
