import { z } from 'zod';

export const DEFAULT_EVAL_MODEL = 'gemini-3.5-flash-lite';
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

export const EvaluateRequestSchema = z
  .object({
    module_id: z.string().regex(/^M0[1-6]$/),
    challenge_id: z.string().regex(/^CH-M0[1-6]-(PM|ADR)[1-9]\d*$/),
    response_text: z.string().trim().min(30).max(15000),
    catalog_version: z.string().regex(/^\d+\.\d+\.\d+$/).default('1.0.0'),
  })
  .strict();

export const ChallengeEvaluationSchema = z
  .object({
    score_0_100: z.number().int().min(0).max(100),
    summary: z.string().min(10),
    strengths: z.array(z.string().min(3)).min(1),
    gaps: z.array(z.string().min(3)),
    governance_checks: z.array(z.string().min(3)).min(1),
    next_steps: z.array(z.string().min(3)).min(1),
  })
  .strict();

function findChallengeContext(catalog, moduleId, challengeId) {
  const mod = (catalog?.modules ?? []).find((m) => m.module_id === moduleId);
  if (!mod) return null;
  const challenge = (mod.challenges ?? []).find(
    (c) => c.challenge_id === challengeId
  );
  if (!challenge) return null;
  return { mod, challenge };
}

function runOfflineRubricEvaluation({ mod, challenge, responseText }) {
  const lower = responseText.toLowerCase();
  const covered = [];
  const missing = [];

  for (const deliverable of challenge.deliverables) {
    const keywords = deliverable
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 5);
    const hits = keywords.filter((kw) => lower.includes(kw));
    if (hits.length >= Math.min(2, keywords.length)) {
      covered.push(deliverable);
    } else {
      missing.push(deliverable);
    }
  }

  const ratio =
    challenge.deliverables.length > 0
      ? covered.length / challenge.deliverables.length
      : 0;
  const lengthBonus = responseText.length >= 250 ? 15 : 5;
  const score = Math.min(95, Math.max(25, Math.round(ratio * 80 + lengthBonus)));

  return {
    score_0_100: score,
    summary: `Evaluación determinista local (emulador sin GEMINI_API_KEY) para ${challenge.challenge_id} (${mod.module_id}): ${covered.length}/${challenge.deliverables.length} entregables detectados.`,
    strengths:
      covered.length > 0
        ? covered.map((d) => `Aborda el entregable: ${d}`)
        : ['Respuesta estructurada recibida para revisión inicial.'],
    gaps:
      missing.length > 0
        ? missing.map((d) => `Profundizar en el entregable: ${d}`)
        : [],
    governance_checks: [
      'Verificar citas exclusivamente con fuentes primarias (RFCs vigentes vs. IETF Drafts en evolución).',
      'Contextualizar toda métrica citada con arquitectura y perfil de carga.',
    ],
    next_steps:
      missing.length > 0
        ? [
            'Completar los entregables faltantes citando trade-offs explícitos y fuentes primarias del módulo.',
          ]
        : [
            'Validar la solución contra el modo live con GEMINI_API_KEY para retroalimentación arquitectónica profunda.',
          ],
    model: 'emulator-rubric-v1',
    evaluated_at: new Date().toISOString(),
  };
}

