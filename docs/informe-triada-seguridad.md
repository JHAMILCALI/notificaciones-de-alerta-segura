# Informe: La Tríada de la Seguridad (CIA) en AlertaSegura

**Proyecto:** AlertaSegura, sistema de alertas oficiales con verificación local de firmas digitales.
**Alcance:** lo construido y medido en las Semanas 1 a 4 (GATE G4 cerrado como *aprobado con límites* en `feat/semana-4`) y los cambios posteriores ya presentes en `main`.
**Fuentes:** [`docs/threat-model/README.md`](threat-model/README.md), [`docs/evidence/g4/mapa-p01-p16.md`](evidence/g4/mapa-p01-p16.md), [`docs/evidence/semana4-cumplimiento.md`](evidence/semana4-cumplimiento.md), [`docs/memoria/memoria-borrador.md`](memoria/memoria-borrador.md) y el código de `apps/`, `packages/` e `infra/`.

Este informe no introduce pruebas nuevas. Cada afirmación remite a evidencia ya guardada en el repositorio o al código que la implementa. Lo que no está medido se dice como tal (sección 7).

---

## 1. Resumen ejecutivo

La tríada de la seguridad (Confidencialidad, Integridad y Disponibilidad) no pesa lo mismo en este sistema. AlertaSegura publica avisos **públicos** a ciudadanos anónimos, así que el valor central está en la **integridad y la autenticidad**: que una alerta falsa o alterada nunca se muestre como vigente. La confidencialidad protege lo que no es público (cuentas, sesiones, claves y auditoría). La disponibilidad se diseñó con una regla explícita: **ante la duda, el sistema falla cerrado** y muestra NO COMPROBABLE en lugar de afirmar algo que no puede probar.

| Pilar | Qué protege aquí | Mecanismo principal | Estado |
| --- | --- | --- | --- |
| **Confidencialidad** | Credenciales, sesiones, claves privadas, borradores y bitácora | Argon2id, sesiones opacas con hash, cookies `HttpOnly`/`SameSite=Strict`/`__Host-`, RBAC, clave del firmante aislada y raíz offline | Controles probados (P01, P15); límites en la sección 5 |
| **Integridad** | Que lo que el ciudadano lee es lo que el emisor firmó | ECDSA P-256 sobre bytes JCS (RFC 8785), verificación local, manifiesto de confianza versionado, BD sin UPDATE/DELETE, auditoría HMAC encadenada | **Mitigado** en las siete amenazas altas, T3 y T11 con ventana medida |
| **Disponibilidad** | Que el ciudadano pueda consultar y verificar, y que no se abuse del servicio | Rate limit, cuotas, PWA con copia local, estado firmado con frescura de 10 min, `/health` | Meta P12 cumplida en Chrome con poco margen; sin alta disponibilidad (nodo único) |

**Conclusión:** la integridad es el pilar más fuerte y mejor evidenciado. La confidencialidad está bien resuelta para un prototipo de laboratorio. La disponibilidad es la más acotada: se decidió conscientemente sacrificarla antes que la integridad (fallo cerrado) y no hay redundancia.

---

## 2. Qué significa cada pilar en este proyecto

| Pilar | Definición general | Traducción a AlertaSegura |
| --- | --- | --- |
| Confidencialidad | Solo accede a la información quien está autorizado | Las alertas publicadas son públicas por diseño. Es confidencial lo demás: contraseñas, tokens de sesión, claves privadas (firmante y raíz), borradores no publicados, datos de personal y bitácora |
| Integridad | La información no se altera sin que se detecte | Cualquier cambio de mensaje, fecha, severidad o departamento, en la API, la BD o un proxy, debe invalidar la firma. Tampoco se puede falsear una cancelación ni borrar auditoría sin que se note |
| Disponibilidad | La información y el servicio están accesibles cuando se necesitan | El ciudadano consulta sin cuenta y verifica en su navegador. Se limita el abuso. Se acepta degradar a NO COMPROBABLE antes que mostrar un dato sin frescura |

---

## 3. Confidencialidad

### 3.1 Controles implementados

