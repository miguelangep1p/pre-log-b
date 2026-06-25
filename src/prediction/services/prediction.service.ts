import { Injectable, InternalServerErrorException } from '@nestjs/common';

import { getOrderAvailability } from '../../common/utils/coverage';
import { CanonicalOrderRecord, PredictionResult } from '../../common/types/contracts';
import { OrdersRepository } from '../../database/repositories/orders.repository';
import { MlService } from '../../ml/services/ml.service';
import { FeatureVectorPayload } from '../../ml/types/feature-vector.type';
import { MlPredictionResponse } from '../../ml/types/ml-prediction-response.type';

const LATE_DELIVERY_MODEL_NAME = 'late-delivery-rf';

@Injectable()
export class PredictionService {
  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly mlService: MlService,
  ) {}

  async getPredictivePrioritization(): Promise<PredictionResult[]> {
    const orders = await this.ordersRepository.findAll();

    if (orders.length === 0) {
      return this.fallbackPredictions();
    }

    const eligibleOrders = orders.filter((order) => getOrderAvailability(order).lateDelivery);
    if (eligibleOrders.length === 0) {
      return [];
    }

    const vectors = eligibleOrders.map((order) => this.toLateDeliveryVector(order));
    const predictions = await this.mlService.predictBatch(vectors, LATE_DELIVERY_MODEL_NAME);
    if (predictions.length !== eligibleOrders.length) {
      throw new InternalServerErrorException(
        'FastAPI ML response size does not match the requested late-delivery batch.',
      );
    }

    return eligibleOrders
      .map((order, index) => this.toPrediction(order, predictions[index]))
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 20);
  }

  private toLateDeliveryVector(order: CanonicalOrderRecord): FeatureVectorPayload {
    return {
      entityType: 'order',
      entityId: order.orderId,
      features: {
        'Days for shipment (scheduled)': order.daysShipmentScheduled!,
        'Order Region': order.orderRegion!,
        Market: order.market!,
        'Shipping Mode': order.shippingMode!,
      },
    };
  }

  private toPrediction(order: CanonicalOrderRecord, mlPrediction: MlPredictionResponse): PredictionResult {
    return {
      id: `prediction-${order.orderId}`,
      modelName: LATE_DELIVERY_MODEL_NAME,
      targetType: 'order',
      targetId: order.orderId,
      clientName: order.customerId ?? 'Cliente sin identificar',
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

  private fallbackPredictions(): PredictionResult[] {
    return [
      {
        id: 'prediction-demo-1',
        modelName: LATE_DELIVERY_MODEL_NAME,
        targetType: 'order',
        targetId: 'DEMO-1001',
        clientName: 'Cliente demostracion',
        orderId: 'DEMO-1001',
        probability: 0.91,
        riskLevel: 'critical',
        mainFactor: 'Days for shipment (scheduled)',
        recommendation: 'Escalar seguimiento operativo y contactar al cliente antes del vencimiento.',
        createdAt: new Date().toISOString(),
      },
    ];
  }
}
