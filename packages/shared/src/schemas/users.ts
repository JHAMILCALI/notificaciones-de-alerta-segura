import { z } from 'zod';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../constants/http.js';
import { EmailSchema, RoleSchema } from './auth.js';

export const PasswordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

export const DisplayNameSchema = z.string().trim().min(2).max(100);

/** POST /admin/issuers (solo ADMIN). El rol ISSUER lo fija el servidor, no el cliente. */
export const ProvisionIssuerRequestSchema = z.strictObject({
  email: EmailSchema,
  displayName: DisplayNameSchema,
  password: PasswordSchema,
});
export type ProvisionIssuerRequest = z.infer<typeof ProvisionIssuerRequestSchema>;

/** PENDING: cuenta solicitada desde el login que espera la aprobación de un ADMIN. No puede iniciar sesión. */
export const UserStatusSchema = z.enum(['ACTIVE', 'DISABLED', 'PENDING']);

export const UserSummarySchema = z.object({
  id: z.uuid(),
  email: z.string(),
  displayName: z.string(),
  role: RoleSchema,
  status: UserStatusSchema,
  createdAt: z.iso.datetime(),
});
export type UserSummary = z.infer<typeof UserSummarySchema>;

/** POST /admin/issuers → 201 */
export const ProvisionIssuerResponseSchema = z.object({ user: UserSummarySchema });

/** GET /admin/users → 200 */
export const UserListResponseSchema = z.object({ users: z.array(UserSummarySchema) });
export type UserListResponse = z.infer<typeof UserListResponseSchema>;

export const UserIdParamSchema = z.object({ userId: z.uuid() });

/** PATCH /admin/users/:userId/status (users:manage). DISABLED bloquea el login y las sesiones abiertas al instante. */
export const UpdateUserStatusRequestSchema = z.strictObject({ status: z.enum(['ACTIVE', 'DISABLED']) });
export type UpdateUserStatusRequest = z.infer<typeof UpdateUserStatusRequestSchema>;

/** PATCH /admin/users/:userId/status → 200 */
export const UpdateUserStatusResponseSchema = z.object({ user: UserSummarySchema });
export type UpdateUserStatusResponse = z.infer<typeof UpdateUserStatusResponseSchema>;

/**
 * POST /auth/register (público). Solicita una cuenta de EMISOR: el rol y el estado PENDING los fija el servidor,
 * nunca el cliente. La respuesta es la misma exista o no el correo, para no revelar qué cuentas hay.
 */
export const RegisterRequestSchema = z.strictObject({
  email: EmailSchema,
  displayName: DisplayNameSchema,
  password: PasswordSchema,
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

/** POST /auth/register → 202 */
export const RegisterResponseSchema = z.object({ received: z.literal(true) });
export type RegisterResponse = z.infer<typeof RegisterResponseSchema>;
