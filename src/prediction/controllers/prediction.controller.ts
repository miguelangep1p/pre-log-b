import { Controller, Get, Param } from '@nestjs/common';

import { Roles } from '../../auth/decorators/roles.decorator';
import { PredictionService } from '../services/prediction.service';

@Controller('predictions')
@Roles('admin', 'analyst', 'viewer')
export class PredictionController {
  constructor(private readonly predictionService: PredictionService) {}

  @Get('prioritization')
  getPrioritization() {
    return this.predictionService.getPredictivePrioritization();
  }

  @Get('customers/:customerId/recommendation')
  getCustomerRecommendation(@Param('customerId') customerId: string) {
    return this.predictionService.getCustomerRetentionRecommendation(
      customerId,
    );
  }
}
