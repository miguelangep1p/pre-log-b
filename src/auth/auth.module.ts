import { Module } from '@nestjs/common';

import { AppConfigModule } from '../config/app-config.module';
import { AuthController } from './controllers/auth.controller';
import { KeycloakAuthGuard } from './guards/keycloak-auth.guard';

@Module({
  imports: [AppConfigModule],
  controllers: [AuthController],
  providers: [KeycloakAuthGuard],
  exports: [KeycloakAuthGuard],
})
export class AuthModule {}
