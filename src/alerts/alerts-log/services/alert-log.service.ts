import { Injectable, NotFoundException } from '@nestjs/common';

import {
  AlertConfig,
  AlertDetail,
  AlertLog,
  AlertLogFilters,
  PredictionResult,
  RiskLevel,
} from '../../../common/types/contracts';
import { OrdersRepository } from '../../../database/repositories/orders.repository';
import { PredictionService } from '../../../prediction/services/prediction.service';
import { AlertsService } from '../../services/alerts.service';

const RISK_WEIGHT: Record<RiskLevel, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

@Injectable()
export class AlertLogService {
  constructor(
    private readonly alertsService: AlertsService,
    private readonly predictionService: PredictionService,
    private readonly ordersRepository: OrdersRepository,
  ) {}

  async getLogs(filters: AlertLogFilters = {}): Promise<AlertLog[]> {
    return (await this.buildDetails())
      .filter((log) => this.matchesFilters(log, filters))
      .map(({ modelName, mainFactor, recommendation, timeline, ...log }) => log)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  async getDetail(id: string): Promise<AlertDetail> {
    const detail = (await this.buildDetails()).find((item) => item.id === id);
    if (!detail) {
      throw new NotFoundException(`Alert log ${id} not found`);
    }
    return detail;
  }

  async getAllDetails(): Promise<AlertDetail[]> {
    return (await this.buildDetails()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  private async buildDetails(): Promise<AlertDetail[]> {
    const configs = this.alertsService.getConfigs().filter((config) => config.active);
    const predictions = await this.predictionService.getPredictivePrioritization();
    const orders = await this.ordersRepository.findAll();
    const orderById = new Map(orders.map((order) => [order.orderId, order]));

    return predictions.flatMap((prediction, index) => {
      const config = this.pickConfig(prediction, configs);
      if (!config || !this.crossesThreshold(prediction.riskLevel, config.riskThreshold)) {
        return [];
      }

      const createdAt = new Date(Date.now() - index * 3600000).toISOString();
      const status = this.toStatus(index, prediction.riskLevel);
      const order = prediction.orderId ? orderById.get(prediction.orderId) : undefined;

      return [
        {
          id: `alert-${prediction.id}`,
          clientName: order?.customerName ?? prediction.clientName,
          clientPhone: order?.customerPhone ?? null,
          orderId: prediction.orderId,
          alertType: config.alertType,
          riskLevel: prediction.riskLevel,
          probability: prediction.probability,
          channel: config.channel,
          message: this.renderMessage(config, prediction),
          status,
          createdAt,
          modelName: prediction.modelName,
          mainFactor: prediction.mainFactor,
          recommendation: prediction.recommendation,
          timeline: this.buildTimeline(createdAt, status),
        },
      ];
    });
  }

  private pickConfig(prediction: PredictionResult, configs: AlertConfig[]) {
    if (prediction.mainFactor === 'retraso acumulado') {
      return configs.find((item) => item.id === 'delay-accumulation') ?? configs[0];
    }
    if (prediction.targetType === 'client') {
      return configs.find((item) => item.id === 'customer-deterioration') ?? configs[0];
    }
    if (prediction.riskLevel === 'critical') {
      return configs.find((item) => item.id === 'critical-client') ?? configs[0];
    }
    return configs.find((item) => item.id === 'late-delivery') ?? configs[0];
  }

  private crossesThreshold(riskLevel: RiskLevel, threshold: Exclude<RiskLevel, 'low'>) {
    return RISK_WEIGHT[riskLevel] >= RISK_WEIGHT[threshold];
  }

  private renderMessage(config: AlertConfig, prediction: PredictionResult) {
    return config.template.body
      .replaceAll('{{cliente}}', prediction.clientName)
      .replaceAll('{{pedido}}', prediction.orderId ?? prediction.targetId)
      .replaceAll('{{nivel_riesgo}}', prediction.riskLevel)
      .replaceAll('{{probabilidad}}', String(Math.round(prediction.probability * 100)))
      .replaceAll('{{fecha_estimada}}', new Date().toISOString().slice(0, 10))
      .replaceAll('{{dias_retraso}}', prediction.riskLevel === 'critical' ? '5' : '2')
      .replaceAll('{{factor_principal}}', prediction.mainFactor)
      .replaceAll('{{recomendacion}}', prediction.recommendation);
  }

  private toStatus(index: number, riskLevel: RiskLevel): AlertLog['status'] {
    if (riskLevel === 'critical' && index % 4 === 0) return 'fallido';
    if (index % 5 === 0) return 'leido';
    if (index % 3 === 0) return 'enviado';
    return 'pendiente';
  }

  private buildTimeline(createdAt: string, status: AlertLog['status']) {
    const base = Date.parse(createdAt);
    const timeline = [
      { event: 'Alerta generada', timestamp: new Date(base).toISOString() },
      { event: 'Mensaje preparado', timestamp: new Date(base + 60000).toISOString() },
    ];

    if (status === 'enviado' || status === 'leido') {
      timeline.push({ event: 'Mensaje enviado', timestamp: new Date(base + 120000).toISOString() });
    }
    if (status === 'leido') {
      timeline.push({ event: 'Mensaje leido', timestamp: new Date(base + 420000).toISOString() });
    }
    if (status === 'fallido') {
      timeline.push({ event: 'Envio fallido', timestamp: new Date(base + 120000).toISOString() });
    }

    return timeline;
  }

  private matchesFilters(log: AlertDetail, filters: AlertLogFilters) {
    if (filters.status && filters.status !== 'todos' && log.status !== filters.status) return false;
    if (filters.alertType && filters.alertType !== 'todos' && log.alertType !== filters.alertType) return false;
    if (filters.riskLevel && filters.riskLevel !== 'todos' && log.riskLevel !== filters.riskLevel) return false;
    if (filters.client && !log.clientName.toLowerCase().includes(filters.client.toLowerCase())) return false;
    return true;
  }
}
