import { Injectable } from '@nestjs/common';

import { CanonicalOrderRecord, PredictionResult, RiskLevel } from '../../common/types/contracts';
import { OrdersRepository } from '../../database/repositories/orders.repository';

@Injectable()
export class PredictionService {
  constructor(private readonly ordersRepository: OrdersRepository) {}

  async getPredictivePrioritization(): Promise<PredictionResult[]> {
    const orders = await this.ordersRepository.findAll();

    if (orders.length === 0) {
      return this.fallbackPredictions();
    }

    return orders
      .map((order) => this.toPrediction(order))
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 20);
  }

  private toPrediction(order: CanonicalOrderRecord): PredictionResult {
    const delayDelta = (order.daysShippingReal ?? 0) - (order.daysShipmentScheduled ?? 0);
    const financialExposure = Math.max(order.benefitPerOrder ?? 0, 0);
    const delayScore = order.lateDeliveryRisk === 1 ? 0.45 : 0.08;
    const deltaScore = Math.min(Math.max(delayDelta, 0) * 0.08, 0.32);
    const exposureScore = Math.min(financialExposure / 1000, 0.18);
    const probability = Number(Math.min(delayScore + deltaScore + exposureScore, 0.98).toFixed(2));
    const riskLevel = this.toRiskLevel(probability);

    return {
      id: `prediction-${order.orderId}`,
      modelName: 'Modelo combinado de riesgo logistico',
      targetType: 'order',
      targetId: order.orderId,
      clientName: order.customerId ?? 'Cliente sin identificar',
      orderId: order.orderId,
      probability,
      riskLevel,
      mainFactor: this.getMainFactor(order, delayDelta, financialExposure),
      recommendation: this.getRecommendation(riskLevel),
      createdAt: order.updatedAt ?? new Date().toISOString(),
    };
  }

  private toRiskLevel(probability: number): RiskLevel {
    if (probability >= 0.85) return 'critical';
    if (probability >= 0.68) return 'high';
    if (probability >= 0.42) return 'medium';
    return 'low';
  }

  private getMainFactor(order: CanonicalOrderRecord, delayDelta: number, financialExposure: number) {
    if (delayDelta >= 4) return 'retraso acumulado';
    if ((order.lateDeliveryRisk ?? 0) === 1) return 'historial de incidencias';
    if (financialExposure > 250) return 'impacto financiero';
    return 'pedidos afectados';
  }

  private getRecommendation(riskLevel: RiskLevel) {
    if (riskLevel === 'critical') {
      return 'Escalar seguimiento operativo y contactar al cliente antes del vencimiento.';
    }
    if (riskLevel === 'high') {
      return 'Priorizar despacho y activar monitoreo del pedido en la siguiente corrida.';
    }
    if (riskLevel === 'medium') {
      return 'Mantener observacion y validar disponibilidad logistica.';
    }
    return 'Continuar monitoreo regular.';
  }

  private fallbackPredictions(): PredictionResult[] {
    return [
      {
        id: 'prediction-demo-1',
        modelName: 'Modelo combinado de riesgo logistico',
        targetType: 'order',
        targetId: 'DEMO-1001',
        clientName: 'Cliente demostracion',
        orderId: 'DEMO-1001',
        probability: 0.91,
        riskLevel: 'critical',
        mainFactor: 'retraso acumulado',
        recommendation: 'Escalar seguimiento operativo y contactar al cliente antes del vencimiento.',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'prediction-demo-2',
        modelName: 'Modelo de deterioro del cliente',
        targetType: 'client',
        targetId: 'CLIENT-DEMO',
        clientName: 'Cliente recurrente',
        probability: 0.73,
        riskLevel: 'high',
        mainFactor: 'historial de incidencias',
        recommendation: 'Revisar ultimos pedidos y activar comunicacion preventiva.',
        createdAt: new Date().toISOString(),
      },
    ];
  }
}
