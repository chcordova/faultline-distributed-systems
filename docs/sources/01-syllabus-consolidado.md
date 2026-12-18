# Syllabus Booster Consolidado (Hitos 1–4): Arquitectura de Sistemas Distribuidos

Documento de referencia consolidado para el cuaderno *Syllabus Booster: Arquitectura de Sistemas Distribuidos*. Integra las reglas de gobernanza y auditoría (Hito 1), la matriz de dominio de Niveles 1–3 y las tarjetas de *trade-offs* (Hito 2), los retos de validación por *Post-Mortem* y *ADR* (Hito 3) y el esquema de empaquetado para documentación o aplicación web (Hito 4), respetando las tres investigaciones originales intactas.

## 1\. Reglas de Gobernanza y Auditoría (Hito 1)

* **Fuentes primarias:** Priorizar RFCs, *papers* académicos con revisión por pares, libros canónicos por capítulo/sección y blogs o reportes oficiales de ingeniería a hiperescala; excluir blogs genéricos o resúmenes superficiales como cita principal.
* **Estatus normativo vs. borradores:** Distinguir estándares vigentes (p. ej., RFC 9700, RFC 10008, RFC 9562) de *Internet-Drafts* en evolución (p. ej., OAuth 2.1 como `draft-ietf-oauth-v2-1` y la cabecera `Idempotency-Key` como `draft-ietf-httpapi-idempotency-key-header-09`).
* **Trazabilidad de incidentes:** Exigir fuente oficial verificable o análisis empírico directo (como Jepsen); tratar referencias históricas no extraídas directamente (como el reporte de Jepsen 2014 sobre RabbitMQ) solo como contexto evolutivo.
* **Asignación única de incidentes por módulo:**
  * *Módulo 1 (Contratos, Red y Seguridad):* Meta BGP/DNS (oct. 2021), AWS US-EAST-1 DNS/DynamoDB (oct. 2025), Google Cloud Service Control (jun. 2025) y expiración de certificados TLS.
  * *Módulo 2 (Persistencia y Concurrencia):* GitHub *connection pool* / *slow lookup* (oct. 2026), Slack 2-22-22 *scatter queries* en Vitess (feb. 2022) y patologías MVCC/autovacuum.
  * *Módulo 3 (Caché y Performance):* Meta *cache stampede* de configuración (sep. 2010), Fastly configuración de cliente/caché (jun. 2021) y Steam fuga de caché privada (dic. 2015).
  * *Módulo 4 (Sistemas Distribuidos, Teoría y Mensajería):* GitHub partición de 43 s y *split-brain* tras *failover* Raft (oct. 2018), incidentes de *clock skew* / *leap seconds* y análisis de particiones/consenso en brokers y logs (Jepsen).
  * *Módulo 5 (Arquitectura y Consistencia en Flujos Distribuidos):* Escritores obsoletos sin *fencing tokens* y Hex Technologies retención ilimitada de WAL en CDC lógico (nov. 2022).
  * *Módulo 6 (Resiliencia, Observabilidad y Producción):* AWS Kinesis agotamiento de hilos y aislamiento celular (nov. 2020), Cloudflare archivo malformado *fail-closed* (nov. 2025) y caídas por *retry storms* o despliegues sin *graceful shutdown*.
* **Fronteras de temas transversales:**
  * *Idempotencia:* M01 = contrato HTTP (`Idempotency-Key`, *fingerprinting*, bloqueo en vuelo, retención); M04 = garantías del *broker* y log distribuido (Kafka EOS vs. *at-least-once*); M05 = idempotencia *end-to-end* de negocio, *End-to-End Arguments*, *Transactional Outbox* \+ CDC y consumidores idempotentes.
  * *Retries, Backoff, Jitter y Load Shedding:* M01 = borde/API y clientes HTTP; M06 = resiliencia a escala (amplificación multiplicativa, *Full/Equal/Decorrelated Jitter*, *retry budgets*, *load shedding*, *bulkheads*, *backpressure* y *fallos metaestables*).
  * *Escalabilidad y colas/concurrencia:* M02 = Ley de Little y USL en *connection pools* y contención en BD; M04 = Ley de Amdahl, USL, balanceo (L4/L7, *Power of Two Choices*, *Consistent Hashing*), consistencia, consenso y relojes.
