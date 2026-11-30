-- AlertaSegura: SHA-256 de bytes canonicos usando solo STANDARD_HASH.
-- Aplicado a FRANCODB como JHAMIL el 23 de noviembre de 2026, despues de
-- probar RAW(8192), STANDARD_HASH y el rechazo de un hash falso en una tabla
-- temporal de JHAMIL.
-- Ejecutar exclusivamente como JHAMIL, nunca como ADMIN.
-- Requiere MAX_STRING_SIZE=EXTENDED (RAW(8192)) y las tres tablas vacias.
-- Los documentos actuales admiten <=8192 bytes; si el contrato cambia,
-- revisar el limite antes de aceptar documentos mas grandes.
-- Ejecutar como script completo (SQLcl o F5 de SQL Developer).

WHENEVER SQLERROR EXIT SQL.SQLCODE

DECLARE
  v_count NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_count FROM "AlertaPublicada";
  IF v_count <> 0 THEN
    RAISE_APPLICATION_ERROR(-20081, 'AlertaPublicada contiene filas; no convertir BLOB a RAW');
  END IF;
  SELECT COUNT(*) INTO v_count FROM "EventoAlerta";
  IF v_count <> 0 THEN
    RAISE_APPLICATION_ERROR(-20081, 'EventoAlerta contiene filas; no convertir BLOB a RAW');
  END IF;
  SELECT COUNT(*) INTO v_count FROM "EstadoAlerta";
  IF v_count <> 0 THEN
    RAISE_APPLICATION_ERROR(-20081, 'EstadoAlerta contiene filas; no convertir BLOB a RAW');
  END IF;
END;
/

-- Agregar las tres columnas RAW antes de retirar cualquier BLOB: si la
-- instancia no admite tipos extendidos, el primer ADD falla sin perder datos.
ALTER TABLE "AlertaPublicada" ADD ("payloadCanonicoRaw" RAW(8192));
ALTER TABLE "EventoAlerta" ADD ("payloadCanonicoRaw" RAW(8192));
ALTER TABLE "EstadoAlerta" ADD ("payloadCanonicoRaw" RAW(8192));

ALTER TABLE "AlertaPublicada" DROP COLUMN "payloadCanonico";
ALTER TABLE "EventoAlerta" DROP COLUMN "payloadCanonico";
ALTER TABLE "EstadoAlerta" DROP COLUMN "payloadCanonico";

ALTER TABLE "AlertaPublicada" RENAME COLUMN "payloadCanonicoRaw" TO "payloadCanonico";
ALTER TABLE "EventoAlerta" RENAME COLUMN "payloadCanonicoRaw" TO "payloadCanonico";
ALTER TABLE "EstadoAlerta" RENAME COLUMN "payloadCanonicoRaw" TO "payloadCanonico";

ALTER TABLE "AlertaPublicada" MODIFY ("payloadCanonico" NOT NULL);
ALTER TABLE "EventoAlerta" MODIFY ("payloadCanonico" NOT NULL);
ALTER TABLE "EstadoAlerta" MODIFY ("payloadCanonico" NOT NULL);

-- STANDARD_HASH recibe RAW, no LOB. RAWTOHEX devuelve mayusculas; la app
-- almacena el hash hexadecimal en minusculas.
ALTER TABLE "AlertaPublicada" ADD CONSTRAINT "AlertaPublicada_payload_sha256_chk"
  CHECK ("hashPayload" = LOWER(RAWTOHEX(STANDARD_HASH("payloadCanonico", 'SHA256'))));

ALTER TABLE "EventoAlerta" ADD CONSTRAINT "EventoAlerta_payload_sha256_chk"
  CHECK ("hashEvento" = LOWER(RAWTOHEX(STANDARD_HASH("payloadCanonico", 'SHA256'))));

ALTER TABLE "EstadoAlerta" ADD CONSTRAINT "EstadoAlerta_payload_sha256_chk"
  CHECK ("hashPayload" = LOWER(RAWTOHEX(STANDARD_HASH("payloadCanonico", 'SHA256'))));
