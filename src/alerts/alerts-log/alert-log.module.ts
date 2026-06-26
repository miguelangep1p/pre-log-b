import { Module } from '@nestjs/common';

import { DatabaseModule } from '../../database/database.module';
import { PredictionModule } from '../../prediction/prediction.module';
import { AlertsModule } from '../alerts.module';
import { AlertLogController } from './controllers/alert-log.controller';
import { AlertLogService } from './services/alert-log.service';

@Module({
  imports: [AlertsModule, PredictionModule, DatabaseModule],
  controllers: [AlertLogController],
  providers: [AlertLogService],
  exports: [AlertLogService],
})
export class AlertLogModule {}
