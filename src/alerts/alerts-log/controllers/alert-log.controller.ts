import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';

import { Roles } from '../../../auth/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import type { AlertLogFilters } from '../../../common/types/contracts';
import { alertDispatchSchema } from '../dto/alert-dispatch.dto';
import type { AlertDispatchDto } from '../dto/alert-dispatch.dto';
import { updateAlertStateSchema } from '../dto/update-alert-state.dto';
import type { UpdateAlertStateDto } from '../dto/update-alert-state.dto';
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

  @Post(':id/dispatch')
  @Roles('admin', 'analyst')
  dispatch(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(alertDispatchSchema)) body: AlertDispatchDto,
  ) {
    return this.alertLogService.dispatch(id, body.channel, body.phone);
  }

  @Patch(':id/state')
  @Roles('admin', 'analyst')
  updateState(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateAlertStateSchema)) body: UpdateAlertStateDto,
  ) {
    return this.alertLogService.updateState(id, body);
  }
}
