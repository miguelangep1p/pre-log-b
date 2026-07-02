import {
  BadRequestException,
  Controller,
  Get,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

import { Public } from '../../auth/decorators/public.decorator';
import { ApiKeyGuard } from '../../auth/guards/api-key.guard';
import { AuthenticatedUser } from '../../common/types/contracts';
import { IngestionService } from '../../ingestion/services/ingestion.service';
import { AutomationService } from '../services/automation.service';

@Public()
@Controller('internal/etl')
@UseGuards(ApiKeyGuard)
export class InternalEtlController {
  private readonly serviceUser: AuthenticatedUser = {
    sub: 'n8n-etl',
    email: 'n8n-etl@internal.local',
    name: 'n8n ETL',
    preferredUsername: 'n8n-etl',
    roles: ['admin'],
  };

  constructor(
    private readonly automationService: AutomationService,
    private readonly ingestionService: IngestionService,
  ) {}

  @Get('automation-status')
  async getAutomationStatus() {
    const config = await this.automationService.getConfig();

    return {
      enabled: config.active,
      frequency: config.frequency,
      scheduledTime: config.scheduledTime,
      customCron: config.customCron,
      lastRunStatus: config.lastRunStatus,
      lastRunAt: config.lastRunAt,
    };
  }

  @Post('datasets/uploads')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 50 * 1024 * 1024,
      },
    }),
  )
  uploadDataset(@UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    return this.ingestionService.ingestFile(file, this.serviceUser);
  }
}
