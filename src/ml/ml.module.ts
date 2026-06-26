import { Module } from '@nestjs/common';

import { AppConfigModule } from '../config/app-config.module';
import { FastApiMlClient } from './clients/fastapi-ml.client';
import { FeatureEngineeringService } from './services/feature-engineering.service';
import { MlService } from './services/ml.service';

@Module({
  imports: [AppConfigModule],
  providers: [FastApiMlClient, MlService, FeatureEngineeringService],
  exports: [FastApiMlClient, MlService, FeatureEngineeringService],
})
export class MlModule {}
