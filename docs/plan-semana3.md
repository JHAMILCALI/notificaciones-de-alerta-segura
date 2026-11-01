# Plan de la semana 3 — Verificador PWA, offline seguro y auditoría a prueba de manipulación (GATE G3)

**Proyecto:** AlertaSegura · **Rama de integración:** `feat/semana-3` (sale de `feat/semana-2`, G2 aprobado)
**Equipo:** ATLAS (planifica, define contratos, revisa, integra y acepta) · SHIRO (backend) · MOTO (frontend y verificación)
**Referencia oficial:** propuesta, secciones 07.2, 07.3, 08, 09, 10 y 11 (semana 3: D11–D15).

Igual que en la semana 2, el plan no va por días sino por **fases con dependencias**. La semana termina cuando G3
queda aprobado.

---

## 1. Objetivo y criterio de cierre

Al terminar la semana 3:

- **El ciudadano verifica en su teléfono, sin iniciar sesión,** que cada alerta es auténtica, está vigente y no fue
  cancelada. La PWA (`/alertas`) hace todo el cálculo localmente con Web Crypto y muestra la evidencia de cada
  comprobación.
- **Sin conexión,** o con datos que ya no son frescos, la PWA muestra **NO COMPROBABLE** y nunca dice VIGENTE.
- **Cualquier manipulación de la auditoría queda al descubierto:** alterar una fila, insertar un registro falso o
  truncar la bitácora se detecta con un HMAC encadenado y un checkpoint guardado fuera de la base de datos.
- **Un proxy con una CA de laboratorio puede alterar las respuestas de la API, pero no engaña al verificador.**

### GATE G3: pruebas que deben quedar APROBADAS

| Prueba | Escenario | Resultado esperado |
| --- | --- | --- |
| **P04** | Firma válida hecha con una clave ajena o revocada | **NO CONFIABLE**, aunque la firma sea matemáticamente válida |
| **P05** | Se adelanta un reloj controlado hasta pasar `expira_en` | **VENCIDA**; la firma sigue siendo válida |
| **P06** | Cancelación válida / evento falsificado, con historial | **CANCELADA**; el evento falso se rechaza; historial visible en la PWA |
| **P06b** | Un proxy elimina la cancelación o reproduce un estado firmado anterior | Nunca VIGENTE con un estado vencido; se **mide** la ventana de replay (≤ 10 min) y se documenta como riesgo residual |
| **P08** | Se altera una fila o se inserta un registro falso en la auditoría | El verificador detecta el MAC inválido y señala la fila |
| **P08b** | Se trunca la bitácora | Se detecta comparando contra el checkpoint externo |
| **P10** | Se desconecta Internet con una alerta vista antes | **NO COMPROBABLE**; no se afirma vigencia |
| **P11** | Se interceptan y modifican respuestas de la API con un proxy y una CA de laboratorio | La firma se rechaza (**MANIPULADA**) y la clave de confianza no cambia |

**Regresión obligatoria:** G1 (P01, P02a, P02b, P09, P13) y G2 (P02c, P03, P06 backend, P07, P15, P16).

### Fuera de alcance (semana 4)

- **P12:** latencia de una verificación y de un lote de 500.
- **P14:** medición de la ventana de revocación y rotación.
- El reporte completo de P01 a P16.

En la semana 3 solo se garantiza que la PWA ya **persiste la versión máxima del manifiesto** que ha visto, que es la
base de P14.

---

## 2. Decisiones previas (E-1 a E-6)

ATLAS las aplica con esta recomendación. Si el autor prefiere otra opción, se cambia antes de que empiece la fase 1.

