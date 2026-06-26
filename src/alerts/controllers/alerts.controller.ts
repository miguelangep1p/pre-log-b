import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';

import { Roles } from '../../auth/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { updateAlertEmailSettingsSchema } from '../dto/update-alert-email-settings.dto';
import type { UpdateAlertEmailSettingsDto } from '../dto/update-alert-email-settings.dto';
import { updateAlertConfigSchema } from '../dto/update-alert-config.dto';
import type { UpdateAlertConfigDto } from '../dto/update-alert-config.dto';
import { updateAlertTemplateSchema } from '../dto/update-alert-template.dto';
import type { UpdateAlertTemplateDto } from '../dto/update-alert-template.dto';
import { AlertsService } from '../services/alerts.service';

@Controller('alerts')
@Roles('admin', 'analyst')
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  @Get('configs')
  getConfigs() {
    return this.alertsService.getConfigs();
  }

  @Get('email-settings')
  getEmailSettings() {
    return this.alertsService.getEmailSettings();
  }

  @Patch('email-settings')
  saveEmailSettings(
    @Body(new ZodValidationPipe(updateAlertEmailSettingsSchema)) body: UpdateAlertEmailSettingsDto,
  ) {
    return this.alertsService.saveEmailSettings(body);
  }

  @Patch('configs/:id')
  updateConfig(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateAlertConfigSchema)) body: UpdateAlertConfigDto,
  ) {
    return this.alertsService.updateConfig(id, body);
  }

  @Post('configs/:id/toggle')
  toggleConfig(@Param('id') id: string) {
    return this.alertsService.toggleConfig(id);
  }

  @Patch('templates/:id')
  saveTemplate(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateAlertTemplateSchema)) body: UpdateAlertTemplateDto,
  ) {
    return this.alertsService.saveTemplate(id, body.body);
  }
}
