import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { Role } from '@alertasegura/database';
import type {
  UpdateUserStatusResponse,
  UserListResponse,
  UserSummary,
} from '@alertasegura/shared';
import { conflict, notFound } from '../../common/http/api-exception';
import type { AuthenticatedUser } from '../../common/http/request-context';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';

interface UserRow {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  status: 'ACTIVE' | 'DISABLED' | 'PENDING';
  createdAt: Date;
}

const USER_SELECT = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  status: true,
  createdAt: true,
} as const;

function toSummary(row: UserRow): UserSummary {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<UserListResponse> {
    const rows = await this.prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
      select: USER_SELECT,
    });
    return { users: rows.map(toSummary) };
  }

  /**
   * DISABLED bloquea el login y cualquier sesión abierta (SessionService.resolve la rechaza con `user_disabled`),
   * así que no hace falta revocar sesiones. Un ADMIN no puede tocar su propia cuenta: como solo un ADMIN activo llega
   * aquí, siempre queda al menos un administrador activo.
   */
  async setStatus(
    userId: string,
    status: 'ACTIVE' | 'DISABLED',
    actor: AuthenticatedUser,
    req: Request,
  ): Promise<UpdateUserStatusResponse> {
    if (userId === actor.id) {
      throw conflict('No puedes cambiar el estado de tu propia cuenta.');
    }
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_SELECT,
    });
    if (!current) throw notFound();
    if (current.status === status) return { user: toSummary(current) };

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { status },
      select: USER_SELECT,
    });
    await this.audit.record({
      action: 'USER_STATUS_CHANGED',
      outcome: 'SUCCESS',
      actorId: actor.id,
      targetType: 'user',
      targetId: userId,
      req,
      metadata: { anterior: current.status, nuevo: status },
    });
    return { user: toSummary(updated) };
  }
}