* **Contextualización de métricas:** Presentar siempre las métricas de producción en su contexto de carga y arquitectura, sin extrapolarlas sin perfilado previo.

## 2\. Matriz de Dominio (Niveles 1–3) y Tarjetas de Trade-offs (Hito 2)

* **Nivel 1 (Conceptual y Selección):** Define mecanismos, evita confusiones conceptuales y reconoce cuándo un patrón es pertinente o sobre-ingeniería.
* **Nivel 2 (Implementación y Trampas):** Configura, opera y previene trampas sutiles de nivel Senior en protocolos, motores de datos, cachés, redes y orquestadores.
* **Nivel 3 (Trade-offs y Diseño bajo Fallo):** Argumenta ganancias, pérdidas y costos operativos, y diseña para fallos parciales, *replication lag*, particiones y bucles metaestables.

### Módulos y Trade-offs Clave

1. **Módulo 1 — Contratos, Red y Seguridad:** REST vs. GraphQL vs. gRPC, HTTP/2 y HTTP/3, RFC 9110/10008/9457, DNS, TLS 1.3, API Gateway/BFF, WebSockets/SSE/Long Polling, AuthN/AuthZ, JWT (RFC 7519/8725), OAuth 2.0/OIDC/mTLS/DPoP, Zero Trust, rate limiting y contrato HTTP de idempotencia.
  * *JWT stateless vs. Sesiones:* Ganas verificación local; pierdes revocación inmediata simple; costo: endurecer validación (RFC 8725) y vincular al emisor (mTLS/DPoP).
  * *gRPC (HTTP/2) vs. REST/GraphQL:* Ganas contratos tipados, eficiencia binaria y multiplexación; pierdes simplicidad de inspección/caché HTTP y balanceo trivial; costo: balanceo L7/HTTP2 y clientes.
  * *Idempotencia estricta en escrituras:* Ganas protección ante reintentos ambiguos; pierdes simplicidad de ejecución; costo: *fingerprinting*, bloqueo de concurrencia en vuelo y ciclo de retención.
2. **Módulo 2 — Persistencia y Concurrencia:** SQL vs. NoSQL/NewSQL, B-Tree vs. LSM-Tree (R/U/M), UUIDv7 (RFC 9562), CBO, ACID, anomalías (*dirty read*, *non-repeatable read*, *phantom*, *lost update*, *write skew*), SI y SSI, normalización/desnormalización, paginación *offset* vs. *cursor/keyset*, *sharding*, *read replicas*, *replication lag*, garantías de sesión, N+1, *lock* optimista vs. pesimista, MVCC y *connection pooling* (Ley de Little / USL).
  * *B-Tree vs. LSM-Tree:* Ganas lecturas predecibles/actualización *in-place* o escrituras secuenciales/compresión; pierdes escrituras aleatorias eficientes o asumes amplificación/compactación/*tombstones*; costo: alinear a R/U/M.
  * *Read Replicas asíncronas vs. Primario/Consistencia fuerte:* Ganas capacidad de lectura y descarga del primario; pierdes frescura garantizada (*replication lag* y anomalías de sesión); costo: enrutamiento por garantía de sesión y margen ante decaimiento no lineal.
  * *Connection Pool ajustado vs. Amplio:* Ganas menor *context switching* y contención (zona sana USL); pierdes colchón ante picos sin encolado/rechazo; costo: transacciones cortas sin I/O externo.
3. **Módulo 3 — Caché y Performance:** Jerarquías de caché, *Cache-Aside*, *Read/Write-Through*, *Write-Back*, TTL, LRU/LFU, ARC, W-TinyLFU, S3-FIFO, *XFetch*, *leases*, coalescencia, *Bloom filters*, *cache stampede/penetration/avalanche*, RFC 9111/5861/9213, *cache poisoning*, CDN, *tiered caching* y *Anycast* (RFC 4786/7094).
  * *Cache-Aside vs. Read/Write-Through:* Ganas control explícito de aplicación; pierdes consistencia automática en escritura (*stale sets*/carreras sin *leases* o eventos); costo: coordinar invalidación/escritura.
  * *TTL determinista vs. XFetch / Leases:* Ganas simplicidad de configuración; pierdes suavizado ante expiración de *hot keys* bajo alta carga; costo: ajuste probabilístico o coordinación de *leases*.
  * *Tiered Caching / CDN en borde vs. Origen directo:* Ganas menor latencia, QPS y *egress* en origen; pierdes simplicidad de invalidación global y asumes riesgos de *cache poisoning*/obsolescencia; costo: higiene de claves y validación en borde.