| # | Tema | Decisión | Por qué | Prioridad |
| --- | --- | --- | --- | --- |
| **E-1** | Raíz de confianza en la PWA | **Anclar en el bundle la clave pública raíz** del laboratorio: `apps/web/src/trust/root.public.jwk.json`, exportada con la CLI y versionada, porque es pública. Si alguien regenera la raíz, debe volver a exportarla | §07.2: «la PWA incluye la clave pública raíz de prueba». Si viniera de la API, un proxy podría sustituirla (P11) | **ALTA** |
| **E-2** | Orden de los estados | Se aplica la **precedencia de la sección 3**. Ante un fallo criptográfico gana MANIPULADA; ante un problema de confianza, NO CONFIABLE. Un resultado positivo (VIGENTE) solo aparece si **todo** está comprobado y fresco | Evita que un dato favorable oculte uno desfavorable | **ALTA** |
| **E-3** | Modo offline | **Service worker escrito a mano** (unas 40 líneas) que guarda **solo el shell** (HTML, JS, CSS e iconos). **Nunca** guarda `/api`. La última respuesta vista se guarda en `localStorage` para volver a verificarla sin conexión, lo que da NO COMPROBABLE por falta de frescura | §09 T9: «cachear solo shell». Sin dependencia nueva y con control total de lo que se guarda |  **ALTA** |
| **E-4** | HMAC y checkpoint de la auditoría | La clave `AUDIT_HMAC_KEY` vive solo en el `.env` de la API, nunca en la BD. Los checkpoints se guardan **fuera de la BD y del repositorio** (`~/.alertasegura-lab/audit-checkpoints/`, como la raíz). Las inserciones se serializan con `pg_advisory_xact_lock` | §07/§09 T7 y §14: «bloqueo de concurrencia en auditoría» |  **ALTA** |
| **E-5** | Registros de auditoría anteriores a la cadena | La cadena **empieza en la migración** con una fila génesis. Los registros anteriores quedan marcados como «sin cadena» y el verificador los informa aparte | Rellenar los MAC antiguos exigiría confiar en filas que nadie protegía. Más honesto declararlo | MEDIA |
| **E-6** | Proxy de P11 y P06b | **Proxy propio en Node** (`tests/security/tamper-proxy.mjs`) con TLS de la CA de laboratorio (`mkcert`, que ya se usa en S2-45). Tiene modos: alterar mensaje o fecha, borrar eventos, reproducir un estado anterior y alterar el manifiesto. Solo modifica `/api`; reemplazar la PWA está fuera de alcance (§02) | Reproducible sin instalar mitmproxy y cubre P11 y P06b con una sola herramienta | **ALTA** |

**Lo que queda pendiente de la semana 2 y se resuelve ahora:**
- **H-1:** `verifyManifest` debe rechazar un `issued_at` futuro, con 5 min de tolerancia. Prioridad MEDIA.
- **S2-47:** el recorrido en Chrome de publicar y cancelar. Prioridad MEDIA.
- **D-5:** la demostración de TLS con certificado se hace junto con P11. Prioridad MEDIA.

---

## 3. El verificador: estados y precedencia

`verifyAlerta()` es una **función pura** de `packages/verification`: recibe datos y devuelve un resultado, sin red ni
reloj propio (la hora entra como parámetro `ahora`). La PWA solo la invoca y muestra el resultado.

```text
entrada: { alerta, eventos[], estado, manifiesto, rootJwk, ahora, versionMinimaVista }
salida:  { estado: EstadoVerificacion, motivo, evidencia: Comprobacion[] }
```

Las comprobaciones se evalúan **en este orden** y el resultado es el de la **primera que decide**:

| # | Comprobación | Si falla → | Ejemplo |
| --- | --- | --- | --- |
| 1 | Manifiesto: firma de la raíz anclada, `version` ≥ la máxima vista, sin vencer y sin `issued_at` futuro | **NO COMPROBABLE** (sin una confianza establecida no se puede afirmar nada) | Manifiesto vencido o versión antigua (rollback) |
| 2 | Firma de la ALERTA, `hash_payload`, `key_id` y `tipo_doc` | **MANIPULADA** | P03 y P11: mensaje alterado por el proxy |
| 3 | La clave de la alerta está en el manifiesto y **no** está revocada, **y** el `emisor_id` de la alerta está en `emisores_autorizados` (§07.2, corrección B1) | **NO CONFIABLE** | P04: clave ajena o revocada; emisor no autorizado |
| 4 | Eventos: cada uno se verifica (firma, tipo, clave de confianza y `hash_alerta` = hash de la alerta). Los que fallan se **rechazan** y se muestran como rechazados | (los eventos rechazados no cambian el estado; quedan en la evidencia) | P06: evento falsificado |
| 5 | ¿Hay un EVENTO de cancelación válido, o un ESTADO válido que diga CANCELADA? | **CANCELADA** | P06 y P06b: aunque el proxy borre el evento, el estado firmado lo delata |
| 6 | `ahora ≥ expira_en` | **VENCIDA** | P05 |
| 7 | ESTADO: firma válida, misma `alerta_id`, `secuencia` coherente con los eventos y `ahora < expires_at` | **NO COMPROBABLE** | P10 sin conexión; P06b con un estado reproducido fuera de su vigencia |
| 8 | Todo lo anterior correcto y el ESTADO dice VIGENTE | **VIGENTE** | — |

