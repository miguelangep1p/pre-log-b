import { Controller, Get, Query, UseGuards } from '@nestjs/common';

import { Roles } from '../../auth/decorators/roles.decorator';
import { KeycloakAuthGuard } from '../../auth/guards/keycloak-auth.guard';
import { AnalyticsService } from '../services/analytics.service';

@Controller('analytics')
@UseGuards(KeycloakAuthGuard)
@Roles('admin', 'analyst', 'viewer')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('dashboard')
  getDashboard() {
    return this.analyticsService.getDashboard();
  }

  @Get('late-delivery')
  getLateDelivery(@Query() query: Record<string, string | undefined>) {
    return this.analyticsService.getLateDelivery(query);
  }

  @Get('financial-impact')
  getFinancialImpact(@Query() query: Record<string, string | undefined>) {
    return this.analyticsService.getFinancialImpact(query);
  }

  @Get('customer-deterioration')
  getCustomerDeterioration(@Query() query: Record<string, string | undefined>) {
    return this.analyticsService.getCustomerDeterioration(query);
  }
}
