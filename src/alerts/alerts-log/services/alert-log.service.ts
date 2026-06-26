import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import {
  AlertChannel,
  AlertConfig,
  AlertDetail,
  AlertDispatchChannelResults,
  AlertDispatchResponse,
  AlertEventTimeline,
  AlertLog,
  AlertLogFilters,
  PredictionResult,
  RiskLevel,
} from '../../../common/types/contracts';
import { OrdersRepository } from '../../../database/repositories/orders.repository';
import { AlertDispatchService } from '../../../notifications/services/alert-dispatch.service';
import { TemplateRendererService } from '../../../notifications/services/template-renderer.service';
import { PredictionService } from '../../../prediction/services/prediction.service';
import { AlertsService } from '../../services/alerts.service';
import { AlertDispatchStoreService } from './alert-dispatch-store.service';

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
    private readonly templateRenderer: TemplateRendererService,
    private readonly alertDispatchService: AlertDispatchService,
    private readonly dispatchStore: AlertDispatchStoreService,
  ) {}

  async getLogs(filters: AlertLogFilters = {}): Promise<AlertLog[]> {
    return (await this.buildDetails())
      .filter((log) => this.matchesFilters(log, filters))
      .map(
        ({
          modelName,
          mainFactor,
          recommendation,
          timeline,
          configId,
          dispatchResults,
          testDestinationEmail,
          testDestinationPhone,
          whatsappTemplateName,
          whatsappTemplatePreview,
          ...log
        }) => log,
      )
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  async getDetail(id: string): Promise<AlertDetail> {
    const detail = (await this.buildDetails()).find((item) => item.id === id);
    if (!detail) {
      throw new NotFoundException(`Alert log ${id} not found`);
    }
    return detail;
  }

  async dispatch(id: string, channel: 'email' | 'whatsapp', phone?: string): Promise<AlertDispatchResponse> {
    const detail = await this.getDetail(id);
    const config = this.alertsService.getById(detail.configId);
    const emailSettings = this.alertsService.getEmailSettings();
    const emailContent = this.templateRenderer.renderEmail(emailSettings.subject, emailSettings.body, {
      clientName: detail.clientName,
      orderId: detail.orderId,
      alertType: detail.alertType,
      riskLevel: detail.riskLevel,
      probability: detail.probability,
      mainFactor: detail.mainFactor,
      recommendation: detail.recommendation,
    });
    const outcome = await this.alertDispatchService.dispatchChannel(
      {
        alertType: detail.alertType,
        clientName: detail.clientName,
        emailSubject: emailContent.subject,
        emailBody: emailContent.body,
      },
      channel,
      phone,
    );
    const stored = this.dispatchStore.get(id);
    const mergedResults: AlertDispatchChannelResults = {
      ...stored?.dispatchResults,
      ...outcome.results,
    };
    const destinations = this.alertDispatchService.getTestDestinations();
    const timeline = this.appendChannelTimeline(
      stored?.timeline ?? this.buildDefaultTimeline(detail.createdAt),
      channel,
      outcome.results,
    );
    const status = this.resolveDispatchStatus(config.channel, mergedResults);
    const whatsappTemplateName = outcome.whatsappTemplateName ?? stored?.whatsappTemplateName;
    const whatsappTemplatePreview = outcome.whatsappTemplatePreview ?? stored?.whatsappTemplatePreview;

    this.dispatchStore.set(id, {
      status,
      timeline,
      dispatchedAt: new Date().toISOString(),
      dispatchResults: mergedResults,
      testDestinationEmail: destinations.testDestinationEmail,
      testDestinationPhone: phone ?? destinations.testDestinationPhone,
      whatsappTemplateName,
      whatsappTemplatePreview,
    });

    const channelResult = channel === 'email' ? mergedResults.email : mergedResults.whatsapp;
    if (!channelResult?.ok) {
      throw new BadRequestException(channelResult?.error ?? 'No se pudo enviar la alerta');
    }

    return {
      alertId: id,
      message: detail.message,
      status,
      results: mergedResults,
      testDestinationEmail: destinations.testDestinationEmail,
      testDestinationPhone: phone ?? destinations.testDestinationPhone,
      whatsappTemplateName,
      whatsappTemplatePreview,
    };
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
      const order = prediction.orderId ? orderById.get(prediction.orderId) : undefined;

      return [
        this.applyDispatchOverlay({
          id: `alert-${prediction.id}`,
          configId: config.id,
          clientName: order?.customerName ?? prediction.clientName,
          clientPhone: order?.customerPhone ?? null,
          orderId: prediction.orderId,
          alertType: config.alertType,
          riskLevel: prediction.riskLevel,
          probability: prediction.probability,
          channel: config.channel,
          message: this.templateRenderer.render(config, prediction),
          status: 'pendiente',
          createdAt,
          modelName: prediction.modelName,
          mainFactor: prediction.mainFactor,
          recommendation: prediction.recommendation,
          timeline: this.buildDefaultTimeline(createdAt),
        }),
      ];
    });
  }

  private applyDispatchOverlay(detail: AlertDetail): AlertDetail {
    const destinations = this.alertDispatchService.getTestDestinations();
    const withDestinations: AlertDetail = {
      ...detail,
      testDestinationEmail: destinations.testDestinationEmail,
      testDestinationPhone: destinations.testDestinationPhone,
    };
    const stored = this.dispatchStore.get(detail.id);
    if (!stored) {
      return withDestinations;
    }

    return {
      ...withDestinations,
      status: stored.status,
      timeline: stored.timeline,
      dispatchResults: stored.dispatchResults,
      testDestinationEmail: stored.testDestinationEmail ?? withDestinations.testDestinationEmail,
      testDestinationPhone: stored.testDestinationPhone ?? withDestinations.testDestinationPhone,
      whatsappTemplateName: stored.whatsappTemplateName,
      whatsappTemplatePreview: stored.whatsappTemplatePreview,
    };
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

  private buildDefaultTimeline(createdAt: string) {
    const base = Date.parse(createdAt);
    return [
      { event: 'Alerta generada', timestamp: new Date(base).toISOString() },
      { event: 'Mensaje preparado', timestamp: new Date(base + 60000).toISOString() },
    ];
  }

  private appendChannelTimeline(
    timeline: AlertEventTimeline[],
    channel: 'email' | 'whatsapp',
    results: AlertDispatchChannelResults,
  ) {
    const stamp = () => new Date().toISOString();
    const next = [...timeline];

    if (channel === 'email') {
      next.push({ event: 'Intento envío correo', timestamp: stamp() });
      next.push({
        event: results.email?.ok ? 'Correo enviado' : 'Error correo',
        timestamp: stamp(),
      });
      return next;
    }

    next.push({ event: 'Intento envío plantilla WhatsApp', timestamp: stamp() });
    next.push({
      event: results.whatsapp?.ok ? 'Plantilla WhatsApp enviada' : 'Error plantilla WhatsApp',
      timestamp: stamp(),
    });
    return next;
  }

  private resolveDispatchStatus(configChannel: AlertChannel, results: AlertDispatchChannelResults): AlertLog['status'] {
    const required: Array<'email' | 'whatsapp'> = [];
    if (configChannel === 'email' || configChannel === 'both') required.push('email');
    if (configChannel === 'whatsapp' || configChannel === 'both') required.push('whatsapp');

    const attempted = required.filter((item) => results[item] !== undefined);
    if (attempted.length === 0) return 'pendiente';
    if (attempted.some((item) => results[item]?.ok === false)) return 'fallido';
    if (attempted.length < required.length) return 'pendiente';
    return 'enviado';
  }

  private matchesFilters(log: AlertDetail, filters: AlertLogFilters) {
    if (filters.status && filters.status !== 'todos' && log.status !== filters.status) return false;
    if (filters.alertType && filters.alertType !== 'todos' && log.alertType !== filters.alertType) return false;
    if (filters.riskLevel && filters.riskLevel !== 'todos' && log.riskLevel !== filters.riskLevel) return false;
    if (filters.client && !log.clientName.toLowerCase().includes(filters.client.toLowerCase())) return false;
    return true;
  }
}
