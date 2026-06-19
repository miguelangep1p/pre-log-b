import { BadRequestException, Controller, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

import { Roles } from '../../auth/decorators/roles.decorator';
import { KeycloakAuthGuard } from '../../auth/guards/keycloak-auth.guard';
import { AuthenticatedUser } from '../../common/types/contracts';
import { IngestionService } from '../services/ingestion.service';

@Controller('datasets')
@UseGuards(KeycloakAuthGuard)
export class IngestionController {
  constructor(private readonly ingestionService: IngestionService) {}

  @Post('uploads')
  @Roles('admin', 'analyst')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 50 * 1024 * 1024,
      },
    }),
  )
  async uploadDataset(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() request: { user: AuthenticatedUser },
  ) {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    return this.ingestionService.ingestFile(file, request.user);
  }
}
