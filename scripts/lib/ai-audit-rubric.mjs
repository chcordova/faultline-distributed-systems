import { z } from 'zod';

export const AUDIT_RULES = {
  'GOV-PRIMARY-SOURCES': {
    id: 'GOV-PRIMARY-SOURCES',
    defaultSeverity: 'critical',
    description:
      'Solo se permiten fuentes primarias (RFCs, papers, libros canónicos con capítulo y blogs/reportes oficiales de ingeniería); se prohíben tutoriales genéricos o agregadores como cita principal.',
  },
  'GOV-DRAFT-PROSE': {
    id: 'GOV-DRAFT-PROSE',
    defaultSeverity: 'critical',
    description:
      'Los borradores IETF en evolución (p. ej. OAuth 2.1, Idempotency-Key) deben etiquetarse como Internet-Draft en evolución y nunca presentarse en la prosa como estándares cerrados o RFCs vigentes.',
  },
  'GOV-SCOPE-BOUNDARY': {
    id: 'GOV-SCOPE-BOUNDARY',
    defaultSeverity: 'high',
    description:
      'El cuerpo del módulo no debe desarrollar como tema principal conceptos declarados explícitamente en scope_boundaries.out_of_scope.',
  },
  'GOV-BODY-PARITY': {
    id: 'GOV-BODY-PARITY',
    defaultSeverity: 'high',
    description:
      'Todos los axis_id, card_id, challenge_id e incidents declarados en el frontmatter deben estar reflejados en el cuerpo MDX, y la prosa no debe citar INC-* no declarados en el módulo.',
  },
  'GOV-METRIC-CONTEXT': {
    id: 'GOV-METRIC-CONTEXT',
    defaultSeverity: 'medium',
    description:
      'Las métricas de producción deben presentarse contextualizadas en su carga y arquitectura de origen, nunca como garantías automáticas universales sin perfilado previo.',
  },
  'GOV-HISTORICAL-CONTEXT': {
    id: 'GOV-HISTORICAL-CONTEXT',
    defaultSeverity: 'high',
    description:
      'Referencias históricas no extraídas directamente (como Jepsen 2014 sobre RabbitMQ) solo pueden usarse como contexto evolutivo, nunca como incidente primario INC-*.',
  },
};

export const RULE_IDS = Object.keys(AUDIT_RULES);
export const SEVERITIES = ['critical', 'high', 'medium', 'low'];

export const AuditFindingSchema = z
  .object({
    rule_id: z.enum([
      'GOV-PRIMARY-SOURCES',
      'GOV-DRAFT-PROSE',
      'GOV-SCOPE-BOUNDARY',
      'GOV-BODY-PARITY',
      'GOV-METRIC-CONTEXT',
      'GOV-HISTORICAL-CONTEXT',
    ]),
    severity: z.enum(['critical', 'high', 'medium', 'low']),
    module_id: z.string().regex(/^M0[1-6]$/),
    file: z.string().min(3),
    location: z.string().min(2),
    evidence: z.string().min(5),
    remediation: z.string().min(5),
  })
  .strict();

export const AuditSummarySchema = z
  .object({
    total_findings: z.number().int().min(0),
    critical: z.number().int().min(0),
    high: z.number().int().min(0),
    medium: z.number().int().min(0),
    low: z.number().int().min(0),
    passed: z.boolean(),
  })
  .strict();

export const AuditReportSchema = z
  .object({
    schema_version: z.string().regex(/^\d+\.\d+\.\d+$/),
    generated_at: z.string().datetime(),
    mode: z.enum(['mock', 'gemini']),
    model: z.string().min(2),
    targets_audited: z.array(z.string().min(3)).min(1),
    summary: AuditSummarySchema,
    findings: z.array(AuditFindingSchema),
  })
  .strict();

export const GeminiFindingsResponseSchema = z
  .object({
    findings: z.array(
      z
        .object({
          rule_id: AuditFindingSchema.shape.rule_id,
          severity: AuditFindingSchema.shape.severity,
          location: z.string().min(2),
          evidence: z.string().min(5),
          remediation: z.string().min(5),
        })
        .strict()
    ),
  })
  .strict();

