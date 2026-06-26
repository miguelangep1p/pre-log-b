import { Injectable, InternalServerErrorException } from '@nestjs/common';

import { CanonicalOrderRecord, PredictionResult } from '../../common/types/contracts';
import { OrdersRepository } from '../../database/repositories/orders.repository';
import { ML_MODEL_NAMES } from '../../ml/constants/ml-features';
import { FeatureEngineeringService } from '../../ml/services/feature-engineering.service';
import { MlService } from '../../ml/services/ml.service';
import { MlPredictionResponse } from '../../ml/types/ml-prediction-response.type';

@Injectable()
export class PredictionService {
  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly mlService: MlService,
    private readonly featureEngineeringService: FeatureEngineeringService,
  ) {}

  async getPredictivePrioritization(): Promise<PredictionResult[]> {
    const orders = await this.ordersRepository.findAll();

    if (orders.length === 0) {
      return [];
    }

    const eligible = this.featureEngineeringService.buildLateDeliveryVectors(orders);
    if (eligible.length === 0) {
      return [];
    }

    const predictions = await this.mlService.predictBatch(
      eligible.map((item) => item.vector),
      ML_MODEL_NAMES.lateDelivery,
    );
    if (predictions.length !== eligible.length) {
      throw new InternalServerErrorException(
        'FastAPI ML response size does not match the requested late-delivery batch.',
      );
    }

    return eligible
      .map((item, index) => this.toPrediction(item.order, predictions[index]))
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 20);
  }

  private toPrediction(order: CanonicalOrderRecord, mlPrediction: MlPredictionResponse): PredictionResult {
    if (!('probability' in mlPrediction)) {
      throw new InternalServerErrorException('Expected classification response from late-delivery model.');
    }

    return {
      id: `prediction-${order.orderId}`,
      modelName: ML_MODEL_NAMES.lateDelivery,
      targetType: 'order',
      targetId: order.orderId,
      clientName: order.customerName ?? order.customerId ?? 'Cliente sin identificar',
      orderId: order.orderId,
      probability: mlPrediction.probability,
      riskLevel: mlPrediction.riskLevel,
      mainFactor: this.toMainFactorLabel(mlPrediction.mainFactor),
      recommendation: mlPrediction.recommendation,
      createdAt: order.updatedAt ?? new Date().toISOString(),
    };
  }

  private toMainFactorLabel(mainFactor: string): string {
    const labels: Record<string, string> = {
      'Days for shipment (scheduled)': 'retraso acumulado',
      'Order Region': 'region del pedido',
      Market: 'mercado',
      'Shipping Mode': 'modo de envio',
    };

    return labels[mainFactor] ?? mainFactor;
  }
}
