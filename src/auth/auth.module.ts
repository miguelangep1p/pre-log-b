import { Module } from '@nestjs/common';

import { AppConfigModule } from '../config/app-config.module';
import { AuthController } from './controllers/auth.controller';
import { ApiKeyGuard } from './guards/api-key.guard';
import { KeycloakAuthGuard } from './guards/keycloak-auth.guard';

@Module({
  imports: [AppConfigModule],
  controllers: [AuthController],
  providers: [ApiKeyGuard, KeycloakAuthGuard],
  exports: [ApiKeyGuard, KeycloakAuthGuard],
})
export class AuthModule {}
