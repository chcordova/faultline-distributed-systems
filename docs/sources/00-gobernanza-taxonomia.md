# Gobernanza, Auditoría y Taxonomía Maestra — Syllabus Booster (Arquitectura de Sistemas Distribuidos)

Este documento consolida los lineamientos editoriales y de auditoría del **Hito 1** para el cuaderno _Syllabus Booster: Arquitectura de Sistemas Distribuidos_. Conserva intactas las tres investigaciones originales y establece la regla de verdad para construir el syllabus, la matriz de dominio (Niveles 1–3), las tarjetas de trade-offs, los retos de validación y una eventual web.

## 1\. Jerarquía de fuentes y estatus de estándares

- **Fuentes primarias obligatorias:** Toda referencia canónica debe respaldarse en fuentes primarias (RFCs vigentes, papers académicos revisados por pares, libros canónicos con capítulo/sección y blogs o reportes oficiales de ingeniería a hiperescala). Se excluyen blogs genéricos, tutoriales introductorios, resúmenes o agregadores como cita principal.
- **Distinción entre estándares vigentes y borradores IETF:**
  - Especificaciones publicadas y vigentes (por ejemplo, **RFC 9700** sobre seguridad en OAuth 2.0, **RFC 10008** sobre el método HTTP QUERY y **RFC 9562** sobre UUIDs incluyendo UUIDv7) se tratan como referencia normativa vigente.
  - Borradores activos o en evolución (por ejemplo, **OAuth 2.1** como `draft-ietf-oauth-v2-1` y la cabecera **Idempotency-Key** como `draft-ietf-httpapi-idempotency-key-header-09`) se etiquetan explícitamente como _Internet-Draft en evolución_, sin presentarlos como RFCs cerrados.

## 2\. Trazabilidad estricta de incidentes y post-mortems

- Todo incidente o post-mortem utilizado como caso de estudio o reto de evaluación debe contar con fuente oficial verificable o análisis empírico directo (como reportes de Jepsen o post-mortems oficiales de ingeniería).
- Cuando una fuente histórica no fue extraída directamente en la investigación (por ejemplo, el reporte de Jepsen de 2014 sobre RabbitMQ), se usa únicamente como contexto de evolución documental (como la transición hacia _Quorum Queues_ con Raft), nunca como post-mortem principal.
- Se verificará que cada incidente citado tenga fecha y causa raíz técnica coherente con la evidencia recuperada.

## 3\. Asignación única de incidentes por módulo (cero repetición)

Para evitar redundancias entre módulos en el syllabus y en la web, cada incidente se asigna a un módulo principal:

- **Módulo 1 (Contratos, Red y Seguridad):** Meta BGP/DNS (octubre 2021), AWS US-EAST-1 DNS/DynamoDB (octubre 2025), Google Cloud Service Control (junio 2025) y fallos por expiración de certificados TLS.
- **Módulo 2 (Persistencia y Concurrencia):** GitHub _connection pool_ / _slow lookup_ (octubre 2026), Slack 2-22-22 _scatter queries_ en Vitess (febrero 2022) y patologías MVCC/autovacuum.
- **Módulo 3 (Caché y Performance):** Meta _cache stampede_ de configuración (septiembre 2010), Fastly configuración de cliente/caché (junio 2021) y Steam fuga de caché privada (diciembre 2015).
- **Módulo 4 (Sistemas Distribuidos, Teoría y Mensajería):** GitHub partición de 43 segundos y _split-brain_ tras failover Raft (octubre 2018), fallos asociados a _clock skew_ / _leap seconds_ y análisis de particiones/consenso en brokers y logs (Jepsen).
- **Módulo 5 (Arquitectura y Consistencia en Flujos Distribuidos):** Escritores obsoletos sin _fencing tokens_ y Hex Technologies retención ilimitada de WAL en CDC lógico (noviembre 2022).
- **Módulo 6 (Resiliencia, Observabilidad y Producción):** AWS Kinesis agotamiento de hilos y aislamiento celular (noviembre 2020), Cloudflare archivo malformado _fail-closed_ (noviembre 2025) y caídas por _retry storms_ o despliegues sin _graceful shutdown_.

## 4\. Frontera de temas transversales (sin solapamientos)

- **Idempotencia:**
  - _Módulo 1:_ Contrato HTTP (`Idempotency-Key`, _fingerprinting_ de payload, bloqueo de concurrencia en vuelo, respuestas cacheadas y retención).
  - _Módulo 4:_ Garantías del broker y log distribuido (Kafka _idempotent producer_ y transacciones vs. _at-least-once_ y límites del _exactly-once_).
  - _Módulo 5:_ Idempotencia _end-to-end_ de negocio, _End-to-End Arguments_, _Transactional Outbox_ \+ CDC y consumidores idempotentes.
- **Retries, Backoff, Jitter y Load Shedding:**
  - _Módulo 1:_ Protección de borde/API y uso básico en clientes HTTP.
  - _Módulo 6:_ Ingeniería de resiliencia a escala (amplificación multiplicativa en cadenas, _Full/Equal/Decorrelated Jitter_, _retry budgets_, _load shedding_, _bulkheads_, _backpressure_ y _fallos metaestables_).
- **Escalabilidad y teoría de colas/concurrencia:**
  - _Módulo 2:_ Ley de Little y Universal Scalability Law (USL) aplicadas al dimensionamiento de _connection pools_ y contención en bases de datos.
  - _Módulo 4:_ Ley de Amdahl, USL, balanceo de carga (L4/L7, _Power of Two Choices_, _Consistent Hashing_), modelos de consistencia, consenso y relojes.

## 5\. Trazabilidad de métricas de producción

- Las cifras o mejoras reportadas en casos de ingeniería a escala (latencia, ahorro de almacenamiento, RPS o reducción de incidentes) se presentan siempre contextualizadas en la carga y arquitectura de origen, nunca como garantías automáticas sin perfilado previo en el sistema propio.
