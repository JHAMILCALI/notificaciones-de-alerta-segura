# Ficha de SHIRO — Semana 3 (backend)

**Worktree:** `C:\2026-2\Tecnico superior\alertasegura\.worktrees\shiro` · **Rama:** `s3/shiro` (sale de `feat/semana-3`)
**BD local:** `alertasegura_shiro` · **API:** puerto 3100
**Contratos:** [`api-contract-semana3.md`](api-contract-semana3.md) y `packages/shared/src` (solo ATLAS los edita)
**Plan:** [`../plan-semana3.md`](../plan-semana3.md)

## Tus carpetas

`apps/api`, `packages/database`, `infra/` y `tests/security/tamper-proxy.mjs`. No edites `packages/shared`,
`packages/verification`, `apps/web`, `apps/signer` ni `tools/trust-cli`.

## Antes de empezar

```bash
git merge feat/semana-3 && pnpm install && pnpm build:packages
```

`AuditEntry` exige ahora `seq` y `mac`, así que la API no compilará hasta que los devuelvas en `GET /audit` (entrega 1).

## Entregas, en este orden

### Entrega 1 · Cadena HMAC (ALTA)

| ID | Tarea | Aceptación |
| --- | --- | --- |
| S3-13 | Migración de `AuditLog` (`seq`, `prevMac`, `mac`) + fila génesis; `AuditService.record` encadena dentro de una transacción con `pg_advisory_xact_lock`; validación de `AUDIT_HMAC_KEY` en `env.ts`; `.env.example` actualizado; `db:roles` concede `USAGE` en la secuencia; `GET /audit` devuelve `seq` y `mac` | e2e: 50 inserciones concurrentes forman una cadena sin huecos ni bifurcaciones, y cada `mac` se puede recalcular. Todas las e2e anteriores en verde |

### Entrega 2 · Checkpoint y verificador (ALTA)

| ID | Tarea | Aceptación |
| --- | --- | --- |
| S3-14 | `pnpm audit:checkpoint`, con el archivo fuera de la BD y del repositorio | Test: añade una línea por ejecución; nunca escribe la clave |
| S3-15 | `pnpm audit:verify` con el informe y los códigos de salida del contrato | Tests: cadena intacta → 0; fila alterada, fila insertada, hueco y truncamiento → 1, señalando dónde |
| S3-34 | **P08:** script de evidencia que, con el rol propietario y `ALTER TABLE … DISABLE TRIGGER`, altera una fila e inserta otra falsa; luego ejecuta `audit:verify` y restaura el trigger. **Solo** en una base de prueba desechable | Evidencia JSON con la salida del verificador señalando las 2 filas |
| S3-35 | **P08b:** igual, pero borrando las últimas N filas tras un checkpoint | El verificador detecta el truncamiento contra el checkpoint |

### Entrega 3 · Apoyo al verificador y proxy (ALTA)

| ID | Tarea | Aceptación |
| --- | --- | --- |
| S3-24 | `Cache-Control: no-store` en todo `/api` | e2e de las cabeceras en `/alerts`, `/alerts/:id` y `/trust/manifest` |
| S3-25 | `tests/security/tamper-proxy.mjs` con los 6 modos del contrato y TLS de mkcert. Solo usa la biblioteca estándar de Node; el proxy no lleva dependencias nuevas | Una prueba por modo (por ejemplo, un test de Node con la API real o con un servidor falso); `--help` |

### Entrega 4 · MEDIA (con G3 encaminado)

| ID | Tarea | Prioridad |
| --- | --- | --- |
| S3-44 | Demostración de TLS con el certificado de mkcert (API detrás de HTTPS y cookies `Secure` y `__Host-`) junto con P11 | MEDIA |

## Reglas

1. **Commits pequeños** en `s3/shiro`, terminados con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Sin push,
   sin cambiar de rama, sin fusionar.
2. **Nada falso:** no marques nada como aprobado sin ejecutarlo y no desactives pruebas ni reglas.
3. **Las pruebas destructivas de P08 y P08b** se ejecutan **solo** en bases desechables, nunca en `alertasegura` ni en
   la de otro agente.
4. **Ni secretos ni claves** en el repositorio ni en las evidencias. Revisa que `AUDIT_HMAC_KEY` no aparezca en ningún
   archivo versionado ni en los logs.
5. **Al terminar cada entrega**, envía a ATLAS por SendMessage: commits, comandos ejecutados con su resultado, decisiones
   y temas abiertos. Después sigue con la siguiente entrega sin esperar, salvo que algo te bloquee.
