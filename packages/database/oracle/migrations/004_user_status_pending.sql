-- Equivalente Oracle de prisma/migrations/20261124120000_user_status_pending.
-- Autorregistro: las cuentas solicitadas desde el login nacen PENDING y no inician sesión hasta que un ADMIN las apruebe.
-- Ejecutar UNA vez, conectado como JHAMIL, antes de que la API use Oracle. No cambia datos: solo amplía el CHECK.
ALTER TABLE "User" DROP CONSTRAINT "User_status_chk";
ALTER TABLE "User" ADD CONSTRAINT "User_status_chk" CHECK ("status" IN ('ACTIVE','DISABLED','PENDING'));
