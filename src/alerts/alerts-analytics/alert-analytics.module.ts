import { Module } from '@nestjs/common';

import { AlertLogModule } from '../alerts-log/alert-log.module';
import { AlertAnalyticsController } from './controllers/alert-analytics.controller';
import { AlertAnalyticsService } from './services/alert-analytics.service';

@Module({
  imports: [AlertLogModule],
  controllers: [AlertAnalyticsController],
  providers: [AlertAnalyticsService],
})
export class AlertAnalyticsModule {}
