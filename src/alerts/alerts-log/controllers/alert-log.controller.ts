import { Controller, Get, Param, Query } from '@nestjs/common';

import { Roles } from '../../../auth/decorators/roles.decorator';
import type { AlertLogFilters } from '../../../common/types/contracts';
import { AlertLogService } from '../services/alert-log.service';

@Controller('alert-log')
@Roles('admin', 'analyst', 'viewer')
export class AlertLogController {
  constructor(private readonly alertLogService: AlertLogService) {}

  @Get()
  getLogs(@Query() query: AlertLogFilters) {
    return this.alertLogService.getLogs(query);
  }

  @Get(':id')
  getDetail(@Param('id') id: string) {
    return this.alertLogService.getDetail(id);
  }
}
