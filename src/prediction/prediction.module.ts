import { Module } from '@nestjs/common';

import { DatabaseModule } from '../database/database.module';
import { MlModule } from '../ml/ml.module';
import { PredictionController } from './controllers/prediction.controller';
import { PredictionService } from './services/prediction.service';

@Module({
  imports: [DatabaseModule, MlModule],
  controllers: [PredictionController],
  providers: [PredictionService],
  exports: [PredictionService],
})
export class PredictionModule {}