`Comprobacion` = `{ id, ok, detalle }`. Es la «evidencia de verificación» que la PWA muestra en el detalle (§05 RF10–12).

---

## 4. Reparto, worktrees y flujo

| Agente | Responsable de | Carpetas | Worktree y rama |
| --- | --- | --- | --- |
| **ATLAS** | Decisiones, contratos de `shared`, revisión, fusión, aceptación G3 de caja negra, evidencias y documentación | `packages/shared`, `docs/`, `tests/security/` (excepto el proxy) | raíz · `feat/semana-3` |
| **SHIRO** (backend) | HMAC encadenado, checkpoint externo, verificador de auditoría, P08/P08b, proxy de manipulación, cabeceras de caché, apoyo de la API al verificador | `apps/api`, `packages/database`, `infra/`, `tests/security/tamper-proxy.mjs` | `.worktrees/shiro` · `s3/shiro` |
| **MOTO** (frontend) | `verifyAlerta` y H-1 en `verification`, la PWA `/alertas` (listado, detalle y evidencia), raíz anclada, versión mínima persistida, service worker y offline, recorrido en Chrome | `packages/verification`, `apps/web`, `tools/trust-cli`, `tests/fixtures/crypto/` | `.worktrees/moto` · `s3/moto` |

**Flujo** (igual que en la semana 2):
1. **Commits:** cada agente hace commits pequeños en su rama `s3/*`, sin push.
2. **Reporte:** avisa a ATLAS por SendMessage al terminar cada entrega.
3. **Fusión:** ATLAS revisa, repite las pruebas y fusiona en `feat/semana-3` con `--no-ff`.
4. **Sincronización:** los agentes traen los cambios con `git merge feat/semana-3`.

Los worktrees ya existen; solo cambian de rama. Las ramas `s2/*` se conservan.

---

## 5. Plan por fases

Prioridad: **ALTA** = necesaria para G3 o innegociable (§11) · **MEDIA** = la pide la propuesta o es deuda de la semana 2,
pero no bloquea G3 · **BAJA** = pulido; se recorta primero.

### Fase 0 — Decisiones y contratos (ATLAS)

| ID | Tarea | Prioridad | Aceptación |
| --- | --- | --- | --- |
| S3-00 | Rama `feat/semana-3`, worktrees en `s3/*` y aplicar E-1..E-6 | ALTA | Ramas creadas; decisiones registradas |
| S3-01 | Contratos en `shared`: `ESTADOS_VERIFICACION`, el tipo `Comprobacion` y los campos de cadena de la auditoría (`seq`, `mac`) en `AuditEntry` | ALTA | `shared` compila |
| S3-02 | `api-contract-semana3.md` y las fichas de SHIRO y MOTO | ALTA | Publicadas y enviadas |

### Fase 1 — Cimientos (en paralelo)

| ID | Tarea | Prioridad | Responsable | Depende de | Aceptación |
| --- | --- | --- | --- | --- | --- |
| S3-10 | `verifyAlerta()` con la precedencia de la sección 3 y su evidencia | ALTA | MOTO | S3-01 | Tests para los 6 estados y para cada fila de la tabla de precedencia; P13 y P16 siguen en verde |
| S3-11 | H-1: `verifyManifest` rechaza `issued_at` futuro (tolerancia de 5 min) | MEDIA | MOTO | — | Test nuevo |
| S3-12 | `trust-cli export-root-public` y la raíz anclada en `apps/web/src/trust/` (E-1) | ALTA | MOTO | — | El bundle contiene la JWK pública y ninguna `d` |
| S3-13 | Cadena HMAC en `AuditLog`: migración con `seq` (bigserial), `prevMac` y `mac`; fila génesis; inserción serializada con `pg_advisory_xact_lock`; MAC = HMAC-SHA256(`AUDIT_HMAC_KEY`, `prevMac` ‖ JCS de la fila) | ALTA | SHIRO | S3-01 | e2e: 50 inserciones concurrentes forman una cadena sin huecos ni bifurcaciones |
| S3-14 | Checkpoint externo: `pnpm audit:checkpoint` añade `{seq, mac, at}` a un JSONL fuera de la BD (E-4) | ALTA | SHIRO | S3-13 | El archivo se crea fuera del repo; nunca contiene la clave |
| S3-15 | Verificador `pnpm audit:verify`: recorre la cadena, contrasta con los checkpoints e informa la primera fila rota, los huecos, el truncamiento y los registros sin cadena (E-5) | ALTA | SHIRO | S3-13, S3-14 | Sale con código ≠ 0 si detecta algo; prueba con una cadena intacta → OK |

