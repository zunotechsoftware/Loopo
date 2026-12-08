import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

/**
 * Allows the request only when the JWT user holds at least one role flagged
 * `isAdminRole` (the same rule /auth/admin-login uses). Must run after
 * JwtAuthGuard so `req.user` is populated. Unlike `@Roles('ADMIN')`, this
 * also admits custom admin roles created on the Roles & Permissions page.
 */
@Injectable()
export class AdminPortalGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { user } = context.switchToHttp().getRequest();
    const roles: string[] = user?.roles || [];
    if (roles.includes('SUPER_ADMIN')) return true;
    if (roles.length > 0) {
      const count = await this.prisma.role.count({
        where: { name: { in: roles }, isAdminRole: true, deletedAt: null },
      });
      if (count > 0) return true;
    }
    throw new ForbiddenException('Admin portal access required');
  }
}