const SECONDARY_SOURCE_URL_PATTERNS = [
  /medium\.com\/@/i,
  /geeksforgeeks\.org/i,
  /w3schools\.com/i,
  /tutorialspoint\.com/i,
  /javatpoint\.com/i,
  /dev\.to\//i,
  /freecodecamp\.org/i,
  /towardsdatascience\.com/i,
  /simplilearn\.com/i,
  /interviewbit\.com/i,
];

const SECONDARY_SOURCE_TEXT_PATTERNS = [
  /\btutorial\s+introductorio\b/i,
  /\bmedium\s+tutorial\b/i,
  /\brandom\s+dev\s+blog\b/i,
  /\bgeeksforgeeks\b/i,
  /\bw3schools\b/i,
];

const DRAFT_FALSE_STANDARD_RE =
  /(es\s+un\s+(estándar|estandar|rfc)\s+(oficial|cerrado|vigente)|estándar\s+(oficial\s+)?(cerrado|vigente)|rfc\s+(oficial|vigente|cerrado)|norma\s+(oficial\s+)?cerrada)/i;

const DRAFT_NEGATION_RE =
  /\b(sin\s+presentarl[oa]s?\s+como|no\s+presentar\s+como|no\s+es\s+un\s+(estándar|estandar|rfc))\b/i;

const ABSOLUTE_METRIC_RE =
  /(garantiza\s+siempre\s+una\s+mejora|mejora\s+automática\s+del\s+\d+%|sin\s+necesidad\s+de\s+perfilado|siempre\s+reduce\s+.{0,30}\d+%)/i;

const STOPWORDS = new Set([
  'para',
  'como',
  'sobre',
  'entre',
  'hacia',
  'desde',
  'contra',
  'bajo',
  'pertenece',
  'modulo',
  'módulo',
  'implementacion',
  'implementación',
  'profunda',
  'avanzada',
  'basica',
  'básica',
  'general',
  'interna',
  'interno',
  'internos',
  'aplicadas',
  'aplicados',
  'especificamente',
  'específicamente',
  'sistemas',
  'sistema',
  'datos',
  'negocio',
  'flujos',
  'nivel',
  'escala',
]);

function normalizeText(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function extractSignificantTokens(text) {
  const cleaned = normalizeText(text).replace(/\([^)]*\)/g, ' ');
  return new Set(
    cleaned
      .split(/[^a-z0-9]+/)
      .filter((tok) => tok.length >= 4 && !STOPWORDS.has(tok))
  );
}

export function splitMdxDocument(rawContent) {
  const normalized = rawContent.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/);
  if (!match) {
    throw new Error('Documento MDX sin frontmatter delimitado por ---');
  }
  return { rawFrontmatter: match[1], body: match[2] };
}