| Qué se protege | Control | Dónde está | Evidencia |
| --- | --- | --- | --- |
| Contraseñas | Hash **Argon2id** (memoria 19 456 KiB, 2 iteraciones). La API nunca devuelve `passwordHash` | `packages/database/src/password.ts`, `password.service.spec.ts` | P01: ausencia de `passwordHash` en respuestas |
| Enumeración de cuentas | El login verifica siempre contra un hash señuelo para igualar tiempos. El registro devuelve la misma respuesta si el correo ya existe | `password.service.ts`, `auth.service.ts` (`register`) | Pruebas unitarias; límite en la sección 5 |
| Sesiones | Token aleatorio de 32 bytes. En BD solo se guarda su **SHA-256**. Caducidad por inactividad de 30 min y absoluta de 8 h. Purga periódica | `session.service.ts`, `config/env.ts` | P01: invalidación de sesión al cerrar |
| Cookies | `HttpOnly`, `SameSite=Strict`, `Path=/`, sin `Domain`, y prefijo `__Host-` con `Secure` bajo HTTPS | `common/http/cookies.ts` | P01 (18/18); S3-44 y S4-42 (HSTS, `__Host-`) |
| CSRF | Token CSRF firmado más comprobación de `Origin` en métodos no seguros | `csrf.guard.ts` | P02b: validación estricta de CSRF y Origin |
| Cabeceras de la API | CSP `default-src 'none'`, `frame-ancestors 'none'`, `Cache-Control: no-store`, sin ETag, sin `x-powered-by`, sin CORS | `app.setup.ts` | P10: respuestas `no-store` y sin ETag |
| Control de acceso | RBAC único aplicado en la API. El frontend solo oculta elementos y no es un control de seguridad | `packages/shared/src/constants/roles.ts`, `permissions.guard.ts` | P01, P02a, P02b: 401 anónimo, 403 ADMIN y AUDITOR al publicar |
| Aislamiento horizontal | Publicar y cancelar exigen ser propietario (`emisor_id`) | `alert-ownership.guard.ts` | P02c (6/6): emisor B recibe 403 y se audita `CANCEL_DENIED` |
| Clave del firmante | Proceso y contenedor aparte: usuario 10001, `read_only`, `cap_drop: ALL`, red interna y socket 0660. La API (usuario 10002) no puede leerla | `infra/compose.yml`, `infra/scripts/p15-api-isolation.sh` | **P15 aprobada** en la repetición del 2026-11-15: A1 a A3, B (`EACCES`) y C (`LEIDA`) PASS |
| Clave raíz | Solo offline, fuera del repositorio y de los contenedores (`~/.alertasegura-lab/root`). Solo firma manifiestos | `tools/trust-cli` | Documentado en memoria §4; P16 rechaza `MANIFIESTO` en el socket |
| Secretos en Git | `.gitignore` excluye `.env`, `*.pem`, `*.key`, `secrets/` y `*.private.jwk`. La bitácora elimina campos sensibles antes de guardar metadatos | `.gitignore`, `audit.service.ts` (`sanitizeMetadata`) | Prueba unitaria `sanitizeMetadata`; revisiones de cada entrega sin secretos versionados |
| Datos en tránsito | TLS de laboratorio con mkcert (TLS 1.3, HSTS) y proxy tipo ngrok con `TRUST_PROXY=1` | `apps/web/config/lab-tls.ts` | S3-44; [`ngrok/s4-42.md`](evidence/g4/ngrok/s4-42.md) (12/12 comprobaciones) |

### 3.2 Reparto de funciones (mínimo privilegio)

| Rol | Puede | No puede |
| --- | --- | --- |
| **ADMIN** | Leer usuarios, suspender y reactivar cuentas, aprobar solicitudes, leer auditoría y borradores (solo lectura) | Publicar o cancelar alertas, asignarse el rol emisor |
| **ISSUER** | Crear borradores, publicar y cancelar **sus** alertas, leer borradores ajenos en solo lectura | Editar borradores de otros, ver usuarios o auditoría |
| **AUDITOR** | Leer usuarios, borradores y auditoría, y verificar la cadena de auditoría | Publicar, cancelar o modificar nada |
| **Ciudadano** | Consultar y verificar sin cuenta | Ningún endpoint de escritura público |
| **Servicio firmante** | Firmar `ALERTA`, `EVENTO` y `ESTADO` por un canal interno | Firmar `MANIFIESTO` (solo la raíz offline) |

