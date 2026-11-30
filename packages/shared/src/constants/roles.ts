/**
 * Roles del personal interno. Los ciudadanos consultan de forma anónima y no tienen cuenta.
 * Desde la semana 2 (D-1) los emisores los da de alta el responsable del laboratorio con un comando local
 * auditado, nunca el ADMIN por la API (§03 de la propuesta). Además, cualquiera puede SOLICITAR una cuenta de
 * emisor desde el login (`POST /auth/register`): queda PENDING, sin sesión ni permisos, hasta que un ADMIN la
 * apruebe. Aun aprobada, no publica mientras su clave no figure en `emisores_autorizados` del manifiesto.
 */
export const ROLES = ['ADMIN', 'ISSUER', 'AUDITOR'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'users:read',
  'users:manage',
  'drafts:create',
  'drafts:read-own',
  'drafts:read-all',
  'alerts:publish',
  'alerts:cancel',
  'audit:read',
  'audit:verify',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/**
 * Matriz RBAC única. La API la aplica; el frontend solo la usa para mostrar u ocultar
 * elementos y nunca como control de seguridad.
 * ADMIN no publica ni cancela alertas. Publicar y cancelar exigen además ser propietario (emisor_id).
 * ADMIN suspende y reactiva cuentas (users:manage); ADMIN y AUDITOR leen usuarios y todos los borradores
 * (solo lectura); ISSUER también lee los borradores de todos (solo lectura), pero no los editables de otros ni
 * usuarios ni auditoría. Solo AUDITOR verifica la cadena de auditoría desde la web (audit:verify).
 */
export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
  ADMIN: ['users:read', 'users:manage', 'drafts:read-all', 'audit:read'],
  ISSUER: ['drafts:create', 'drafts:read-own', 'drafts:read-all', 'alerts:publish', 'alerts:cancel'],
  AUDITOR: ['users:read', 'drafts:read-all', 'audit:read', 'audit:verify'],
};

export function permissionsFor(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
