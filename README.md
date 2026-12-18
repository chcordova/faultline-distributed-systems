# Syllabus Booster: Arquitectura de Sistemas Distribuidos

Entorno base dockerizado (Node.js 24 LTS + Astro + MDX + JSON Schema) para construir y validar el catálogo y los módulos `M01`–`M06` conforme a las reglas de gobernanza del Hito 1–4.

## Estructura del proyecto

```text
.
├── .agents/
│   └── rules/
│       └── governance.md       # Regla always_on de Antigravity con taxonomía y gobernanza Hito 1
├── .devcontainer/
│   ├── Dockerfile              # Imagen Node 24 Bookworm Slim + git, curl, ca-certificates, gh, agy CLI
│   └── devcontainer.json       # Configuración VS Code (Google Antigravity + stack) y volúmenes aislados
├── AGENTS.md                   # Orientación rápida del repositorio para agentes
├── content/
│   └── modules/                # Módulos MDX M01–M06 (vacío inicialmente salvo .gitkeep)
├── data/                       # Catálogos JSON consolidados (vacío inicialmente salvo .gitkeep)
├── docs/
│   └── governance.md           # Reglas del Hito 1 (fuentes, RFCs vs drafts, incidentes, fronteras)
├── schemas/
│   ├── module-frontmatter.schema.json
│   └── syllabus-booster.schema.json
├── scripts/
│   ├── fixtures/               # Fixtures sintéticos para validar esquemas sin contenido M01-M06 real
│   ├── tests/                  # Suite de pruebas automatizadas (node --test)
│   ├── validate-devcontainer.mjs # Validación estática de Dockerfile y devcontainer.json
│   └── validate-project.mjs    # Validador integral (estructura, JSON Schemas, IDs, MDX, paridad)
├── astro.config.mjs
├── package.json
└── README.md
```

## Cómo levantar el Dev Container

1. Asegúrate de tener **Docker Desktop** iniciado en Windows y habilitada la integración WSL2 para **Ubuntu** (*Settings → Resources → WSL Integration → Ubuntu*).
2. Abre el proyecto en VS Code conectado a WSL (reemplaza `<ruta-workspace>` por tu carpeta local):
   ```bash
   code --remote wsl+Ubuntu <ruta-workspace>/syllabus-booster-distributed-systems
   ```
3. En VS Code ejecuta la paleta de comandos (`Ctrl+Shift+P`) y selecciona:
   **`Dev Containers: Rebuild and Reopen in Container`**
4. El `postCreateCommand` ajustará permisos de los volúmenes `/workspace/node_modules` y `/home/node/.gemini`, ejecutará `npm ci`, validará esquemas y verificará el Dev Container.
5. El contenedor incluye **`google.google-antigravity`**, **Antigravity CLI (`agy`)** con sesión persistente en `/home/node/.gemini`, **`firebase-tools`**, **Java JRE** (para emuladores de Firebase) y **`git-lfs`**. Para usar el agente desde la terminal del contenedor, ejecuta `agy`.

## Cómo ejecutar validaciones, pruebas y build

Dentro del Dev Container (o en un entorno con Node.js `>=24`):

```bash
# Validación de estructura, JSON Schemas (AJV 2020-12), IDs, MDX y paridad MDX <-> JSON
npm run validate:schemas

# Validación enfocada en frontmatter MDX
npm run lint:mdx

# Validación estática del Dev Container (Dockerfile + devcontainer.json)
npm run validate:devcontainer

# Suite de pruebas automatizadas del validador (node --test)
npm test

# Build de Astro (cuando exista src/ y páginas configuradas)
npm run build
```

## Flujo de trabajo (Fase 0 y Pasos 1–4)

- **Fase 0 — Cimientos y gobernanza**: Higiene Git/WSL, Dev Container con Node 24 + Firebase CLI/JRE, esquemas deduplicados con `$ref`, validador con parser YAML estándar, suite `node --test` y CI.
- **Paso 1 — Módulos MDX (`M01`–`M06`)**: Redactar los 6 módulos en `content/modules/` a partir del cuaderno de referencia, respetando fuentes primarias, distinción entre normas vigentes (`RFC 9700`, `RFC 10008`, `RFC 9562`) y borradores IETF (`OAuth 2.1`, `Idempotency-Key`), incidentes únicos por módulo y fronteras sin solapamientos.
- **Paso 2 — Catálogo JSON canónico**: Consolidar `data/syllabus-booster.json` garantizando paridad estricta con el frontmatter MDX y cumplimiento total del esquema.
- **Paso 3 — Validación semántica automática con IA**: Incorporar *fixtures* adversariales y pipeline automatizado de auditoría editorial/técnica.
- **Paso 4 — WebApp Astro/MDX y Firebase**: Implementar el sitio en Astro/MDX e integrar Firebase Auth, Firestore, Functions/Cloud Run y Hosting.