Hay una **doble barrera** para publicar. Un emisor aprobado tampoco publica mientras su clave no figure en `emisores_autorizados` del manifiesto firmado (control B1).

---

## 4. Integridad

Es el pilar central: sin él, una alerta falsa podría mostrarse como oficial. La integridad se defiende en capas independientes, de modo que un fallo en una no basta para engañar al ciudadano.

### 4.1 Capas de defensa

1. **Firma sobre bytes canónicos.** Cada documento (`ALERTA`, `EVENTO`, `ESTADO`) se firma con ECDSA P-256 sobre JSON canónico JCS (RFC 8785). Los bytes firmados se guardan **tal cual** en columnas `bytea`. El discriminador `tipo_doc` evita trasplantar una firma de un tipo a otro.
2. **Verificación en el cliente.** `verifyAlerta` corre en el navegador del ciudadano. La API entrega sobres firmados pero **nunca dice qué estado tiene una alerta**. La confianza no depende de la red, del proxy ni del servidor.
3. **Manifiesto de confianza.** La raíz pública anclada en la PWA valida un manifiesto versionado de forma monótona, con claves activas, revocaciones y emisores autorizados. El retroceso de versión se rechaza (`MANIFEST_VERSION_TOO_LOW`).
4. **Estado firmado fresco.** El `ESTADO` lleva secuencia, `ultimo_evento_hash` y vigencia de 600 s. Sin un estado fresco, la alerta pasa a NO COMPROBABLE.
5. **Almacenamiento sin escritura posterior.** El rol SQL `alertasegura_app` no tiene `UPDATE`, `DELETE` ni `TRUNCATE` sobre las tablas publicadas. La API no expone `PUT`, `PATCH` ni `DELETE`.
6. **Auditoría encadenada.** `HMAC-SHA256(clave, mac_previo ‖ JCS(fila))` con checkpoint externo, para detectar filas alteradas, insertadas o truncadas.

### 4.2 Resultados por amenaza

| Amenaza | Riesgo | Control principal | Prueba | Resultado en G4 |
| --- | --- | --- | --- | --- |
| T1 Publicación anónima o sin rol | Alto | Sesión, RBAC, 401/403, alta de emisores solo por laboratorio | P01, P02a, P02b | 18/18, 4/4 y 10/10. **Mitigado** |
| T2 Modificación en API, BD o proxy | Alto | Firma JCS, verificación local, SQL mínimo | P03, P07, P11, P13 | P03 8/8, P07 20/20 y P11 con 15 pasos. **Mitigado** |
| T3 Firma con clave robada | Alto | Raíz offline, manifiesto, revocación, versión monótona | P04, P14, P15 | **Mitigado con ventana medida** (~30 s con pestaña activa) |
| T4 Alerta caducada | Medio | `expira_en` firmado y reloj local | P05 | **Mitigado**: con el reloj adelantado pasa a VENCIDA y la firma sigue válida |
| T5 Cancelación falsa | Alto | Evento firmado con `hash_alerta` | P06 (API y PWA) | 9/9 y 3/3. **Mitigado** |
| T6 Escritura en datos publicados | Alto | Tablas separadas y permisos sin `UPDATE`/`DELETE` | P07 | 20/20, 15 sentencias denegadas con 42501. **Mitigado** |
| T7 Auditoría modificada | Medio | HMAC encadenado y checkpoint externo | P08, P08b | Detecta `BAD_MAC@10`, `BAD_MAC@22` y `TRUNCATED@18`. **Mitigado con dependencia de checkpoint** |
| T10 Emisor afecta alerta ajena | Alto | Control de propiedad `emisor_id` | P02c | 6/6. **Mitigado** |
| T11 Supresión de cancelación | Alto | Estado firmado fresco de 10 min | P06, P06b | 9/9 pasos. **Mitigado con riesgo residual medido** (582 s) |

