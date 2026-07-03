import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import {
  CanonicalOrderRecord,
  CustomerRetentionRecommendationResponse,
  PredictionResult,
} from '../../common/types/contracts';
import { OrdersRepository } from '../../database/repositories/orders.repository';
import { ML_MODEL_NAMES } from '../../ml/constants/ml-features';
import { FeatureEngineeringService } from '../../ml/services/feature-engineering.service';
import { MlService } from '../../ml/services/ml.service';
import { MlPredictionResponse } from '../../ml/types/ml-prediction-response.type';
import { DeepSeekClient } from '../clients/deepseek.client';

@Injectable()
export class PredictionService {
  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly mlService: MlService,
    private readonly featureEngineeringService: FeatureEngineeringService,
    private readonly deepSeekClient: DeepSeekClient,
  ) {}

  async getPredictivePrioritization(): Promise<PredictionResult[]> {
    const orders = await this.ordersRepository.findAll();

    if (orders.length === 0) {
      return [];
    }

    const eligible =
      this.featureEngineeringService.buildLateDeliveryVectors(orders);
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

  async getCustomerRetentionRecommendation(
    customerId: string,
  ): Promise<CustomerRetentionRecommendationResponse> {
    const customerOrders =
      await this.ordersRepository.findByCustomerId(customerId);

    if (customerOrders.length === 0) {
      throw new NotFoundException(
        `No se encontro informacion para el cliente ${customerId}.`,
      );
    }

    const sortedOrders = this.sortOrdersByDate(customerOrders);
    const latestOrder = sortedOrders[0];
    const clientName =
      this.resolveLatestTextValue(
        sortedOrders.map((order) => order.customerName ?? null),
      ) ?? customerId;
    const segment = this.resolveLatestTextValue(
      sortedOrders.map((order) => order.customerSegment ?? null),
    );
    const snapshot = this.buildCustomerSnapshot(customerOrders);
    const riskPrediction = await this.getCustomerRiskPrediction(customerOrders);
    const recentOrders = sortedOrders.slice(0, 5).map((order) => ({
      orderId: order.orderId,
      orderDate: order.orderDate,
      shippingMode: order.shippingMode,
      orderRegion: order.orderRegion,
      market: order.market,
      sales: order.sales,
      orderProfitPerOrder: order.orderProfitPerOrder,
      lateDeliveryRisk: order.lateDeliveryRisk,
      delayGapDays: this.calculateDelayGap(order),
    }));
    const recommendation =
      await this.deepSeekClient.generateCustomerRetentionRecommendation({
        customerId,
        clientName,
        segment,
        riskPrediction,
        snapshot,
        recentOrders,
      });

    return {
      customerId,
      clientName,
      segment,
      generatedAt: latestOrder.updatedAt ?? new Date().toISOString(),
      riskPrediction,
      snapshot,
      recentOrders,
      ...recommendation,
    };
  }

  private toPrediction(
    order: CanonicalOrderRecord,
    mlPrediction: MlPredictionResponse,
  ): PredictionResult {
    if (!('probability' in mlPrediction)) {
      throw new InternalServerErrorException(
        'Expected classification response from late-delivery model.',
      );
    }

    return {
      id: `prediction-${order.orderId}`,
      modelName: ML_MODEL_NAMES.lateDelivery,
      targetType: 'order',
      targetId: order.orderId,
      clientName:
        order.customerName ?? order.customerId ?? 'Cliente sin identificar',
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

  private async getCustomerRiskPrediction(
    orders: CanonicalOrderRecord[],
  ): Promise<CustomerRetentionRecommendationResponse['riskPrediction']> {
    const eligible =
      this.featureEngineeringService.buildCustomerDeteriorationVectors(orders);

    if (eligible.length === 0) {
      return {
        modelName: null,
        probability: null,
        riskLevel: null,
        mainFactor: null,
        baseRecommendation: null,
      };
    }

    const predictions = await this.mlService.predictBatch(
      [eligible[0].vector],
      ML_MODEL_NAMES.customerDeterioration,
    );

    if (predictions.length !== 1 || !('probability' in predictions[0])) {
      throw new InternalServerErrorException(
        'Expected a single classification response from customer-deterioration model.',
      );
    }

    return {
      modelName: ML_MODEL_NAMES.customerDeterioration,
      probability: predictions[0].probability,
      riskLevel: predictions[0].riskLevel,
      mainFactor: this.toCustomerMainFactorLabel(predictions[0].mainFactor),
      baseRecommendation: predictions[0].recommendation,
    };
  }

  private buildCustomerSnapshot(
    orders: CanonicalOrderRecord[],
  ): CustomerRetentionRecommendationResponse['snapshot'] {
    const delayedOrders = orders.filter(
      (order) => (order.lateDeliveryRisk ?? 0) > 0,
    );
    const profile =
      this.featureEngineeringService.buildCustomerProfiles(orders)[0];
    const lastOrderDate = this.sortOrdersByDate(orders)[0]?.orderDate ?? null;
    const daysSinceLastOrder = this.daysSince(lastOrderDate);
    const salesValues = orders
      .map((order) => order.sales)
      .filter((value): value is number => value !== null);
    const profitValues = orders
      .map((order) => order.orderProfitPerOrder)
      .filter((value): value is number => value !== null);
    const delayGaps = orders
      .map((order) => this.calculateDelayGap(order))
      .filter((value): value is number => value !== null);

    return {
      totalOrders: orders.length,
      delayedOrders: delayedOrders.length,
      delayedOrdersPercentage: this.toFixedNumber(
        orders.length === 0 ? 0 : (delayedOrders.length / orders.length) * 100,
      ),
      accumulatedDelays:
        profile?.accumulatedDelays ??
        orders.reduce((sum, order) => sum + (order.lateDeliveryRisk ?? 0), 0),
      averageDaysBetweenOrders: profile?.daysBetweenOrders ?? null,
      daysSinceLastOrder,
      lastOrderDate,
      totalSales: this.toFixedNumber(this.sumNumbers(salesValues)),
      averageSales: this.toFixedNumber(this.averageNumbers(salesValues)),
      averageProfitPerOrder: this.toFixedNumber(
        this.averageNumbers(profitValues),
      ),
      averageDelayGapDays:
        delayGaps.length > 0
          ? this.toFixedNumber(this.averageNumbers(delayGaps))
          : null,
      salesFromDelayedOrders: this.toFixedNumber(
        this.sumNumbers(
          delayedOrders
            .map((order) => order.sales)
            .filter((value): value is number => value !== null),
        ),
      ),
    };
  }

  private toCustomerMainFactorLabel(mainFactor: string): string {
    const labels: Record<string, string> = {
      retrasos_acumulados_cliente: 'retrasos acumulados del cliente',
      dias_entre_compras: 'tiempo entre compras',
      frecuencia_compra: 'frecuencia de compra',
      'Customer Segment': 'segmento del cliente',
    };

    return labels[mainFactor] ?? mainFactor;
  }

  private calculateDelayGap(order: CanonicalOrderRecord): number | null {
    if (
      order.daysShippingReal === null ||
      order.daysShipmentScheduled === null
    ) {
      return null;
    }
    return this.toFixedNumber(
      order.daysShippingReal - order.daysShipmentScheduled,
    );
  }

  private sortOrdersByDate(
    orders: CanonicalOrderRecord[],
  ): CanonicalOrderRecord[] {
    return [...orders].sort((left, right) => {
      const rightDate = this.toTimestamp(right.orderDate ?? right.updatedAt);
      const leftDate = this.toTimestamp(left.orderDate ?? left.updatedAt);
      return rightDate - leftDate;
    });
  }

  private resolveLatestTextValue(
    values: Array<string | null | undefined>,
  ): string | null {
    for (const value of values) {
      if (typeof value === 'string' && value.trim().length > 0) {
        return value.trim();
      }
    }
    return null;
  }

  private daysSince(value: string | null): number | null {
    const timestamp = this.toTimestamp(value);
    if (timestamp === 0) {
      return null;
    }
    return Math.max(Math.floor((Date.now() - timestamp) / 86400000), 0);
  }

  private toTimestamp(value: string | null | undefined): number {
    if (!value) {
      return 0;
    }
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? timestamp : 0;
  }

  private sumNumbers(values: number[]): number {
    return values.reduce((sum, value) => sum + value, 0);
  }

  private averageNumbers(values: number[]): number {
    if (values.length === 0) {
      return 0;
    }
    return this.sumNumbers(values) / values.length;
  }

  private toFixedNumber(value: number): number {
    return Number(value.toFixed(2));
  }
}
