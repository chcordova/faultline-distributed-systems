# Matriz Maestra de Taxonomía, Fronteras e Incidentes (`M01`–`M06`)

> Documento congelado en **Fase 1 (`F1-02`)** a partir de las fuentes primarias en `docs/sources/`:
> - [00-gobernanza-taxonomia.md](file:///workspace/docs/sources/00-gobernanza-taxonomia.md)
> - [01-syllabus-consolidado.md](file:///workspace/docs/sources/01-syllabus-consolidado.md)
> - [02-m01-m02-contratos-persistencia.md](file:///workspace/docs/sources/02-m01-m02-contratos-persistencia.md)
> - [03-m03-m04-cache-sistemas-distribuidos.md](file:///workspace/docs/sources/03-m03-m04-cache-sistemas-distribuidos.md)
> - [04-m05-m06-consistencia-resiliencia.md](file:///workspace/docs/sources/04-m05-m06-consistencia-resiliencia.md)

## 1. Catálogo de Módulos, Ejes, Trade-offs y Retos

| Módulo | Título oficial | Ejes (`MXX-An`) | Tarjetas (`TO-MXX-NN`) | Retos (`CH-MXX-*`) |
| --- | --- | --- | --- | --- |
| `M01` | Contratos, Red y Seguridad | `M01-A1`..`M01-A4` | `TO-M01-01`..`03` | `CH-M01-PM1`, `CH-M01-ADR1` |
| `M02` | Persistencia y Concurrencia | `M02-A1`..`M02-A4` | `TO-M02-01`..`03` | `CH-M02-PM2`, `CH-M02-ADR2` |
| `M03` | Caché y Performance | `M03-A1`..`M03-A4` | `TO-M03-01`..`03` | `CH-M03-PM3`, `CH-M03-ADR3` |
| `M04` | Sistemas Distribuidos, Teoría y Mensajería | `M04-A1`..`M04-A4` | `TO-M04-01`..`03` | `CH-M04-PM4`, `CH-M04-ADR4` |
| `M05` | Arquitectura y Consistencia en Flujos Distribuidos | `M05-A1`..`M05-A4` | `TO-M05-01`..`03` | `CH-M05-PM5`, `CH-M05-ADR5` |
| `M06` | Resiliencia, Observabilidad y Producción | `M06-A1`..`M06-A4` | `TO-M06-01`..`03` | `CH-M06-PM6`, `CH-M06-ADR6` |

## 2. Asignación Exclusiva de Incidentes (`INC-*` — Cero Colisiones)

| Módulo dueño | `INC-*` canónico | Incidente verificado en fuentes | Fecha en fuente | Ancla de reto PM |
| --- | --- | --- | --- | --- |
| `M01` | `INC-META-2021-BGP-DNS` | Meta: auto-retiro global de rutas BGP por DNS autoritativos | 4 oct 2021 | — |
| `M01` | `INC-AWS-2025-DDB-DNS` | AWS US-EAST-1: condición de carrera DNS Enactor en DynamoDB | 19–20 oct 2025 | — |
| `M01` | `INC-GCP-2025-SERVICE-CONTROL` | Google Cloud: fallo global en Service Control y *herd effect* | 12 jun 2025 | `CH-M01-PM1` |
| `M01` | `INC-IPINFO-2025-TLS-EXPIRY` | IPinfo: caída HTTPS por expiración de certificado TLS multidominio | 17 sep 2025 | — |
| `M02` | `INC-GITHUB-2026-CONN-POOL` | GitHub: agotamiento de *connection pool* por *slow lookup* en escritura | 6 y 30 oct 2026 | — |
| `M02` | `INC-SLACK-2022-VITESS-SCATTER` | Slack 2-22-22: *scatter queries* en Vitess y colapso metaestable | 22 feb 2022 | `CH-M02-PM2` |
| `M02` | `INC-SENTRY-PG-XID-WRAPAROUND` | Sentry: parada de PostgreSQL por *XID wraparound* / MVCC | Sin fecha explícita | — |
| `M03` | `INC-META-2010-CACHE-STAMPEDE` | Meta (Facebook): *cache stampede* de configuración y bucle metaestable | 23 sep 2010 | `CH-M03-PM3` |
| `M03` | `INC-STEAM-2015-CACHE-LEAK` | Valve / Steam: exposición de páginas autenticadas en CDN | 25 dic 2015 | — |
| `M03` | `INC-FASTLY-2021-CONFIG-OUTAGE` | Fastly: caída global (85%) por defecto activado por configuración de cliente | 8 jun 2021 | — |
| `M03` | `INC-CLOUDFLARE-2022-ANYCAST-BGP` | Cloudflare: retiro de prefijos BGP Anycast en 19 PoPs críticos | 21 jun 2022 | — |
| `M04` | `INC-GITHUB-2018-RAFT-SPLIT-BRAIN` | GitHub: partición de 43 s, *failover* Raft y *split-brain* en MySQL | 21–22 oct 2018 | `CH-M04-PM4` |
| `M04` | `INC-CLOUDFLARE-2017-LEAP-SECOND` | Cloudflare: pánico en RRDNS por *leap second* y reloj no monotónico | 1 ene 2017 | — |
| `M04` | `INC-JEPSEN-2024-BUFSTREAM-KAFKA` | Jepsen: auditoría de Bufstream 0.1.0 y protocolo transaccional Kafka | oct–nov 2024 | — |
| `M04` | `INC-JEPSEN-2022-REDPANDA` | Jepsen: auditoría de Redpanda 21.10.1 (seguridad y vivacidad bajo particiones) | abr 2022 | — |
| `M05` | `INC-HEX-2022-WAL-CDC` | Hex Technologies: retención ilimitada de WAL en *logical replication slot* CDC | 3–7 nov 2022 | `CH-M05-PM5` |
| `M06` | `INC-AWS-2020-KINESIS-THREADS` | AWS Kinesis US-EAST-1: agotamiento de hilos por falta de aislamiento celular | 25 nov 2020 | `CH-M06-PM6` |
| `M06` | `INC-CLOUDFLARE-2025-FAIL-CLOSED` | Cloudflare: archivo malformado de Bot Management, fallo *fail-closed* y oscilación | 18 nov 2025 | — |
| `M06` | `INC-SLACK-2021-TGW-RETRY-STORM` | Slack: saturación de Transit Gateway, autoescalado invertido y ceguera de observabilidad | 4 ene 2021 | — |
| `M06` | `INC-DISCORD-2026-K8S-DRAIN` | Discord: despliegue K8s sin *graceful draining* y *mailbox* sin *backpressure* | 25 mar 2026 | — |

> **Regla editorial explícita (Jepsen 2014 RabbitMQ):** Por `00-gobernanza-taxonomia.md` §2, la publicación original de Jepsen 2014 sobre RabbitMQ no se extrajo directamente y se cita en `M04` **únicamente** como contexto de evolución hacia *Quorum Queues* basadas en Raft, nunca como `INC-*` principal.

## 3. Fronteras de Temas Transversales (Sin Solapamientos)

| Tema transversal | `M01` | `M02` | `M04` | `M05` | `M06` |
| --- | --- | --- | --- | --- | --- |
| **Idempotencia** | Contrato HTTP (`Idempotency-Key`, *fingerprint*, bloqueo en vuelo, retención) | — | Garantías del broker y log distribuido (Kafka *idempotent producer*/EOS vs. *at-least-once*) | Idempotencia *end-to-end* de negocio, *End-to-End Arguments*, *Transactional Outbox* + CDC y consumidores idempotentes | — |
| **Retries / Backoff / Jitter / Load Shedding** | Protección básica de borde/API y clientes HTTP | — | — | — | Ingeniería de resiliencia a escala (amplificación multiplicativa, *Full/Equal/Decorrelated Jitter*, *retry budgets*, *load shedding*, *bulkheads*, *backpressure*, fallos metaestables) |
| **Escalabilidad y colas/concurrencia** | — | Ley de Little y USL aplicadas a *connection pools* y contención en BD | Ley de Amdahl, USL general, balanceo (L4/L7, P2C, *Consistent Hashing*), consistencia, consenso y relojes | — | — |

## 4. Control Normativo: Estándares Vigentes vs. Borradores IETF

| Referencia | `source_type` | `normative_status` | Módulo(s) |
| --- | --- | --- | --- |
| `RFC 9110`, `RFC 9113`, `RFC 9114`, `RFC 10008`, `RFC 9457`, `RFC 8446`, `RFC 7519`, `RFC 8725`, `RFC 9700`, `RFC 9449`, `RFC 8705` | `rfc` | `standard` | `M01` |
| `OAuth 2.1` (`draft-ietf-oauth-v2-1`) | `ietf-draft` | `draft` | `M01` |
| `Idempotency-Key` (`draft-ietf-httpapi-idempotency-key-header-09`) | `ietf-draft` | `draft` | `M01` |
| `RFC 9562` (UUIDv7) | `rfc` | `standard` | `M02` |
| `RFC 9111`, `RFC 9213`, `RFC 4786` | `rfc` | `standard` | `M03` |
| `RFC 5861`, `RFC 7094` | `rfc` | `informational` | `M03` |
| `RFC 5905` (NTPv4) | `rfc` | `standard` | `M04` |
| `W3C Trace Context`, `OpenTelemetry Specification` | `official-spec` | `standard` | `M06` |