Las **siete amenazas altas** (T1, T2, T3, T5, T6, T10 y T11) tienen control y prueba asignados y verificados empíricamente (OE1).

### 4.3 Máquina de estados: la integridad se ve en la interfaz

La PWA decide el estado localmente y nunca muestra el texto de una alerta no confiable.

| Estado | Cuándo | Qué pasa con el texto |
| --- | --- | --- |
| VIGENTE | Firma válida, clave confiable y autorizada, vigencia correcta y ESTADO fresco | Se muestra |
| CANCELADA | Evento de cancelación firmado y vinculado a la alerta | Se muestra con historial |
| VENCIDA | Pasó `expira_en`; la firma sigue válida | Se muestra como vencida |
| MANIPULADA | La firma no coincide con los bytes | No se muestra como oficial |
| NO CONFIABLE | Clave revocada, ajena o emisor no autorizado | **No se renderiza el texto** (P04) |
| NO COMPROBABLE | Sin red o sin ESTADO fresco (más de 600 s) | Se avisa de que es una copia guardada |

### 4.4 Cambios posteriores a G4 que tocan la integridad

- **Compartir por enlace y QR** (`packages/verification/src/compartir.ts`): el receptor **vuelve a verificar la firma localmente**, no confía en el enlace. Hay capturas de enlace alterado → MANIPULADA, clave ajena → NO CONFIABLE y sin red → NO COMPROBABLE en [`evidence/modulo-innovador/`](evidence/modulo-innovador/).
- **Registro con aprobación:** una cuenta solicitada desde el login queda `PENDING`, sin sesión ni permisos, hasta que un ADMIN la apruebe. Hay capturas en [`evidence/crear-cuenta/`](evidence/crear-cuenta/).

---

## 5. Disponibilidad

La disponibilidad se trató con **disciplina de fallo cerrado**: es preferible no responder o mostrar NO COMPROBABLE que mostrar un dato no verificable.

### 5.1 Protección contra abuso y degradación

| Control | Parámetro | Evidencia |
| --- | --- | --- |
| Rate limit de login por IP | 10 por minuto | P09 (6/6): el 11.º intento recibe 429 |
| Rate limit de login por cuenta | 5 fallos por 15 min; el 6.º recibe 429 con `Retry-After: 900` | P09 |
| Rate limit por usuario autenticado | 120 por minuto; el 121.º recibe 429 | P09 |
| Rate limit global por IP | 300 por minuto | `config/env.ts`, `rate-limit.guard.ts` |
| Cuota de publicación | 10 por hora por emisor, contada en BD con bloqueo transaccional | S2-26 |
| Límite de cuerpo de petición | `bodyLimit` configurable | `app.setup.ts` |
| Verificación de salud | `/health` responde 200 con BD arriba y 503 `degraded` si cae | `health.controller.ts` |

### 5.2 Continuidad para el ciudadano

- **La verificación es local.** Una vez cargada la PWA, verificar una alerta no depende del servidor.
- **Service worker prudente:** solo guarda el *shell* (9 URLs) y **nunca `/api`**, para no servir datos obsoletos (P10, T9). Navegación primero por red y recursos con hash primero por caché.
- **Copia sin red:** la última respuesta vista queda en `localStorage` (`as_last_alerts`) y se **reevalúa** al abrir. Si el ESTADO superó 10 min, pasa a NO COMPROBABLE con aviso visual. Un defecto de S4-21, en el que una copia sin red mostraba VIGENTE, se corrigió y la repetición S4-23 confirmó NO COMPROBABLE.

### 5.3 Rendimiento (P12)

| Meta (propuesta §10) | Chrome 156 (cliente ciudadano) | Node 24 (referencia) |
| --- | --- | --- |
| Individual ≤ 50 ms | **Cumple**: p95 2,33 ms, máx. 3,26 ms | **Cumple**: p95 5,73 ms |
| Lote de 500 ≤ 1 s | **Cumple con poco margen**: p50 650 ms, máx. 865 ms (en otra corrida, 947 ms) | **No cumple**: p50 1 563 ms |