async function callGeminiEvaluation({
  mod,
  challenge,
  responseText,
  apiKey,
  model = DEFAULT_EVAL_MODEL,
  fetchImpl = globalThis.fetch,
}) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const systemText = `Eres un Staff Architect evaluando la respuesta de un ingeniero Senior a un reto del currículo "Syllabus Booster: Arquitectura de Sistemas Distribuidos".
Evalúa estrictamente contra los entregables del reto y las reglas del Hito 1 (fuentes primarias únicamente, distinción estricta entre RFC vigente e Internet-Draft en evolución, trade-offs explícitos, sin métricas absolutas sin contexto).
Devuelve EXCLUSIVAMENTE JSON conforme al esquema.`;

  const userText = `Módulo: ${mod.module_id} — ${mod.title}
Reto: ${challenge.challenge_id} (${challenge.type}) — ${challenge.title}
Escenario: ${challenge.scenario}
Entregables obligatorios:
${challenge.deliverables.map((d, i) => `${i + 1}. ${d}`).join('\n')}

=== RESPUESTA DEL ESTUDIANTE ===
${responseText}`;

  const payload = {
    systemInstruction: { parts: [{ text: systemText }] },
    contents: [{ role: 'user', parts: [{ text: userText }] }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        required: [
          'score_0_100',
          'summary',
          'strengths',
          'gaps',
          'governance_checks',
          'next_steps',
        ],
        properties: {
          score_0_100: { type: 'INTEGER' },
          summary: { type: 'STRING' },
          strengths: { type: 'ARRAY', items: { type: 'STRING' } },
          gaps: { type: 'ARRAY', items: { type: 'STRING' } },
          governance_checks: { type: 'ARRAY', items: { type: 'STRING' } },
          next_steps: { type: 'ARRAY', items: { type: 'STRING' } },
        },
      },
    },
  };

  let res;
  for (let attempt = 0; attempt <= 3; attempt += 1) {
    res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) break;
    if (RETRYABLE_STATUSES.has(res.status) && attempt < 3) {
      const delay = Math.floor(Math.random() * Math.min(8000, 1000 * 2 ** attempt)) + 200;
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }
    throw new Error(`Gemini API respondió HTTP ${res.status}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Respuesta vacía de Gemini API');
  }
  const parsed = ChallengeEvaluationSchema.parse(JSON.parse(rawText));
  return {
    ...parsed,
    model,
    evaluated_at: new Date().toISOString(),
  };
}

export function createEvaluateChallengeHandler({
  verifyIdToken,
  catalog,
  saveSubmission = null,
  getApiKey = () => process.env.GEMINI_API_KEY || '',
  getModel = () => process.env.GEMINI_MODEL || DEFAULT_EVAL_MODEL,
  allowOfflineFallback = process.env.FUNCTIONS_EMULATOR === 'true' ||
    !process.env.K_SERVICE,
  fetchImpl = globalThis.fetch,
}) {
  return async function handleEvaluateChallenge(req, res) {
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Método no permitido. Usa POST.' });
      return;
    }

    const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
    const tokenMatch =
      typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+(.+)$/i) : null;
    if (!tokenMatch) {
      res.status(401).json({
        error: 'No autenticado: se requiere cabecera Authorization: Bearer <token>.',
      });
      return;
    }

    let decodedToken;
    try {
      decodedToken = await verifyIdToken(tokenMatch[1].trim());
    } catch {
      res.status(401).json({
        error: 'Token de Firebase Auth inválido o expirado.',
      });
      return;
    }

    const parsed = EvaluateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Payload inválido.',
        details: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }

    const { module_id, challenge_id, response_text, catalog_version } = parsed.data;
    const context = findChallengeContext(catalog, module_id, challenge_id);
    if (!context) {
      res.status(400).json({
        error: `No se encontró el reto ${challenge_id} dentro del módulo ${module_id}.`,
      });
      return;
    }

    try {
      const apiKey = getApiKey();
      const hasApiKey = Boolean(apiKey && apiKey.trim().length > 0);
      if (!hasApiKey && !allowOfflineFallback) {
        res.status(503).json({
          error:
            'El evaluador IA no está configurado en el servidor (falta el secreto GEMINI_API_KEY).',
        });
        return;
      }

      const evaluation = hasApiKey
        ? await callGeminiEvaluation({
            mod: context.mod,
            challenge: context.challenge,
            responseText: response_text,
            apiKey,
            model: getModel(),
            fetchImpl,
          })
        : runOfflineRubricEvaluation({
            mod: context.mod,
            challenge: context.challenge,
            responseText: response_text,
          });

      if (saveSubmission) {
        await saveSubmission(decodedToken.uid, {
          module_id,
          challenge_id,
          catalog_version,
          response_text,
          evaluation,
          updated_at: evaluation.evaluated_at,
        });
      }

      res.status(200).json({ evaluation });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `Error al evaluar reto: ${err.message}`
            : 'Error interno al evaluar reto.',
      });
    }
  };
}
