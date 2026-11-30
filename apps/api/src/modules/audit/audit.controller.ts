import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  AuditQuerySchema,
  type AuditListResponse,
  type AuditVerifyResponse,
} from '@alertasegura/shared';
import {
  CurrentUser,
  RequirePermissions,
  Validate,
  ValidQuery,
} from '../../common/decorators/metadata';
import type { AuthenticatedUser } from '../../common/http/request-context';
import { AuditService } from './audit.service';

@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @RequirePermissions('audit:read')
  @Validate({ query: AuditQuerySchema })
  @Get()
  async list(@ValidQuery() query: unknown): Promise<AuditListResponse> {
    const { limit } = query as { limit: number };
    return { entries: await this.audit.list(limit) };
  }

  /** Verifica la cadena HMAC y deja constancia de quién lo pidió; se audita DESPUÉS, para no mover la cola que se verifica. */
  @RequirePermissions('audit:verify')
  @Get('verify')
  async verify(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<AuditVerifyResponse> {
    const report = await this.audit.verify();
    await this.audit.record({
      action: 'AUDIT_VERIFIED',
      outcome: 'SUCCESS',
      actorId: user.id,
      req,
      metadata: {
        ok: report.ok,
        filas: report.rows.total,
        problemas: report.problems.length,
      },
    });
    return report;
  }
}
