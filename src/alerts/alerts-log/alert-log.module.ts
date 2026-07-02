import { Module } from '@nestjs/common';

import { AnalyticsModule } from '../../analytics/analytics.module';
import { DatabaseModule } from '../../database/database.module';
import { NotificationsModule } from '../../notifications/notifications.module';
import { AlertsModule } from '../alerts.module';
import { AlertLogController } from './controllers/alert-log.controller';
import { AlertLogStoreService } from './services/alert-log-store.service';
import { AlertLogService } from './services/alert-log.service';

@Module({
  imports: [AlertsModule, AnalyticsModule, DatabaseModule, NotificationsModule],
  controllers: [AlertLogController],
  providers: [AlertLogService, AlertLogStoreService],
  exports: [AlertLogService],
})
export class AlertLogModule {}
