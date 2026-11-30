# Migración de AlertaSegura a Oracle

Destino: Oracle AI Database 26ai `FRANCODB`, esquema `JHAMIL` (producción).
`FRANCODB` es compartida con otro proyecto. Esta migración se limita a los
objetos del esquema `JHAMIL`; no usa la cuenta `ADMIN` ni modifica otros usuarios
o esquemas. Franco administra los permisos desde su propia cuenta.

## Estado al 24 de noviembre de 2026

- `migrations/001_schema.sql` se aplicó una vez, en orden, con SHA-256
  `e50f6bf34acc241f7ba83eb579498f67961b16a7ceaeab4086b3822e9b230495`.
- `migrations/003_payload_raw_sha256.sql` y `migrations/002_append_only.sql`
  se aplicaron el 23 de noviembre de 2026, en ese orden, conectados como
  `JHAMIL`. Antes se probó `RAW(8192)`, `STANDARD_HASH` y el rechazo de un
  hash incorrecto en una tabla temporal del mismo esquema; se eliminó esa
  tabla al terminar. SHA-256 actuales de los archivos: `003`
  `e5132c4a16d2ab9f3a14345e54c7d7d49c6778adb055a1a5c0c072a2fb095ea4`,
  `002` `c88a3d6b21dbca4bc5f252cc5ced15162e2172ab37adc665c806144e23861a63`.
- Oracle confirmó 8 tablas. Las tres columnas `payloadCanonico` son
  `RAW(8192) NOT NULL`, y las tres restricciones SHA-256 están `ENABLED` y
  `VALIDATED`. Los seis triggers están `ENABLED` y `VALID`; no hay errores de
  compilación de triggers.
- La migración conserva los nombres de tablas y columnas de PostgreSQL. Los UUID
  se almacenan como `VARCHAR2(36 CHAR)`, los bytes firmados como `RAW(8192)` y
  los documentos JSON como `CLOB` con `IS JSON`.
- Los datos locales de PostgreSQL se copiaron a Oracle el 24 de noviembre de
  2026 mediante `MigrateData.java`, conectados exclusivamente como `JHAMIL`.
  La importación fue una transacción única: comparó todas las columnas de cada
  fila por identificador y confirmó `COMMIT` solo después de igualar conteos y
  huellas SHA-256 de contenido. Una conexión nueva repitió la verificación
  con `MigrateData --verify` y encontró los mismos datos persistidos:

  | Tabla | Filas en PostgreSQL y Oracle |
  | --- | ---: |
  | `User` | 28 |
  | `Session` | 0 |
  | `Draft` | 53 |
  | `ClavePublica` | 1 |
  | `AlertaPublicada` | 49 |
  | `EventoAlerta` | 18 |
  | `EstadoAlerta` | 531 |
  | `AuditLog` | 560 |

  Los SHA-256 de los documentos firmados se validaron en el origen y las
  restricciones Oracle los verifican al insertar. `pnpm audit:verify` informó
  cadena íntegra en PostgreSQL: 260 registros enlazados, 300 anteriores a la
  génesis y un punto de control verificado. Las 560 filas de auditoría quedaron
  iguales, columna por columna, en Oracle. Los registros anteriores a la
  génesis siguen sin prueba HMAC retrospectiva.
- Esta es una copia puntual. PostgreSQL local sigue activo y cualquier escritura
  posterior requerirá sincronización antes del cambio definitivo de la API.
- Los usuarios y datos existentes se copiaron tal como estaban en desarrollo;
  hay que revisar cuáles cuentas deben quedar habilitadas en producción y
  renovar sus credenciales antes de abrir el servicio al público.
- La API sigue usando Prisma y PostgreSQL. La creación de las tablas Oracle
  no cambia la conexión de la aplicación.

## Controles y límites

La cuenta `JHAMIL` tenía `CREATE SESSION`, `CREATE TABLE`, `CREATE VIEW`
y `CREATE SEQUENCE`. Franco ejecutó el siguiente permiso adicional, confirmado
en una sesión nueva como `JHAMIL`:

```sql
GRANT CREATE TRIGGER TO JHAMIL;
```

Se descartó pedir `EXECUTE ON DBMS_CRYPTO`. `STANDARD_HASH` no acepta columnas
`BLOB`, por lo que se convirtieron los bytes canónicos
de las tres tablas firmadas a `RAW(8192)` para exigir en Oracle que su SHA-256
coincida con `hashPayload` o `hashEvento`. La cadena HMAC se calcula en la API
y las firmas digitales en el servicio firmante; tampoco necesitan
`DBMS_CRYPTO` en Oracle. Los documentos actuales tienen un límite calculado
inferior a 8192 bytes incluso con texto que JSON escapa en seis bytes por
carácter. Si cambia el contrato de documentos, habrá que revisar este límite.

`migrations/003_payload_raw_sha256.sql` contiene la conversión y las tres
restricciones SHA-256. Se aplicó después de confirmar que las tres tablas
estaban vacías y de probar el tipo extendido y el `CHECK` en la misma instancia.
`001_schema.sql` conserva el historial de la estructura inicial.

`migrations/002_append_only.sql` contiene seis triggers para rechazar
`UPDATE`, `DELETE` y `TRUNCATE` en `AlertaPublicada`, `EventoAlerta`,
`EstadoAlerta`, `AuditLog` y `ClavePublica`. Se ejecuta como `JHAMIL` y no
invoca `DBMS_CRYPTO`. Todos compilaron y están habilitados. La carga de datos
reales concluyó con éxito; `UPDATE` y `DELETE` se probaron en las cinco
tablas con condiciones que no coinciden con ninguna fila y recibieron el error
del trigger. `TRUNCATE TABLE "ClavePublica"` fue rechazado por el trigger de
esquema (`ORA-04088` con `ORA-20072` anidado). Ninguna fila de producción
cambió durante esas pruebas.

La cuenta disponible para la conexión de la API es `JHAMIL`. Al ser propietaria
de las tablas, puede cambiar o desactivar sus propios controles; los triggers
no constituyen una barrera de inmutabilidad contra esa misma cuenta. La API
debe comprobar los datos firmados y la cadena de auditoría de manera
independiente. No se crearán otros usuarios sin acuerdo expreso con Franco.

Oracle `TRUNCATE` no dispara triggers de `DELETE`; la protección equivalente
a la de PostgreSQL usa aquí un trigger `BEFORE TRUNCATE ON SCHEMA`, filtrado
por los nombres de las tablas de `JHAMIL`.

## Siguientes pasos

1. Sustituir el cliente Prisma/PostgreSQL por acceso Oracle y adaptar
   transacciones, bloqueos de concurrencia y las pruebas de la API.
2. Revisar cuentas y datos importados desde desarrollo; deshabilitar cuentas de
   prueba y renovar credenciales antes de exponer la aplicación.
3. Congelar escrituras en PostgreSQL para el corte final, repetir la comparación
   de datos y resolver cualquier cambio posterior a esta copia.
4. Verificar respaldo y restauración, ejecutar pruebas completas y cambiar
   la conexión de la API solo después de que todo lo anterior pase.

No vuelva a ejecutar `001_schema.sql` sobre `JHAMIL`: es una migración
inicial y las tablas ya existen.
