import { Controller, Get } from '@nestjs/common';

import { Public } from '../../auth/decorators/public.decorator';
import { HealthService } from '../services/health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @Public()
  getHealth() {
    return this.healthService.getHealth();
  }
}
