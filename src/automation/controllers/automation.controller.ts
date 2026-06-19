import { Body, Controller, Get, Patch, Post } from '@nestjs/common';

import { Roles } from '../../auth/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { updateAutomationConfigSchema } from '../dto/update-automation-config.dto';
import type { UpdateAutomationConfigDto } from '../dto/update-automation-config.dto';
import { AutomationService } from '../services/automation.service';

@Controller('automation')
@Roles('admin', 'analyst')
export class AutomationController {
  constructor(private readonly automationService: AutomationService) {}

  @Get('config')
  getConfig() {
    return this.automationService.getConfig();
  }

  @Patch('config')
  updateConfig(
    @Body(new ZodValidationPipe(updateAutomationConfigSchema))
    body: UpdateAutomationConfigDto,
  ) {
    return this.automationService.updateConfig(body);
  }

  @Post('run-now')
  runNow() {
    return this.automationService.runNow();
  }

  @Get('history')
  getHistory() {
    return this.automationService.getHistory();
  }
}