4. **Módulo 4 — Sistemas Distribuidos, Teoría y Mensajería:** Balanceo L4/L7, *Power of Two Choices*, *Consistent Hashing* \+ *Bounded Loads*, escalado vertical/horizontal, Ley de Amdahl, USL, síncrono vs. asíncrono, *brokers* (RabbitMQ/SQS) vs. *event streaming* (Kafka), CAP y PACELC, *linearizability* vs. consistencia eventual/sesión, consenso (FLP, Paxos, Raft), relojes lógicos/físicos/HLC/*TrueTime* y *clock skew*.
  * *Event Streaming (Kafka) vs. Broker tradicional:* Ganas *replay*, *throughput* secuencial y múltiples *consumer groups*; pierdes semántica nativa de cola por mensaje y orden global entre particiones; costo: particiones, rebalanceo y retención.
  * *CAP/PACELC — Consistencia fuerte vs. Disponibilidad/Latencia:* Ganas historial lineal y reglas simples bajo concurrencia; pierdes disponibilidad parcial en particiones o latencia en régimen normal; costo: latencia de quórum/consenso.
  * *Relojes físicos/NTP vs. Relojes lógicos/HLC/TrueTime:* Ganas simplicidad de *wall-clock*; pierdes orden causal y expones intervalos/*leases* a *clock skew* o *leap seconds*; costo: `CLOCK_MONOTONIC` para intervalos y HLC/acotación de incertidumbre para orden.
5. **Módulo 5 — Arquitectura y Consistencia en Flujos Distribuidos:** Monolito, Monolito Modular y Microservicios, Ley de Conway, *Bounded Contexts*, *Architecture Quantum*, EDA, Sagas (coreografía vs. orquestación, compensaciones), *Transactional Outbox* \+ CDC, CQRS y *Event Sourcing*, *locks* distribuidos (*Redlock* vs. *fencing tokens*), *race conditions* y semánticas *end-to-end*.
  * *Saga Orquestada vs. Coreografiada:* Ganas visibilidad centralizada y control de compensaciones; pierdes desacoplamiento del coordinador y añades estado central; costo: compensaciones idempotentes y puntos de no retorno.
  * *CQRS / Event Sourcing vs. CRUD/Estado actual:* Ganas auditoría, *replay* y modelos especializados cuando aplica; pierdes simplicidad de lectura y evolución trivial de esquemas; costo: consistencia eventual y complejidad operativa.
  * *Lock por TTL vs. Fencing Tokens:* Ganas simplicidad cuando el lock es solo de eficiencia; pierdes corrección ante pausas GC/retardos al mutar estado crítico; costo: validación monotónica en destino.
6. **Módulo 6 — Resiliencia, Observabilidad y Producción:** *Timeouts*, *retries* \+ *backoff* \+ *jitter* \+ *retry budgets*, *circuit breakers*, *bulkheads*, *backpressure*, *load shedding*, fallos metaestables, DLQ y *poison pills*, *Dapper*, W3C *Trace Context*, *OpenTelemetry*, alta cardinalidad, *Blue-Green*/*Canary*/*Rolling*, *graceful shutdown* en Kubernetes, SLI/SLO/SLA/*Error Budgets*, picos virales y DR (RPO/RTO, *shuffle sharding*, celdas, estabilidad estática).
  * *Celdas / Shuffle Sharding vs. Pools compartidos:* Ganas radio de explosión acotado y menor contención; pierdes eficiencia global de recursos y añades complejidad de enrutamiento; costo: mantenimiento y pruebas de *failover*.
  * *Alta cardinalidad / Tracing detallado vs. Métricas agregadas:* Ganas diagnóstico de *tail latency* y *unknown-unknowns*; pierdes simplicidad y asumes mayor costo de ingesta/almacenamiento; costo: muestreo dinámico/*tail-based* y esquema consistente.
  * *Despliegues rápidos / Active-Active vs. Bake times / Estabilidad estática y DR:* Ganas velocidad de entrega o continuidad regional; pierdes margen ante defectos lentos o aumentas complejidad de consistencia; costo: *Error Budgets*, *graceful shutdown* y simulacros reales.

## 3\. Retos de Validación por Módulo (Hito 3)

* **M01 — PM1 (Caída global del plano de control y** **herd effect** **):** Diagnóstico de replicación de políticas defectuosas, acoplamiento del tablero de estado, reinicios simultáneos sin *backoff*/*jitter*, *fail-open* selectivo y *load shedding*.
* **M01 — ADR1 (Endpoint de cobros con idempotencia y gRPC/HTTP2):** Diseño de `Idempotency-Key` con *fingerprint*, bloqueo de concurrencia en vuelo, retención y balanceo L7/HTTP2 para evitar *connection pinning*.
* **M02 — PM2 (Caída de caché,** **scatter queries** **y colapso metaestable):** Análisis de *cache misses* con *scatter queries* sin clave de *shard* y persistencia del fallo metaestable tras cesar el disparador.
* **M02 — ADR2 (Connection pool, claves y aislamiento):** Dimensionamiento bajo Ley de Little y USL, evitar I/O en transacciones, UUIDv7 (RFC 9562) + paginación por *cursor/keyset* y manejo de *write skew* y *replication lag*.
* **M03 — PM3 (** **Cache stampede** **de configuración y bucle metaestable):** Análisis de errores tratados como inválidos, amplificación de consultas a BD, *leases*/*XFetch*/*Bloom filters* e higiene de caché HTTP/CDN.
* **M03 — ADR3 (Caché multinivel y desalojo):** Selección de patrón y jerarquía L1/L2/CDN, políticas de desalojo (ARC, W-TinyLFU, S3-FIFO) y *trade-offs* de consistencia y memoria.
* **M04 — PM4 (Partición de red,** **failover** **Raft y** **split-brain** **):** Por qué el consenso en el orquestador no evita *split-brain* de datos con replicación asíncrona sin *fencing*, riesgos de *failover* inter-regional y relojes (`CLOCK_MONOTONIC` vs. `CLOCK_REALTIME`).
* **M04 — ADR4 (Log distribuido vs. cola tradicional y consistencia):** Criterios de selección entre *event streaming* y *message broker*, límites de EOS *end-to-end*, CAP/PACELC y escalado bajo Amdahl/USL.
* **M05 — PM5 (Retención de WAL en CDC y escritores sin** **fencing** **):** Acoplamiento del almacenamiento primario a consumidores CDC, límites de retención de WAL, *fencing tokens* e idempotencia *end-to-end*.
* **M05 — ADR5 (Monolito modular vs. microservicios y CQRS/Event Sourcing):** Criterios de partición (*Bounded Contexts*, *Architecture Quantum*, Conway), adopción mesurada de CQRS/*Event Sourcing* y compensaciones en *Sagas*.
* **M06 — PM6 (Amplificación de reintentos, falla celular y** **graceful shutdown** **):** Cálculo de reintentos anidados, *jitter*/*retry budgets*/*load shedding*/*bulkheads*, ciclo de terminación en Kubernetes y estabilidad estática/DR.
* **M06 — ADR6 (Observabilidad de alta cardinalidad y despliegue/DR):** *OpenTelemetry*/W3C *Trace Context*, eventos amplios, alertas *burn-rate* de SLOs, *bake times* y estrategias RPO/RTO.

## 4\. Esquema Base para Web o Documentación (Hito 4)

Cada módulo (`M01`–`M06`) se estructura en entidades desacopladas (`module_id`, `title`, `goal`, `axes` con `level_1`/`level_2`/`level_3`, `tradeoff_cards` y `challenges` de tipo `post-mortem` y `adr`) para renderizar tanto guías de estudio como autoevaluaciones o vistas web interactivas.
