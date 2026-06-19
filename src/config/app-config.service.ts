import { Injectable } from '@nestjs/common';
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

  get databaseUrl(): string {
    return process.env.DATABASE_URL ?? 'postgresql://siloc:siloc@localhost:5432/siloc';
  }

  get fastApiMlUrl(): string {
    return process.env.FASTAPI_ML_URL ?? 'http://localhost:8000';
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
