import { Injectable } from '@nestjs/common';
import * as path from 'node:path';

@Injectable()
export class AppConfigService {
  get port(): number {
    return Number(process.env.PORT ?? 3000);
  }

  get corsOrigin(): string | string[] {
    const value = process.env.CORS_ORIGIN ?? '*';
    if (value === '*') {
      return '*';
    }
    return value.split(',').map((item) => item.trim());
  }

  get sqlitePath(): string {
    return process.env.SQLITE_PATH ?? path.join(process.cwd(), 'storage', 'siloc.sqlite');
  }

  get keycloakIssuer(): string {
    return process.env.KEYCLOAK_ISSUER ?? 'http://localhost:8080/realms/siloc';
  }

  get keycloakAudience(): string {
    return process.env.KEYCLOAK_AUDIENCE ?? 'siloc-web';
  }

  get authDisabled(): boolean {
    return this.readBoolean('AUTH_DISABLED');
  }

  get authTestMode(): boolean {
    return this.readBoolean('AUTH_TEST_MODE');
  }

  private readBoolean(key: string): boolean {
    return (process.env[key] ?? '').toLowerCase() === 'true';
  }
}
