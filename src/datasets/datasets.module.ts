import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { DatasetsController } from './controllers/datasets.controller';
import { DatasetsService } from './services/datasets.service';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [DatasetsController],
  providers: [DatasetsService],
  exports: [DatasetsService],
})
export class DatasetsModule {}
