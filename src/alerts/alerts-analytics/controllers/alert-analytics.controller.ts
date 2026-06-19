import { Controller, Get } from '@nestjs/common';

import { Roles } from '../../../auth/decorators/roles.decorator';
import { AlertAnalyticsService } from '../services/alert-analytics.service';

@Controller('alert-analytics')
@Roles('admin', 'analyst', 'viewer')
export class AlertAnalyticsController {
  constructor(private readonly alertAnalyticsService: AlertAnalyticsService) {}

  @Get()
  getAnalytics() {
    return this.alertAnalyticsService.getAnalytics();
  }
}