### Fase 2 — PWA ciudadana y herramientas de ataque

| ID | Tarea | Prioridad | Responsable | Depende de | Aceptación |
| --- | --- | --- | --- | --- | --- |
| S3-20 | `/alertas`: listado público con el estado verificado de cada alerta (color por nivel y por estado), en `America/La_Paz` | ALTA | MOTO | S3-10, S3-12 | Tests de la web; se ve bien a 360 px |
| S3-21 | `/alertas/:id`: detalle con historial de eventos (incluidos los rechazados) y **panel de evidencia** (cada comprobación de la sección 3 con ✅ o ❌ y su detalle) | ALTA | MOTO | S3-20 | Tests de la web |
| S3-22 | Versión máxima del manifiesto vista, persistida en `localStorage`; una versión inferior da NO COMPROBABLE (rollback) | ALTA | MOTO | S3-10 | Test con v2 vista y luego v1 → rechazada |
| S3-23 | Service worker solo del shell (E-3) y la última respuesta guardada para reverificar sin conexión | ALTA | MOTO | S3-20 | Sin red, la PWA carga y muestra NO COMPROBABLE; `/api` nunca está en la caché |
| S3-24 | `Cache-Control: no-store` en `/alerts` y `/trust/manifest` (comprobar y documentar) | ALTA | SHIRO | — | Prueba e2e de las cabeceras |
| S3-25 | `tamper-proxy.mjs` con TLS de mkcert y los modos `alterar-mensaje`, `alterar-fecha`, `borrar-eventos`, `estado-antiguo` (reproduce uno guardado) y `alterar-manifiesto` (E-6) | ALTA | SHIRO | — | Cada modo modifica solo `/api`; `--help` documenta los modos |
| S3-26 | Comando de laboratorio para preparar P04: emitir con `trust-cli` un manifiesto que revoca la clave activa y otro con una clave ajena | ALTA | MOTO | S3-12 | Guía de pasos y vectores en `tests/fixtures/crypto/p04-*` |

### Fase 3 — Pruebas del GATE G3

| ID | Prueba | Prioridad | Responsable | Cómo |
| --- | --- | --- | --- | --- |
| S3-30 | **P04** | ALTA | MOTO + ATLAS | Unitaria con vectores (clave ajena y revocada) + navegador con el manifiesto de revocación |
| S3-31 | **P05** | ALTA | MOTO + ATLAS | Unitaria con `ahora` controlado + navegador con `page.clock` de Playwright adelantado más allá de `expira_en` |
| S3-32 | **P06** (PWA) | ALTA | MOTO + ATLAS | Alerta cancelada → CANCELADA con el historial visible; evento falsificado → listado como rechazado |
| S3-33 | **P06b** | ALTA | ATLAS + SHIRO | Proxy `borrar-eventos` (el estado CANCELADA lo delata) y `estado-antiguo`: dentro de los 10 min se **mide** cuánto dura el replay; después → NO COMPROBABLE |
| S3-34 | **P08** | ALTA | SHIRO | Con el rol propietario y el trigger desactivado se altera una fila y se inserta una falsa → `audit:verify` las señala |
| S3-35 | **P08b** | ALTA | SHIRO | Se truncan las últimas filas → `audit:verify` lo detecta contra el checkpoint |
| S3-36 | **P10** | ALTA | MOTO + ATLAS | Chrome con `context.setOffline(true)` sobre una alerta vista → NO COMPROBABLE |
| S3-37 | **P11** | ALTA | ATLAS + SHIRO | Navegador a través del proxy (`alterar-mensaje`, `alterar-manifiesto`) → MANIPULADA o NO COMPROBABLE; la raíz del bundle no cambia |
| S3-38 | Regresión G1 + G2 | ALTA | ATLAS | Los scripts de aceptación existentes |

