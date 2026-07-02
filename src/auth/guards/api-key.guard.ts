import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { AppConfigService } from '../../config/app-config.service';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly appConfigService: AppConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expectedApiKey = this.appConfigService.etlApiKey;
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
    }>();
    const requestApiKey = request.headers['x-api-key'];
    const apiKey = Array.isArray(requestApiKey)
      ? requestApiKey[0]
      : requestApiKey;

    if (!expectedApiKey || apiKey !== expectedApiKey) {
      throw new UnauthorizedException('Invalid API key');
    }

    return true;
  }
}
