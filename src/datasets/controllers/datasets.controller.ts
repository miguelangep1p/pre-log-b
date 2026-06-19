import { Controller, Get, UseGuards } from '@nestjs/common';

import { Roles } from '../../auth/decorators/roles.decorator';
import { KeycloakAuthGuard } from '../../auth/guards/keycloak-auth.guard';
import { DatasetsService } from '../services/datasets.service';

@Controller('datasets')
@UseGuards(KeycloakAuthGuard)
export class DatasetsController {
  constructor(private readonly datasetsService: DatasetsService) {}

  @Get('current')
  @Roles('admin', 'analyst', 'viewer')
  getCurrent() {
    return this.datasetsService.getCurrentDataset();
  }

  @Get('uploads')
  @Roles('admin', 'analyst', 'viewer')
  listUploads() {
    return this.datasetsService.listUploads();
  }
}
