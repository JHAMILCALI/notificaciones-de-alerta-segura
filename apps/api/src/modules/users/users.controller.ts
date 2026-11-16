import { Controller, Get, Patch, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  UpdateUserStatusRequestSchema,
  UserIdParamSchema,
  type UpdateUserStatusRequest,
  type UpdateUserStatusResponse,
  type UserListResponse,
} from '@alertasegura/shared';
import {
  CurrentUser,
  RequirePermissions,
  Validate,
  ValidBody,
  ValidParams,
} from '../../common/decorators/metadata';
import type { AuthenticatedUser } from '../../common/http/request-context';
import { UsersService } from './users.service';

/**
 * D-1: no hay alta de emisores por HTTP (`POST /admin/issuers` → 404). Las cuentas ISSUER las crea
 * el comando de laboratorio `pnpm --filter @alertasegura/database lab issuer:add`.
 */
@Controller('admin')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @RequirePermissions('users:read')
  @Get('users')
  list(): Promise<UserListResponse> {
    return this.users.list();
  }

  /** Suspender (DISABLED) o reactivar (ACTIVE) una cuenta. Nunca la propia. */
  @RequirePermissions('users:manage')
  @Validate({ params: UserIdParamSchema, body: UpdateUserStatusRequestSchema })
  @Patch('users/:userId/status')
  setStatus(
    @ValidParams() params: unknown,
    @ValidBody() body: unknown,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<UpdateUserStatusResponse> {
    const { userId } = params as { userId: string };
    const { status } = body as UpdateUserStatusRequest;
    return this.users.setStatus(userId, status, actor, req);
  }
}
