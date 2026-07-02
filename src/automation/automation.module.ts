import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { IngestionModule } from '../ingestion/ingestion.module';
import { AutomationController } from './controllers/automation.controller';
import { InternalEtlController } from './controllers/internal-etl.controller';
import { AutomationService } from './services/automation.service';

@Module({
  imports: [AuthModule, DatabaseModule, IngestionModule],
  controllers: [AutomationController, InternalEtlController],
  providers: [AutomationService],
})
export class AutomationModule {}
