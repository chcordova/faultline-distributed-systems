---
trigger: always_on
description: Reglas obligatorias de gobernanza (Hito 1) y taxonomía canónica M01-M06 para Syllabus Booster: Arquitectura de Sistemas Distribuidos.
---

# Reglas de Gobernanza — Syllabus Booster (Hito 1)

Al crear, editar o auditar módulos (`content/modules/*.mdx`) o catálogos (`data/*.json`), cumple estrictamente estas reglas basadas en el cuaderno de referencia **"Syllabus Booster: Arquitectura de Sistemas Distribuidos"** (las 3 investigaciones originales, `00 - Gobernanza, Auditoría y Taxonomía Maestra` y `01 - Syllabus Booster Consolidado (Hitos 1-4)`):

## 1. Taxonomía de IDs canónicos
- Módulos: `M01`–`M06` (`^M0[1-6]$`).
- Ejes: `MXX-An` (`^M0[1-6]-A[1-9]\d*$`), cada uno con `level_1`, `level_2` y `level_3`.
- Tarjetas de trade-offs: `TO-MXX-NN` (`^TO-M0[1-6]-(0[1-9]|[1-9]\d)$`).
- Retos Post-Mortem: `CH-MXX-PMn` (`^CH-M0[1-6]-PM[1-9]\d*$`) con `type: "post-mortem"`.
- Retos ADR: `CH-MXX-ADRn` (`^CH-M0[1-6]-ADR[1-9]\d*$`) con `type: "adr"`.
- Incidentes: `INC-*` (`^INC-[A-Z0-9-]+$`).
- Todo `axis_id`, `card_id` y `challenge_id` dentro de un módulo `MXX` debe llevar exactamente el prefijo de ese módulo.

## 2. Fuentes primarias y estado normativo
- Citar **únicamente fuentes primarias**: RFCs, *papers*, capítulos específicos de libros técnicos y blogs oficiales de ingeniería (`rfc`, `ietf-draft`, `paper`, `book-chapter`, `engineering-blog`, `official-spec`).
- **Distinguir normas vigentes de borradores IETF en evolución**:
  - Normas vigentes (p. ej. `RFC 9700`, `RFC 10008`, `RFC 9562`): `source_type: "rfc"`, `normative_status: "standard"`.
  - Borradores IETF en evolución (p. ej. `OAuth 2.1`, `Idempotency-Key`): `source_type: "ietf-draft"`, `normative_status: "draft"`. Nunca presentar borradores como estándares cerrados.

## 3. Unicidad de incidentes y fronteras de módulo
- **Asignación única de incidentes por módulo**: cada `INC-*` pertenece a un solo módulo; nunca reutilizar un mismo incidente en dos módulos distintos.
- **Fronteras sin solapamientos**: definir explícitamente `scope_boundaries.in_scope` y `scope_boundaries.out_of_scope` en cada módulo.

## 4. Compuerta de validación obligatoria
Antes de dar por cerrado cualquier cambio en `schemas/`, `data/` o `content/modules/`, ejecutar y verificar con salida `0`:
- `npm run validate:schemas`
- `npm run lint:mdx`

Consulta los detalles completos en `docs/governance.md` y los esquemas en `schemas/module-frontmatter.schema.json` y `schemas/syllabus-booster.schema.json`.