Son metas locales de este equipo, no garantías. La medición depende de la RAM libre: con 337 MB libres un lote de Node tardó 16,9 s ([`p12/s4-11.md`](evidence/g4/p12/s4-11.md)). ATLAS decidió que la meta del lote se juzga en Chrome, que es el cliente real.

### 5.4 Ventanas de exposición medidas

Son el costo de disponibilidad de la integridad asíncrona y están medidas, no supuestas.

| Escenario | Ventana | Medición |
| --- | --- | --- |
| Clave revocada, cliente conectado y pestaña activa | ~30 s | Peor caso 30 098 ms (S4-23); 30 069 ms (S4-21); 30 055 ms (S4-22). Es el `REFRESCO_MS = 30000` sin gestión de visibilidad: Chrome puede limitar temporizadores en segundo plano |
| Clave revocada, cliente sin red | Hasta la caducidad del manifiesto local | 24 h en la demo; hasta 7 días según el diseño |
| ESTADO antiguo reproducido por un atacante (T11) | Máximo 600 s | 582 s medidos en P06b; luego NO COMPROBABLE y nunca vuelve a VIGENTE |

---

## 6. Cómo se apoyan y se tensionan los tres pilares

| Decisión | Integridad | Disponibilidad | Confidencialidad |
| --- | --- | --- | --- |
| Estado firmado de 10 min | Acota el replay de T11 | Sin red o sin estado fresco la alerta es NO COMPROBABLE | Sin efecto |
| Service worker que no cachea `/api` | Evita mostrar datos obsoletos | Menos consulta offline, compensada con la copia en `localStorage` reevaluada | Menos datos sensibles en caché |
| Bloqueo temporal de cuenta tras 5 fallos | Protege credenciales de emisores | Permite bloquear a propósito una cuenta conocida (R-04, aceptado) | Frena la fuerza bruta |
| Firmante en contenedor aislado | La clave no la toca la API | Si el firmante cae, no se firma ni publica, pero el ciudadano sigue verificando lo ya publicado | Clave protegida (P15) |
| Raíz offline | Nadie puede emitir un manifiesto desde el servidor | Revocar exige una ceremonia manual | La raíz nunca está en línea |

Regla de diseño común: **ninguna falla de disponibilidad se convierte en un fallo de integridad.** Todo lo que no se puede probar se degrada a NO COMPROBABLE, nunca a VIGENTE.

---

## 7. Límites y riesgos residuales

### 7.1 Declarados en el modelo de amenazas

- **Fuera de alcance (§02):** un servidor web hostil que entregue una PWA maliciosa, un dispositivo comprometido, un reloj manipulado a propósito y un superusuario de BD con acceso a la clave HMAC. La criptografía de aplicación no resiste un entorno de ejecución hostil.
- **Atribución:** la firma prueba el origen del **sistema**, no a la persona. La autoría individual descansa en sesión, RBAC y auditoría.
- **Truncamiento de auditoría:** sin un checkpoint externo previo (`pnpm audit:checkpoint`) el borrado de la cola de la bitácora no es detectable. Requiere checkpoints periódicos fuera de la BD (R-08).
- **Rate limiting en memoria de un solo proceso** (R-03, aceptado en prototipo). Con varias réplicas los contadores no se compartirían.
- **Rendimiento:** el lote de 500 en Chrome tiene poco margen (5 % a 14 %) y Node no cumple (R-10). El manifiesto se vuelve a verificar completo en cada alerta (38 % del lote en Chrome y 49 % en Node). La propuesta de optimización está en `s4-11.md` y **no se aplicó**.

### 7.2 Observaciones de este análisis

Salen de leer el repositorio y no estaban recogidas como riesgos. Conviene decidir qué hacer con ellas.

