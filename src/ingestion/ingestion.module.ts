import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { IngestionController } from './controllers/ingestion.controller';
import { IngestionService } from './services/ingestion.service';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [IngestionController],
  providers: [IngestionService],
  exports: [IngestionService],
})
export class IngestionModule {}