### Fase 4 — Cierre (ATLAS)

| ID | Tarea | Prioridad | Responsable |
| --- | --- | --- | --- |
| S3-40 | Revisión de seguridad del diff de la semana 3 (verificador, service worker, cadena HMAC, proxy) | ALTA | ATLAS |
| S3-41 | Evidencias en `docs/evidence/g3/` y `semana3-cumplimiento.md` | ALTA | ATLAS |
| S3-42 | Matriz T1–T11: T2, T4, T5, T7, T9 y T11 según los resultados | ALTA | ATLAS |
| S3-43 | Recorrido en Chrome: publicar, cancelar y verificar (deuda S2-47), con capturas de los 6 estados | MEDIA | MOTO + ATLAS |
| S3-44 | Demostración de TLS con certificado de mkcert (deuda D-5), junto con P11 | MEDIA | SHIRO + ATLAS |
| S3-45 | Documentación: verificador, offline, cadena de auditoría y guía del proxy; diagramas actualizados | MEDIA | ATLAS |
| S3-46 | Manifiesto web app (`manifest.webmanifest` con iconos) para que la PWA se pueda instalar | BAJA | MOTO |
| S3-47 | Filtros del listado por departamento y nivel | BAJA | MOTO |
| S3-48 | Renovación del manifiesto para demostraciones (`pnpm trust:renew`, que emite la versión N+1 por 24 h) | BAJA | MOTO |

---

## 6. Orden y dependencias

```mermaid
flowchart TD
    F0["Fase 0 · ATLAS<br/>E-1..E-6 · contratos · fichas"] --> S10 & S12 & S13 & S24 & S25
    subgraph MOTO["MOTO · frontend y verificación"]
        S10["S3-10 verifyAlerta"] --> S20["S3-20 listado /alertas"] --> S21["S3-21 detalle + evidencia"]
        S12["S3-12 raíz anclada"] --> S20
        S10 --> S22["S3-22 versión mínima"]
        S20 --> S23["S3-23 service worker offline"]
        S12 --> S26["S3-26 manifiestos P04"]
    end
    subgraph SHIRO["SHIRO · backend"]
        S13["S3-13 cadena HMAC"] --> S14["S3-14 checkpoint"] --> S15["S3-15 audit:verify"]
        S24["S3-24 no-store"]
        S25["S3-25 tamper-proxy"]
    end
    S21 & S22 & S23 & S26 --> PWA["P04 · P05 · P06 · P10"]
    S15 --> AUD["P08 · P08b"]
    S25 & S21 --> PRX["P06b · P11"]
    PWA & AUD & PRX --> F4["Fase 4 · revisión · evidencias · matriz"]
```

**Camino crítico:** `verifyAlerta` → listado y detalle → service worker → pruebas en el navegador. La cadena HMAC y el
proxy avanzan en paralelo.

---

## 7. Política de recortes

1. **Se recorta primero:** S3-46, S3-47 y S3-48.
2. **Después:** S3-45 se reduce a lo mínimo, S3-44 pasa a la semana 4 y S3-43 queda con capturas solo de los estados.
3. **Nunca se recorta:** `verifyAlerta` con su precedencia, la raíz anclada, la versión mínima, el «solo shell» del
   offline, la cadena HMAC con checkpoint ni ninguna prueba de G3.
4. **Si el replay de P06b no se puede cerrar,** se documenta la ventana medida como riesgo residual; la propuesta ya lo
   prevé en §07.3 y §13.

## 8. Riesgos

| Riesgo | Mitigación |
| --- | --- |
| El manifiesto de demostración caduca cada 24 h y todo pasa a NO COMPROBABLE | Renovarlo antes de cada prueba (S3-48, o `issue-manifest` a mano) y decirlo en la guía |
| El service worker guarda datos de `/api` por error | Lista blanca de rutas del shell; prueba que inspecciona `caches` |
| Cadena HMAC con inserciones concurrentes | `pg_advisory_xact_lock` + prueba de 50 inserciones concurrentes |
| Diferencias de reloj del dispositivo | Fuera de alcance (§02); se documenta |
| Poca memoria con Docker, API, web, firmante y proxy a la vez | Pruebas por bloques; el navegador solo cuando hace falta |