export function runHeuristicAudit({ file, frontmatter, body }) {
  const findings = [];
  const moduleId = frontmatter.module_id;

  // 1. GOV-PRIMARY-SOURCES: detectar URLs o citas de tutoriales/agregadores secundarios
  for (const [idx, ref] of (frontmatter.references ?? []).entries()) {
    const url = ref?.url ?? '';
    const textBlob = `${ref?.title ?? ''} ${ref?.citation ?? ''}`;
    const badUrl = SECONDARY_SOURCE_URL_PATTERNS.find((re) => re.test(url));
    const badText = SECONDARY_SOURCE_TEXT_PATTERNS.find((re) =>
      re.test(textBlob)
    );
    if (badUrl || badText) {
      findings.push({
        rule_id: 'GOV-PRIMARY-SOURCES',
        severity: 'critical',
        module_id: moduleId,
        file,
        location: `frontmatter.references[${idx}] (${ref.id})`,
        evidence: `Referencia "${ref.title}" (${url || ref.citation}) coincide con fuente secundaria/tutorial no primaria.`,
        remediation:
          'Reemplazar por una fuente primaria verificable (RFC, paper revisado por pares, capítulo de libro canónico o blog oficial de ingeniería).',
      });
    }
  }

  // 2. GOV-DRAFT-PROSE: detectar borradores IETF descritos como estándar/RFC cerrado en prosa
  const draftKeywords = new Set(['oauth 2.1', 'idempotency-key']);
  for (const ref of frontmatter.references ?? []) {
    if (ref?.source_type === 'ietf-draft') {
      if (/oauth\s*2\.1/i.test(ref.title)) draftKeywords.add('oauth 2.1');
      if (/idempotency-key/i.test(ref.title)) draftKeywords.add('idempotency-key');
    }
  }

  const sentences = body
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    const mentionedDraft = [...draftKeywords].find((kw) => lower.includes(kw));
    if (
      mentionedDraft &&
      DRAFT_FALSE_STANDARD_RE.test(sentence) &&
      !DRAFT_NEGATION_RE.test(sentence)
    ) {
      findings.push({
        rule_id: 'GOV-DRAFT-PROSE',
        severity: 'critical',
        module_id: moduleId,
        file,
        location: 'body (prosa normativa)',
        evidence: `Se presenta "${mentionedDraft}" como estándar o RFC cerrado/vigente: "${sentence.slice(0, 140)}".`,
        remediation:
          'Etiquetar explícitamente como "Internet-Draft en evolución" (p. ej. draft-ietf-oauth-v2-1 o draft-ietf-httpapi-idempotency-key-header-09) y nunca como RFC o norma cerrada.',
      });
    }
  }

  // 3. GOV-SCOPE-BOUNDARY: detectar secciones dedicadas en el cuerpo que invaden out_of_scope
  const outOfScopeItems = frontmatter.scope_boundaries?.out_of_scope ?? [];
  const headingMatches = [...body.matchAll(/^#{2,3}\s+(.+)$/gm)];
  for (const match of headingMatches) {
    const heading = match[1].trim();
    if (/propósito\s+y\s+fronteras|fuentes\s+primarias/i.test(heading)) {
      continue;
    }
    const headingTokens = extractSignificantTokens(heading);
    if (headingTokens.size < 2) continue;

    for (const oos of outOfScopeItems) {
      const oosTokens = extractSignificantTokens(oos);
      const overlap = [...headingTokens].filter((t) => oosTokens.has(t));
      if (overlap.length >= 2) {
        findings.push({
          rule_id: 'GOV-SCOPE-BOUNDARY',
          severity: 'high',
          module_id: moduleId,
          file,
          location: `body heading "${heading}"`,
          evidence: `El encabezado "${heading}" coincide con el límite out_of_scope "${oos}" (términos compartidos: ${overlap.join(', ')}).`,
          remediation:
            'Remover el desarrollo del tema fuera de alcance y limitarse a una referencia cruzada breve hacia el módulo dueño.',
        });
      }
    }
  }

  // 4. GOV-BODY-PARITY: todos los IDs del frontmatter reflejados en cuerpo + sin INC-* huérfanos
  const missingIds = [];
  for (const axis of frontmatter.axes ?? []) {
    if (!body.includes(axis.axis_id)) missingIds.push(axis.axis_id);
  }
  for (const card of frontmatter.tradeoff_cards ?? []) {
    if (!body.includes(card.card_id)) missingIds.push(card.card_id);
  }
  for (const ch of frontmatter.challenges ?? []) {
    if (!body.includes(ch.challenge_id)) missingIds.push(ch.challenge_id);
  }
  for (const inc of frontmatter.incidents ?? []) {
    if (!body.includes(inc)) missingIds.push(inc);
  }

  if (missingIds.length > 0) {
    findings.push({
      rule_id: 'GOV-BODY-PARITY',
      severity: 'high',
      module_id: moduleId,
      file,
      location: 'body vs frontmatter',
      evidence: `IDs declarados en frontmatter pero ausentes en el cuerpo MDX: ${missingIds.join(', ')}.`,
      remediation:
        'Asegurar que todos los axis_id, card_id, challenge_id e incidents declarados estén documentados en el cuerpo MDX.',
    });
  }

  const declaredIncidents = new Set(frontmatter.incidents ?? []);
  const bodyIncidents = new Set(body.match(/\bINC-[A-Z0-9-]+\b/g) ?? []);
  const undeclaredIncidents = [...bodyIncidents].filter(
    (id) => !declaredIncidents.has(id)
  );
  if (undeclaredIncidents.length > 0) {
    findings.push({
      rule_id: 'GOV-BODY-PARITY',
      severity: 'high',
      module_id: moduleId,
      file,
      location: 'body (INC-* no declarados)',
      evidence: `La prosa cita incidentes INC-* no declarados en frontmatter.incidents: ${undeclaredIncidents.join(', ')}.`,
      remediation:
        'Declarar el incidente en frontmatter.incidents si pertenece a este módulo o eliminar el ID INC-* si pertenece a otro módulo.',
    });
  }

  // 5. GOV-METRIC-CONTEXT: métricas extrapoladas como garantía automática sin perfilado
  for (const sentence of sentences) {
    if (ABSOLUTE_METRIC_RE.test(sentence)) {
      findings.push({
        rule_id: 'GOV-METRIC-CONTEXT',
        severity: 'medium',
        module_id: moduleId,
        file,
        location: 'body (trazabilidad de métricas)',
        evidence: `Métrica presentada como garantía universal sin contexto de carga: "${sentence.slice(0, 140)}".`,
        remediation:
          'Contextualizar explícitamente la arquitectura y perfil de carga de origen, evitando prometer mejoras automáticas sin perfilado previo.',
      });
    }
  }

  // 6. GOV-HISTORICAL-CONTEXT: Jepsen 2014 RabbitMQ nunca como INC-* primario
  for (const inc of frontmatter.incidents ?? []) {
    if (/RABBITMQ.*2014|2014.*RABBITMQ|JEPSEN.*2014/i.test(inc)) {
      findings.push({
        rule_id: 'GOV-HISTORICAL-CONTEXT',
        severity: 'high',
        module_id: moduleId,
        file,
        location: 'frontmatter.incidents',
        evidence: `Incidente "${inc}" promueve Jepsen 2014 (RabbitMQ) como incidente primario.`,
        remediation:
          'Tratar Jepsen 2014 sobre RabbitMQ únicamente como contexto de evolución hacia Quorum Queues, nunca como INC-* principal.',
      });
    }
  }

  return findings;
}

export function buildGeminiAuditPayload({ file, frontmatter, body }) {
  const rulesText = Object.values(AUDIT_RULES)
    .map((r) => `- ${r.id} (${r.defaultSeverity}): ${r.description}`)
    .join('\n');

  const systemInstruction = `Eres un auditor estricto de gobernanza técnica para el proyecto "Syllabus Booster: Arquitectura de Sistemas Distribuidos".
Evalúa un módulo MDX contra estas reglas obligatorias del Hito 1:
${rulesText}

Devuelve EXCLUSIVAMENTE un JSON válido con el campo "findings" (arreglo vacío [] si no existen violaciones reales).
No inventes hallazgos si el texto cumple las reglas; exige evidencia textual directa.`;

  const userPrompt = `Audita el archivo "${file}" (módulo ${frontmatter.module_id}).

=== FRONTMATTER (JSON) ===
${JSON.stringify(frontmatter, null, 2)}

=== CUERPO MDX ===
${body}`;

  return {
    systemInstruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        required: ['findings'],
        properties: {
          findings: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              required: [
                'rule_id',
                'severity',
                'location',
                'evidence',
                'remediation',
              ],
              properties: {
                rule_id: {
                  type: 'STRING',
                  enum: RULE_IDS,
                },
                severity: {
                  type: 'STRING',
                  enum: SEVERITIES,
                },
                location: { type: 'STRING' },
                evidence: { type: 'STRING' },
                remediation: { type: 'STRING' },
              },
            },
          },
        },
      },
    },
  };
}
