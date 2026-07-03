import { Module } from '@nestjs/common';

import { AppConfigModule } from '../config/app-config.module';
import { DatabaseModule } from '../database/database.module';
import { MlModule } from '../ml/ml.module';
import { DeepSeekClient } from './clients/deepseek.client';
import { PredictionController } from './controllers/prediction.controller';
import { PredictionService } from './services/prediction.service';

@Module({
  imports: [AppConfigModule, DatabaseModule, MlModule],
  controllers: [PredictionController],
  providers: [PredictionService, DeepSeekClient],
  exports: [PredictionService],
})
export class PredictionModule {}
