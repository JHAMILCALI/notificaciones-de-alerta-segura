# Contrato — Semana 3 (cambios sobre las semanas 1 y 2)

Complementa a [`api-contract.md`](api-contract.md) y [`api-contract-semana2.md`](api-contract-semana2.md).
Tipos: `packages/shared/src` (solo ATLAS los edita). Plan: [`../plan-semana3.md`](../plan-semana3.md).

## Contratos nuevos en `shared`

| Archivo | Contenido |
| --- | --- |
| `constants/verificacion.ts` | `ESTADOS_VERIFICACION` (VIGENTE, VENCIDA, CANCELADA, MANIPULADA, NO_CONFIABLE, NO_COMPROBABLE), `COMPROBACIONES` en orden de evaluación, `Comprobacion`, `ResultadoVerificacion` y `TOLERANCIA_RELOJ_SEGUNDOS` (300) |
| `schemas/audit.ts` | `AuditEntry` incluye ahora `seq` (texto con dígitos, o null) y `mac` (hex de 64 caracteres, o null) |

## API

| Cambio | Detalle |
| --- | --- |
| `GET /audit` | Devuelve `seq` y `mac` en cada entrada; null en los registros anteriores a la fila génesis |
| Caché | `Cache-Control: no-store` en **todas** las respuestas de `/api`, en particular `/alerts`, `/alerts/:id` y `/trust/manifest` (T9). Se comprueba con e2e |
| Sin endpoints nuevos | La PWA usa los de la semana 2. El verificador nunca consulta a la API qué estado tiene una alerta: lo calcula localmente |

## Cadena HMAC de la auditoría (SHIRO)

- **Columnas nuevas en `AuditLog`:** `seq BIGSERIAL UNIQUE`, `prevMac TEXT` y `mac TEXT`.
- **Fila génesis:** la migración inserta una con `action = 'AUDIT_CHAIN_GENESIS'` y `prevMac = 64 ceros`.
- **Cálculo del MAC:** `mac = HMAC-SHA256(AUDIT_HMAC_KEY, prevMac ‖ JCS({seq, occurredAt, action, outcome, actorId,
  targetType, targetId, ip, userAgent, metadata}))`, en hex. Para el JCS se usa el `canonicalize` de `@alertasegura/verification`.
- **Inserción:** dentro de una transacción con `pg_advisory_xact_lock(<constante>)`, se lee el último `mac` y se inserta.
  El rol app sigue teniendo solo `INSERT, SELECT` (más `USAGE` en la secuencia).
- **`AUDIT_HMAC_KEY`:** al menos 32 bytes aleatorios, solo en el `.env` y nunca en la BD. La API no arranca sin ella ni
  con un valor de ejemplo.
- **`pnpm audit:checkpoint`:** añade `{"seq":"…","mac":"…","at":"…"}` a `AUDIT_CHECKPOINT_FILE` (por defecto
  `~/.alertasegura-lab/audit-checkpoints/<base>.jsonl`, fuera de la BD y del repositorio).
- **`pnpm audit:verify`:** recalcula la cadena completa y contrasta cada checkpoint. Imprime un informe y sale con
  código 0 si está intacta o 1 si encuentra algo. Detecta:
  - un `mac` que no coincide (fila alterada o insertada sin la clave);
  - huecos en `seq`;
  - una cadena más corta que el último checkpoint o un `mac` del checkpoint que no coincide (truncamiento);
  - registros sin cadena, que informa aparte.

## Proxy de manipulación (SHIRO, para P06b y P11)

`node tests/security/tamper-proxy.mjs --mode <modo> --listen 8443 --target http://localhost:3000` con TLS de mkcert
(`--cert`, `--key`). Solo modifica las respuestas JSON de `/api/v1/…`; el resto pasa intacto.

| Modo | Efecto |
| --- | --- |
| `pasar` | No modifica nada (control) |
| `alterar-mensaje` | Cambia `mensaje` dentro de `payload_canonico` de las alertas, sin volver a firmar |
| `alterar-fecha` | Cambia `expira_en` dentro del payload |
| `borrar-eventos` | Vacía `eventos` |
| `estado-antiguo` | Guarda el primer ESTADO de cada alerta y lo devuelve en las respuestas siguientes (replay) |
| `alterar-manifiesto` | Añade una clave ajena a `claves` del manifiesto, sin volver a firmar |

Cada modificación se registra en stdout con hora y ruta (evidencia).

## PWA (MOTO)

| Ruta | Contenido |
| --- | --- |
| `/alertas` | Listado público con el estado verificado de cada alerta |
| `/alertas/:id` | Detalle, historial de eventos (incluidos los rechazados) y panel de evidencia |

- **Raíz anclada:** `apps/web/src/trust/root.public.jwk.json`.
- **Versión máxima del manifiesto:** se persiste en `localStorage` bajo la clave `as_manifest_version_max`.
- **Última respuesta vista:** `localStorage` bajo `as_last_alerts`. Solo contiene sobres firmados; nunca la sesión ni el CSRF.
- **Service worker:** solo guarda el shell (lista blanca de rutas). Las peticiones a `/api` van siempre a la red y, si
  falla, la PWA vuelve a verificar la última respuesta guardada.
