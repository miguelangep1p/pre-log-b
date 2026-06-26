import { Module } from '@nestjs/common';

import { DatabaseModule } from '../../database/database.module';
import { NotificationsModule } from '../../notifications/notifications.module';
import { PredictionModule } from '../../prediction/prediction.module';
import { AlertsModule } from '../alerts.module';
import { AlertLogController } from './controllers/alert-log.controller';
import { AlertDispatchStoreService } from './services/alert-dispatch-store.service';
import { AlertLogService } from './services/alert-log.service';

@Module({
  imports: [AlertsModule, PredictionModule, DatabaseModule, NotificationsModule],
  controllers: [AlertLogController],
  providers: [AlertLogService, AlertDispatchStoreService],
  exports: [AlertLogService],
})
export class AlertLogModule {}