1. **El registro filtra por tiempo.** El código admite en un comentario (`shortcut:`) que el camino de «correo nuevo» tarda algo más que el de «correo existente». La respuesta es idéntica, pero un atacante paciente podría distinguirlos midiendo tiempos. Confidencialidad, riesgo bajo.
2. **`infra/compose.yml` publica PostgreSQL en el puerto del host con una contraseña por defecto** (`change-me-locally`) si no se define otra. Es aceptable en laboratorio y no en un despliegue real. Confidencialidad.
3. **No hay alta disponibilidad.** Los servicios del compose usan `restart: "no"` y hay una sola instancia de cada pieza. Disponibilidad, aceptado en prototipo.
4. **Recuperación de contraseña simulada.** Funciona en modo demostración (mock) y **no envía correo real**. No debe presentarse como funcionalidad de producción.
5. **Despliegue en la nube sin probar.** La imagen única y el *Worker* de Cloudflare Containers (`infra/cloud`, `infra/cloudflare`) se commitearon marcados «sin probar». No hay evidencia de disponibilidad ni de confidencialidad sobre ese despliegue.

### 7.3 Lo que este informe no afirma

- Los cambios posteriores a G4 (roles ampliados de ADMIN y AUDITOR, registro con `PENDING`, compartir por enlace y QR, recuperar contraseña mock) **no pasaron por la batería de regresión P01 a P16** de G4. Hay capturas, pero no pruebas automatizadas equivalentes de regresión.
- No se ejecutaron tests nuevos para redactar este informe. Las cifras provienen de los resultados ya guardados.
- G4 consta como **aprobado con límites** en `feat/semana-4`. Este informe no cambia ese estado ni declara aprobaciones nuevas.

---

## 8. Conclusiones y recomendaciones

1. **El diseño responde a la naturaleza del sistema.** Con información pública, la prioridad correcta es que sea auténtica e íntegra. La verificación local, la raíz offline y la BD sin escritura posterior lo cumplen y están medidas (T1 a T11).
2. **La confidencialidad cubre lo que importa:** credenciales con Argon2id, sesiones opacas, cookies endurecidas, clave del firmante aislada (P15) y raíz fuera de línea.
3. **La disponibilidad es el pilar más débil y está bien acotada.** Se acepta como costo medido (30 s, 582 s) en lugar de abrir una brecha de integridad.

Recomendaciones, por prioridad:

| Prioridad | Acción | Pilar |
| --- | --- | --- |
| Alta | Repetir P01 a P16 sobre `main` para cubrir los cambios posteriores a G4 | Todos |
| Alta | No usar el compose con las credenciales por defecto fuera del laboratorio; exigir `POSTGRES_PASSWORD` | Confidencialidad |
| Media | Aplicar la memoización del manifiesto por lote (`s4-11.md`) para dar margen a P12 | Disponibilidad |
| Media | Programar `pnpm audit:checkpoint` periódico en almacenamiento externo | Integridad |
| Baja | Mover el limitador a almacenamiento compartido si se despliega más de una réplica | Disponibilidad |
| Baja | Igualar los tiempos de respuesta del registro dentro de una transacción en ambos caminos | Confidencialidad |

---

## Anexo: trazabilidad

| Tema | Documento |
| --- | --- |
| Matriz T1 a T11, riesgos R-01 a R-10 | [`threat-model/README.md`](threat-model/README.md) |
| Pruebas P01 a P16 con archivos de evidencia | [`evidence/g4/mapa-p01-p16.md`](evidence/g4/mapa-p01-p16.md) |
| Cierre de la semana 4 | [`evidence/semana4-cumplimiento.md`](evidence/semana4-cumplimiento.md) |
| Medición de rendimiento P12 | [`evidence/g4/p12/s4-11.md`](evidence/g4/p12/s4-11.md) |
| Revocación P14 | [`evidence/g4/p14/revision/s4-23.md`](evidence/g4/p14/revision/s4-23.md) |
| TLS y proxy tipo ngrok | [`evidence/g4/ngrok/s4-42.md`](evidence/g4/ngrok/s4-42.md) |
| Compartir por enlace y QR | [`modulo-innovador.md`](modulo-innovador.md) |
| Arquitectura y memoria del proyecto | [`memoria/memoria-borrador.md`](memoria/memoria-borrador.md) |
