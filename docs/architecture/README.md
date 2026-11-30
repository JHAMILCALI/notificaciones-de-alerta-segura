# Arquitectura

AlertaSegura es un monorepo pnpm sin el modo monorepo propio de NestJS. React y NestJS son proyectos independientes y
reutilizan paquetes con dependencias `workspace:*`. Diagramas: [arquitectura en Excalidraw](../diagramas/alertasegura-arquitectura.excalidraw)
y [diagramas de comportamiento](../diagramas-comportamiento.md).

## Componentes (tras la semana 3)

```text
 Navegador (ciudadano / personal)
 └─ apps/web  React 19 + Vite 8 (PWA) ─── /api (proxy Vite, mismo origen) ───┐
      ├─ /alertas, /alertas/:id   verificación local con verifyAlerta         │
      ├─ src/trust/root.public.jwk.json   raíz de confianza ANCLADA            │
      ├─ public/sw.js   service worker: solo el shell, nunca /api             │
      └─ packages/verification  JCS + ECDSA P-256 con Web Crypto              │
                                                                              ▼
                                     apps/api  NestJS 11 (/api/v1) · usuario 10002 en Docker
                                     ├─ auth      login, logout, sesiones, CSRF
                                     ├─ users     listado (ADMIN)
                                     ├─ drafts    borradores de Bolivia + propiedad
                                     ├─ alerts    publicar, cancelar, estado firmado, lecturas públicas
                                     ├─ signer    cliente HTTP del firmante (socket Unix / named pipe)
                                     ├─ trust     sirve el manifiesto, inventario de claves
                                     ├─ audit     cadena HMAC append-only
                                     └─ health
                                         │ Prisma 7 + adapter-pg, rol alertasegura_app
                                         ▼
                                     PostgreSQL 17 (Docker, infra/compose.yml)

 apps/signer      proceso aislado (usuario 10001), único que lee la clave privada; valida, canonicaliza y firma
 tools/trust-cli  CLI offline: init-root, keygen-signer, issue-manifest, revoke, rotate, export-root-public, renew
 packages/shared  contratos Zod, catálogo de Bolivia, documentos firmados, estados de verificación (ESM + CJS)
 packages/database  esquema, migraciones, roles SQL, seed, cadena de auditoría, audit:checkpoint/verify, lab issuer:add
```

## Flujo principal

1. **Petición:** `apps/web` consume la API con rutas relativas `/api/v1`. En desarrollo Vite hace de proxy, así que no
   hay CORS.
2. **Controles:** la API aplica, en este orden, rate limiting, autenticación, CSRF, validación, RBAC, propiedad y cuota.
3. **Publicar:** la API pide al firmante las firmas de la ALERTA y del ESTADO **fuera** de la transacción. Después
   inserta en **una sola transacción** la alerta, el estado, la auditoría y el cambio del borrador.
4. **Cancelar:** se hace con un EVENTO firmado que contiene el `hash_alerta`, más un ESTADO nuevo.
5. **Verificar:** el ciudadano abre `/alertas`. La PWA descarga los sobres firmados y el manifiesto, y `verifyAlerta`
   decide el estado **en el navegador**, contra la raíz anclada. La API nunca dice qué estado tiene una alerta.
6. **Auditar:** cada evento de seguridad se encadena con HMAC y `pnpm audit:verify` detecta cualquier manipulación.

## Límites de confianza

| Límite | Qué lo protege |
| --- | --- |
| Navegador ↔ API | Cookies HttpOnly + SameSite=Strict, CSRF, `no-store` sin ETag. La PWA verifica todo lo que recibe |
| API ↔ firmante | Socket local con permisos 0660; el firmante solo firma `ALERTA`, `EVENTO` y `ESTADO` con esquemas estrictos. La API no puede leer la clave (P15) |
| API ↔ PostgreSQL | Rol `alertasegura_app` sin UPDATE, DELETE ni TRUNCATE sobre lo publicado y la auditoría (P07), más triggers |
| Laboratorio ↔ todo | La raíz privada está fuera del repositorio y de la API; solo el manifiesto firmado llega a la API |
| Red (proxy) ↔ PWA | Firmas sobre bytes JCS, raíz en el bundle, versión mínima del manifiesto y ESTADO fresco de 10 min como máximo (P11, P06b) |

## Decisiones

| Semana | Decisión | Motivo |
| --- | --- | --- |
| 1 | Sesiones en servidor con token opaco en cookie HttpOnly (no JWT) | Revocación inmediata en el logout; en la BD solo se guarda su SHA-256 |
| 1 | `SameSite=Strict` + CSRF *signed double-submit* + comprobación de `Origin` | Defensa en profundidad |
| 1 | Autenticación antes que CSRF | Un anónimo siempre recibe 401 (P02a) |
| 1 | ADMIN sin permiso de publicación | Separación de funciones |
| 1 | Contratos Zod en `packages/shared`, en ESM y CJS | Un único esquema para la API (CJS/Jest) y la PWA (ESM) |
| 1 | Argon2id m=19456 KiB, t=2, p=1 | Mínimo recomendado por OWASP |
| 1 | Firma P1363 (`r‖s`) en base64url sobre JCS (RFC 8785) | Formato nativo de Web Crypto |
| 2 | Firmante aislado en otro proceso, con otro usuario y socket local (D6) | La API comprometida no puede leer la clave (P15) |
| 2 | `BORRADOR` mutable separado de `ALERTA_PUBLICADA` inmutable, con bytes canónicos en `bytea` | §08 y C1/C2: no se reconstruye lo firmado (P03, P07) |
| 2 | Campos oficiales adaptados a Bolivia (D-4) y alta de emisores por comando de laboratorio (D-1) | Lo que se firma no se puede cambiar después; el ADMIN no se autoasigna emisores |
| 2 | Manifiesto firmado por una raíz offline como única fuente de confianza | §07.2; la tabla de claves es solo un inventario |
| 3 | Raíz pública anclada en el bundle (E-1) | Un proxy no puede sustituirla (P11) |
| 3 | `verifyAlerta` puro con precedencia fija de 6 estados (E-2) | Nunca VIGENTE sin un ESTADO fresco y verificado |
| 3 | Service worker escrito a mano, solo para el shell (E-3) | Sin datos obsoletos (T9, P10) y sin dependencias |
| 3 | Cadena HMAC con `pg_advisory_xact_lock` y checkpoint fuera de la BD (E-4) | P08/P08b; la clave nunca está en la base |
| 3 | Proxy de manipulación propio en Node (E-6) | P11 y P06b reproducibles sin herramientas externas |

**Contratos:** [S1](../coordination/api-contract.md) · [S2](../coordination/api-contract-semana2.md) ·
[S3](../coordination/api-contract-semana3.md).
**Más documentación:** [modelo de datos](../database/README.md) · [amenazas](../threat-model/README.md).
