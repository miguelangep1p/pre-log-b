import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { AnalyticsModule } from './analytics/analytics.module';
import { AlertAnalyticsModule } from './alerts/alerts-analytics/alert-analytics.module';
import { AlertLogModule } from './alerts/alerts-log/alert-log.module';
import { AlertsModule } from './alerts/alerts.module';
import { AutomationModule } from './automation/automation.module';
import { AuthModule } from './auth/auth.module';
import { KeycloakAuthGuard } from './auth/guards/keycloak-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import { DatabaseModule } from './database/database.module';
import { DatasetsModule } from './datasets/datasets.module';
import { HealthModule } from './health/health.module';
import { IngestionModule } from './ingestion/ingestion.module';
import { MlModule } from './ml/ml.module';
import { PredictionModule } from './prediction/prediction.module';

@Module({
  imports: [
    AuthModule,
    DatabaseModule,
    DatasetsModule,
    IngestionModule,
    AnalyticsModule,
    MlModule,
    PredictionModule,
    AutomationModule,
    AlertsModule,
    AlertLogModule,
    AlertAnalyticsModule,
    HealthModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: KeycloakAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
