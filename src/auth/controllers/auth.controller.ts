import { Controller, Get, Req, UseGuards } from '@nestjs/common';

import { AuthenticatedUser } from '../../common/types/contracts';
import { KeycloakAuthGuard } from '../guards/keycloak-auth.guard';

@Controller('auth')
@UseGuards(KeycloakAuthGuard)
export class AuthController {
  @Get('me')
  me(@Req() request: { user: AuthenticatedUser }) {
    return request.user;
  }
}
