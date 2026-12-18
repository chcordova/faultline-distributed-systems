# Gobernanza del Proyecto (Hito 1)

Este documento resume las reglas obligatorias de gobernanza y taxonomía maestra que deben respetarse al generar y auditar los módulos `M01`–`M06` del proyecto **Syllabus Booster: Arquitectura de Sistemas Distribuidos**.

## 1. Cuaderno de referencia
Todo el contenido deriva del cuaderno **"Syllabus Booster: Arquitectura de Sistemas Distribuidos"**, que consolida:
- Las 3 investigaciones originales.
- `00 - Gobernanza, Auditoría y Taxonomía Maestra`.
- `01 - Syllabus Booster Consolidado (Hitos 1-4)`.

## 2. Taxonomía de IDs canónicos

| Entidad | Patrón canónico | Ejemplo |
| --- | --- | --- |
| Módulo | `^M0[1-6]$` | `M01` |
| Eje temático | `^M0[1-6]-A[1-9]\d*$` | `M01-A1` |
| Tarjeta de trade-offs | `^TO-M0[1-6]-(0[1-9]\|[1-9]\d)$` | `TO-M01-01` |
| Reto Post-Mortem | `^CH-M0[1-6]-PM[1-9]\d*$` | `CH-M01-PM1` |
| Reto ADR | `^CH-M0[1-6]-ADR[1-9]\d*$` | `CH-M01-ADR1` |
| Incidente | `^INC-[A-Z0-9-]+$` | `INC-2023-01` |

Regla de pertenencia: todo `axis_id`, `card_id` y `challenge_id` dentro de un módulo `MXX` debe contener el prefijo exacto de ese módulo (`MXX-A...`, `TO-MXX-...`, `CH-MXX-...`).

## 3. Reglas editoriales y técnicas obligatorias

1. **Fuentes primarias únicamente (obligatorias)**:
   - Cada módulo debe incluir al menos una referencia en `references`.
   - Citar únicamente RFCs, *papers* fundacionales, capítulos concretos de libros técnicos y blogs oficiales de ingeniería (`rfc`, `ietf-draft`, `paper`, `book-chapter`, `engineering-blog`, `official-spec`).
2. **Distinción estricta entre normas vigentes y borradores IETF en evolución**:
   - Normas publicadas y vigentes (por ejemplo, `RFC 9700`, `RFC 10008`, `RFC 9562`) deben clasificarse con `source_type: "rfc"` y un `normative_status` distinto de `"draft"` (habitualmente `"standard"`).
   - Borradores IETF en evolución (por ejemplo, `OAuth 2.1`, `Idempotency-Key`) deben clasificarse con `source_type: "ietf-draft"` y `normative_status: "draft"`. Nunca deben presentarse como estándares cerrados.
3. **Asignación única de incidentes por módulo**:
   - Cada incidente (`INC-*`) pertenece a un único módulo. No se permite reutilizar el mismo incidente en dos módulos distintos ni referenciarlo en retos de otro módulo.
   - Todo reto `post-mortem` debe incluir `incident_id` y dicho identificador debe estar declarado en `incidents` del mismo módulo.
4. **Fronteras sin solapamientos entre módulos (obligatorias)**:
   - Cada módulo debe definir explícitamente `scope_boundaries.in_scope` y `scope_boundaries.out_of_scope` para evitar duplicación conceptual entre `M01`–`M06`.
5. **Niveles progresivos por eje y exclusión de fixtures**:
   - Cada eje (`MXX-An`) debe especificar `level_1`, `level_2` y `level_3`.
   - Los archivos definitivos (`content/modules/M01.mdx`–`M06.mdx` y `data/syllabus-booster.json`) no pueden usar `status: "fixture"` y deben mantener paridad estricta entre frontmatter MDX y catálogo JSON.

## 4. Compuerta de validación automatizada
Antes de aceptar cualquier cambio en `schemas/`, `data/` o `content/modules/`:
- `npm run validate:schemas` (ejecuta `node scripts/validate-project.mjs`)
- `npm run lint:mdx` (ejecuta `node scripts/validate-project.mjs --mdx-only`)
- `npm run validate:devcontainer` (ejecuta `node scripts/validate-devcontainer.mjs`)
- `npm test` (ejecuta `node --test scripts/tests/*.test.mjs`)
