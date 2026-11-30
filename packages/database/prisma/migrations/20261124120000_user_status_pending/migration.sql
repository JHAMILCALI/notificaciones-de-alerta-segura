-- Autorregistro: las cuentas solicitadas desde el login nacen PENDING y no pueden iniciar sesión hasta que un ADMIN las apruebe.
ALTER TYPE "UserStatus" ADD VALUE IF NOT EXISTS 'PENDING';
