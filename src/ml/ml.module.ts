import { Module } from '@nestjs/common';

import { AppConfigModule } from '../config/app-config.module';
import { FastApiMlClient } from './clients/fastapi-ml.client';
import { MlService } from './services/ml.service';

@Module({
  imports: [AppConfigModule],
  providers: [FastApiMlClient, MlService],
  exports: [FastApiMlClient, MlService],
})
export class MlModule {}
