import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { JWTVerifyGetKey } from 'jose';

import { AuthenticatedUser, UserRole } from '../../common/types/contracts';
import { AppConfigService } from '../../config/app-config.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class KeycloakAuthGuard implements CanActivate {
  private jwks: JWTVerifyGetKey | null = null;

  constructor(
    private readonly reflector: Reflector,
    private readonly config: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: AuthenticatedUser;
    }>();

    if (this.config.authDisabled) {
      request.user = {
        sub: 'local-admin',
        email: 'local@example.com',
        name: 'Local Admin',
        preferredUsername: 'local-admin',
        roles: ['admin', 'analyst', 'viewer'],
      };
      return true;
    }

    if (this.config.authTestMode) {
      const header = request.headers['x-test-user'];
      if (header) {
        request.user = JSON.parse(header) as AuthenticatedUser;
        return true;
      }
    }

    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing bearer token');
    }

    const token = authorization.slice('Bearer '.length);

    try {
      const { jwtVerify } = await import('jose');
      const jwks = await this.getJwks();
      const { payload } = await jwtVerify(token, jwks, {
        issuer: this.config.keycloakIssuer,
        audience: this.config.keycloakAudience,
      });

      const realmRoles = (payload.realm_access as { roles?: string[] } | undefined)?.roles ?? [];
      const resourceRoles =
        (
          payload.resource_access as
            | Record<string, { roles?: string[] }>
            | undefined
        )?.[this.config.keycloakAudience]?.roles ?? [];

      const roles = [...new Set([...realmRoles, ...resourceRoles])].filter((role): role is UserRole =>
        ['admin', 'analyst', 'viewer'].includes(role),
      );

      request.user = {
        sub: String(payload.sub),
        email: typeof payload.email === 'string' ? payload.email : undefined,
        name: typeof payload.name === 'string' ? payload.name : undefined,
        preferredUsername:
          typeof payload.preferred_username === 'string'
            ? payload.preferred_username
            : undefined,
        roles,
      };

      return true;
    } catch {
      throw new UnauthorizedException('Invalid bearer token');
    }
  }

  private async getJwks(): Promise<JWTVerifyGetKey> {
    if (!this.jwks) {
      const { createRemoteJWKSet } = await import('jose');
      this.jwks = createRemoteJWKSet(
        new URL(`${this.config.keycloakIssuer}/protocol/openid-connect/certs`),
      );
    }

    return this.jwks;
  }
}
