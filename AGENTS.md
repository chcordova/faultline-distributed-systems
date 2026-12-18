# Syllabus Booster: Arquitectura de Sistemas Distribuidos

Guía rápida de orientación para agentes en este repositorio.

- **Stack**: Node.js 24 LTS (ESM), Astro, `@astrojs/mdx`, Zod, AJV 2020-12, `yaml`.
- **Estructura clave**:
  - `content/modules/`: módulos MDX `M01`–`M06` (no inventar contenido definitivo salvo indicación explícita).
  - `data/`: catálogos JSON consolidados (`data/syllabus-booster.json`).
  - `schemas/`: JSON Schemas deduplicados con `$ref` (`module-frontmatter.schema.json`, `syllabus-booster.schema.json`).
  - `scripts/validate-project.mjs`, `scripts/validate-devcontainer.mjs`, `scripts/fixtures/` y `scripts/tests/`: validadores y suite `node --test`.
  - `docs/governance.md` y `.agents/rules/governance.md`: reglas obligatorias del Hito 1.
- **Comandos principales**:
  - `npm run build:catalog` — genera `data/syllabus-booster.json` desde `content/modules/M01..M06.mdx` (`-- --check` verifica sincronía byte a byte).
  - `npm run validate:schemas` — validación de estructura, schemas AJV 2020-12, invariantes cross-MDX y paridad MDX↔JSON.
  - `npm run lint:mdx` — validación enfocada en frontmatter MDX e invariantes cross-MDX.
  - `npm run validate:devcontainer` — validación estática de `.devcontainer/Dockerfile` y `devcontainer.json`.
  - `npm run audit:ai:fixtures` / `npm run audit:ai:mock` / `npm run audit:ai` — auditoría semántica automática (fixtures adversariales, modo determinista y modo *live* Gemini vía `GEMINI_API_KEY`).
  - `npm test` — suite de pruebas automatizadas (`node --test`).
  - `npm run build` — build estático de Astro.
