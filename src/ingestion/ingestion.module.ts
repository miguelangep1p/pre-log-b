import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { StorageModule } from '../storage/storage.module';
import { IngestionController } from './controllers/ingestion.controller';
import { IngestionService } from './services/ingestion.service';

@Module({
  imports: [DatabaseModule, AuthModule, StorageModule],
  controllers: [IngestionController],
  providers: [IngestionService],
  exports: [IngestionService],
})
export class IngestionModule {}
