import { Injectable } from '@nestjs/common';

const R2_ENV_KEYS = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
] as const;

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
    return (
      process.env.DATABASE_URL ??
      'postgresql://siloc:siloc@localhost:5432/siloc'
    );
  }

  get fastApiMlUrl(): string {
    return process.env.FASTAPI_ML_URL ?? 'http://localhost:8000';
  }

  get deepSeekApiKey(): string | null {
    return this.readOptionalEnv('DEEPSEEK_API_KEY');
  }

  get deepSeekBaseUrl(): string {
    return (
      process.env.DEEPSEEK_BASE_URL?.trim().replace(/\/$/, '') ||
      'https://api.deepseek.com'
    );
  }

  get deepSeekModel(): string {
    return process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-v4-flash';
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

  get alertTestEmail(): string | null {
    return this.readOptionalEnv('ALERT_TEST_EMAIL');
  }

  get alertTestPhone(): string | null {
    return this.readOptionalEnv('ALERT_TEST_PHONE');
  }

  get mailHost(): string {
    return process.env.MAIL_HOST?.trim() || 'smtp.resend.com';
  }

  get mailPort(): number {
    const port = Number(process.env.MAIL_PORT ?? 587);
    return Number.isFinite(port) ? port : 587;
  }

  get mailUser(): string {
    return process.env.MAIL_USER?.trim() || 'resend';
  }

  get mailPass(): string | null {
    return this.readOptionalEnv('MAIL_PASS');
  }

  get mailFrom(): string | null {
    return this.readOptionalEnv('MAIL_FROM');
  }

  get whatsappAccessToken(): string | null {
    return this.readOptionalEnv('WHATSAPP_ACCESS_TOKEN');
  }

  get whatsappPhoneNumberId(): string | null {
    return this.readOptionalEnv('WHATSAPP_PHONE_NUMBER_ID');
  }

  get whatsappTemplateName(): string {
    return process.env.WHATSAPP_TEMPLATE_NAME?.trim() || 'recordatorio';
  }

  get whatsappTemplateLanguage(): string {
    return process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || 'es_PE';
  }

  get etlApiKey(): string {
    return process.env.ETL_API_KEY?.trim() || 'siloc_n8n_secret_2026_xyz';
  }

  isEmailDispatchConfigured(): boolean {
    return Boolean(this.mailPass && this.mailFrom && this.alertTestEmail);
  }

  isWhatsAppDispatchConfigured(): boolean {
    return Boolean(
      this.whatsappAccessToken &&
      this.whatsappPhoneNumberId &&
      this.alertTestPhone &&
      this.whatsappTemplateName,
    );
  }

  isAlertDispatchConfigured(): boolean {
    return (
      this.isEmailDispatchConfigured() || this.isWhatsAppDispatchConfigured()
    );
  }

  isDeepSeekConfigured(): boolean {
    return Boolean(this.deepSeekApiKey);
  }

  get r2AccountId(): string {
    return this.requireEnv('R2_ACCOUNT_ID');
  }

  get r2AccessKeyId(): string {
    return this.requireEnv('R2_ACCESS_KEY_ID');
  }

  get r2SecretAccessKey(): string {
    return this.requireEnv('R2_SECRET_ACCESS_KEY');
  }

  get r2BucketName(): string {
    return this.requireEnv('R2_BUCKET_NAME');
  }

  get r2Endpoint(): string {
    const explicit = process.env.R2_ENDPOINT?.trim();
    if (explicit) {
      return explicit.replace(/\/$/, '');
    }

    return `https://${this.r2AccountId}.r2.cloudflarestorage.com`;
  }

  assertR2Configured(): void {
    const missing = R2_ENV_KEYS.filter((key) => !process.env[key]?.trim());
    if (missing.length > 0) {
      throw new Error(
        `Missing required R2 configuration: ${missing.join(', ')}`,
      );
    }
  }

  private requireEnv(key: string): string {
    const value = process.env[key]?.trim();
    if (!value) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
    return value;
  }

  private readBoolean(key: string): boolean {
    return (process.env[key] ?? '').toLowerCase() === 'true';
  }

  private readOptionalEnv(key: string): string | null {
    const value = process.env[key]?.trim();
    return value ? value : null;
  }
}
