-- AlertaSegura: protecciones de escritura para tablas del esquema JHAMIL.
-- Requiere CREATE TRIGGER concedido directamente a JHAMIL.
-- Ejecutar conectado como JHAMIL, nunca como ADMIN. No contiene DBMS_CRYPTO.
-- Aplicado a FRANCODB como JHAMIL el 23 de noviembre de 2026.
-- Separadores '/' para ejecutar el archivo como script en SQL Developer/SQLcl.

CREATE OR REPLACE TRIGGER "AlertaPublicada_inmutable"
BEFORE UPDATE OR DELETE ON "AlertaPublicada"
BEGIN
  RAISE_APPLICATION_ERROR(-20071, 'AlertaPublicada es inmutable');
END;
/

CREATE OR REPLACE TRIGGER "EventoAlerta_inmutable"
BEFORE UPDATE OR DELETE ON "EventoAlerta"
BEGIN
  RAISE_APPLICATION_ERROR(-20071, 'EventoAlerta es inmutable');
END;
/

CREATE OR REPLACE TRIGGER "EstadoAlerta_inmutable"
BEFORE UPDATE OR DELETE ON "EstadoAlerta"
BEGIN
  RAISE_APPLICATION_ERROR(-20071, 'EstadoAlerta es inmutable');
END;
/

CREATE OR REPLACE TRIGGER "AuditLog_no_update_delete"
BEFORE UPDATE OR DELETE ON "AuditLog"
BEGIN
  RAISE_APPLICATION_ERROR(-20071, 'AuditLog es append-only');
END;
/

CREATE OR REPLACE TRIGGER "ClavePublica_inmutable"
BEFORE UPDATE OR DELETE ON "ClavePublica"
BEGIN
  RAISE_APPLICATION_ERROR(-20071, 'ClavePublica es inmutable');
END;
/

-- TRUNCATE es DDL en Oracle: los triggers de UPDATE/DELETE no se ejecutan.
-- El evento ON SCHEMA se limita al esquema conectado (JHAMIL). El filtro
-- restringe la denegacion a las cinco tablas de AlertaSegura indicadas.
CREATE OR REPLACE TRIGGER "AlertaSegura_no_truncate"
BEFORE TRUNCATE ON SCHEMA
BEGIN
  IF ORA_DICT_OBJ_OWNER = USER
     AND ORA_DICT_OBJ_TYPE = 'TABLE'
     AND ORA_DICT_OBJ_NAME IN (
       'AlertaPublicada', 'EventoAlerta', 'EstadoAlerta',
       'AuditLog', 'ClavePublica'
     ) THEN
    RAISE_APPLICATION_ERROR(-20072, 'TRUNCATE no permitido en tabla inmutable');
  END IF;
END;
/
