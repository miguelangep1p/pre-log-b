import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { AnalyticsService } from '../../../analytics/services/analytics.service';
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
import { ML_MODEL_NAMES } from '../../../ml/constants/ml-features';
import { AlertDispatchService } from '../../../notifications/services/alert-dispatch.service';
import { TemplateRendererService } from '../../../notifications/services/template-renderer.service';
import { AlertsService } from '../../services/alerts.service';
import type { UpdateAlertStateDto } from '../dto/update-alert-state.dto';
import {
  AlertLogStoreService,
  StoredAlertLogEntry,
} from './alert-log-store.service';

type LateDeliverySnapshot = Awaited<
  ReturnType<AnalyticsService['getLateDelivery']>
>;
type FinancialImpactSnapshot = Awaited<
  ReturnType<AnalyticsService['getFinancialImpact']>
>;
type CustomerDeteriorationSnapshot = Awaited<
  ReturnType<AnalyticsService['getCustomerDeterioration']>
>;

interface AlertCandidate extends AlertDetail {
  sourceActive: boolean;
}

const SYNC_PAGE_SIZE = '10000';

@Injectable()
export class AlertLogService {
  constructor(
    private readonly alertsService: AlertsService,
    private readonly analyticsService: AnalyticsService,
    private readonly ordersRepository: OrdersRepository,
    private readonly templateRenderer: TemplateRendererService,
    private readonly alertDispatchService: AlertDispatchService,
    private readonly logStore: AlertLogStoreService,
  ) {}

  async getLogs(filters: AlertLogFilters = {}): Promise<AlertLog[]> {
    return (await this.syncAndGetDetails())
      .filter((log) => this.matchesFilters(log, filters))
      .map(
        ({
          configId,
          modelName,
          mainFactor,
          recommendation,
          timeline,
          dispatchResults,
          ...log
        }) => log,
      )
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  async getDetail(id: string): Promise<AlertDetail> {
    const detail = (await this.syncAndGetDetails()).find(
      (item) => item.id === id,
    );
    if (!detail) {
      throw new NotFoundException(`Alert log ${id} not found`);
    }
    return detail;
  }

  async dispatch(
    id: string,
    channel: 'email' | 'whatsapp',
    phone?: string,
  ): Promise<AlertDispatchResponse> {
    const detail = await this.getDetail(id);
    const config = this.alertsService.getById(detail.configId);
    const emailSettings = this.alertsService.getEmailSettings();
    const emailContent = this.templateRenderer.renderEmail(
      emailSettings.subject,
      emailSettings.body,
      {
        alertCode: detail.alertCode,
        sourceModule: detail.sourceModule,
        clientName: detail.clientName,
        orderId: detail.orderId,
        alertType: detail.alertType,
        riskLevel: detail.riskLevel,
        probability: detail.probability,
        modelName: detail.modelName,
        dispatchStatus: detail.dispatchStatus,
        operationalStatus: detail.operationalStatus,
        mainFactor: detail.mainFactor,
        recommendation: detail.recommendation,
        generatedAt: detail.createdAt,
      },
    );

    const outcome = await this.alertDispatchService.dispatchChannel(
      {
        alertType: detail.alertType,
        clientName: detail.clientName,
        emailSubject: emailContent.subject,
        emailBody: emailContent.body,
        emailHtml: emailContent.html,
      },
      channel,
      phone,
    );

    const persisted = this.requireStored(id);
    const mergedResults: AlertDispatchChannelResults = {
      ...persisted.dispatchResults,
      ...outcome.results,
    };
    const destinations = this.alertDispatchService.getTestDestinations();
    const dispatchStatus = this.resolveDispatchStatus(
      config.channel,
      mergedResults,
    );
    const now = new Date().toISOString();
    const channelResult =
      channel === 'email' ? mergedResults.email : mergedResults.whatsapp;
    const updated: StoredAlertLogEntry = {
      ...persisted,
      dispatchStatus,
      dispatchResults: mergedResults,
      updatedAt: now,
      notifiedAt: channelResult?.ok ? now : (persisted.notifiedAt ?? null),
      testDestinationEmail: destinations.testDestinationEmail,
      testDestinationPhone: phone ?? destinations.testDestinationPhone,
      whatsappTemplateName:
        outcome.whatsappTemplateName ?? persisted.whatsappTemplateName,
      whatsappTemplatePreview:
        outcome.whatsappTemplatePreview ?? persisted.whatsappTemplatePreview,
      timeline: this.appendDispatchTimeline(
        persisted.timeline,
        channel,
        mergedResults,
      ),
    };

    this.logStore.save(updated);

    if (!channelResult?.ok) {
      throw new BadRequestException(
        channelResult?.error ?? 'No se pudo enviar la alerta',
      );
    }

    return {
      alertId: id,
      message: detail.message,
      dispatchStatus,
      results: mergedResults,
      testDestinationEmail: destinations.testDestinationEmail,
      testDestinationPhone: phone ?? destinations.testDestinationPhone,
      whatsappTemplateName: updated.whatsappTemplateName,
      whatsappTemplatePreview: updated.whatsappTemplatePreview,
    };
  }

  async updateState(
    id: string,
    patch: UpdateAlertStateDto,
  ): Promise<AlertDetail> {
    await this.syncAndGetDetails();
    const persisted = this.requireStored(id);
    const now = new Date().toISOString();
    let timeline = [...persisted.timeline];
    let dispatchStatus = persisted.dispatchStatus;
    let operationalStatus = persisted.operationalStatus;
    let readAt = persisted.readAt ?? null;
    let resolvedAt = persisted.resolvedAt ?? null;
    let closedAt = persisted.closedAt ?? null;

    if (patch.dispatchStatus === 'leido') {
      if (
        persisted.dispatchStatus !== 'enviado' &&
        persisted.dispatchStatus !== 'leido'
      ) {
        throw new BadRequestException(
          'Solo las alertas enviadas pueden marcarse como leidas',
        );
      }
      if (persisted.dispatchStatus !== 'leido') {
        dispatchStatus = 'leido';
        readAt = now;
        timeline = this.appendTimeline(
          timeline,
          'Alerta marcada como leida',
          now,
        );
      }
    }

    if (
      patch.operationalStatus &&
      patch.operationalStatus !== persisted.operationalStatus
    ) {
      operationalStatus = patch.operationalStatus;
      timeline = this.appendTimeline(
        timeline,
        `Estado operativo actualizado a ${patch.operationalStatus.replaceAll('_', ' ')}`,
        now,
      );

      if (operationalStatus === 'resuelta') {
        resolvedAt = now;
        closedAt = null;
      } else if (operationalStatus === 'cerrada') {
        closedAt = now;
        resolvedAt = resolvedAt ?? now;
      } else if (
        operationalStatus === 'nueva' ||
        operationalStatus === 'en_revision'
      ) {
        resolvedAt = null;
        closedAt = null;
      }
    }

    const updated: StoredAlertLogEntry = {
      ...persisted,
      dispatchStatus,
      operationalStatus,
      readAt,
      resolvedAt,
      closedAt,
      updatedAt: now,
      timeline,
    };

    this.logStore.save(updated);
    return this.toDetail(updated);
  }

  async getAllDetails(): Promise<AlertDetail[]> {
    return (await this.syncAndGetDetails()).sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
    );
  }

  private async syncAndGetDetails(): Promise<AlertDetail[]> {
    const candidates = await this.buildCandidates();
    const existingById = new Map(
      this.logStore.getAll().map((entry) => [entry.id, entry]),
    );
    const nextEntries: StoredAlertLogEntry[] = [];
    const seen = new Set<string>();
    const now = new Date().toISOString();

    for (const candidate of candidates) {
      seen.add(candidate.id);
      const existing = existingById.get(candidate.id);

      if (!existing) {
        nextEntries.push({
          ...candidate,
          sourceActive: true,
          dispatchStatus: 'pendiente',
          operationalStatus: 'nueva',
          createdAt: candidate.createdAt,
          updatedAt: candidate.updatedAt,
          timeline: this.buildDefaultTimeline(
            candidate.createdAt,
            candidate.alertType,
          ),
        });
        continue;
      }

      const wasInactive = !existing.sourceActive;
      const shouldReopen =
        wasInactive && existing.operationalStatus !== 'descartada';
      nextEntries.push({
        ...existing,
        ...candidate,
        sourceActive: true,
        operationalStatus: shouldReopen ? 'nueva' : existing.operationalStatus,
        resolvedAt: shouldReopen ? null : (existing.resolvedAt ?? null),
        closedAt: shouldReopen ? null : (existing.closedAt ?? null),
        updatedAt: shouldReopen
          ? now
          : this.latestTimestamp(existing.updatedAt, candidate.updatedAt),
        timeline: shouldReopen
          ? this.appendTimeline(
              existing.timeline,
              'Alerta reactivada por condicion vigente',
              now,
            )
          : existing.timeline,
      });
    }

    for (const existing of existingById.values()) {
      if (seen.has(existing.id)) {
        continue;
      }

      const shouldResolve =
        existing.sourceActive &&
        ['nueva', 'en_revision'].includes(existing.operationalStatus);
      nextEntries.push({
        ...existing,
        sourceActive: false,
        operationalStatus: shouldResolve
          ? 'resuelta'
          : existing.operationalStatus,
        resolvedAt: shouldResolve ? now : (existing.resolvedAt ?? null),
        updatedAt: now,
        timeline: existing.sourceActive
          ? this.appendTimeline(
              existing.timeline,
              'Condicion normalizada desde el modulo origen',
              now,
            )
          : existing.timeline,
      });
    }

    this.logStore.replaceAll(nextEntries);
    return nextEntries.map((entry) => this.toDetail(entry));
  }

  private async buildCandidates(): Promise<AlertCandidate[]> {
    const configMap = new Map(
      this.alertsService
        .getConfigs()
        .filter((config) => config.active)
        .map((config) => [config.id, config]),
    );
    const [lateDelivery, financialImpact, customerDeterioration, orders] =
      await Promise.all([
        this.analyticsService.getLateDelivery({
          page: '1',
          pageSize: SYNC_PAGE_SIZE,
        }),
        this.analyticsService.getFinancialImpact({
          page: '1',
          pageSize: SYNC_PAGE_SIZE,
        }),
        this.analyticsService.getCustomerDeterioration({
          page: '1',
          pageSize: SYNC_PAGE_SIZE,
        }),
        this.ordersRepository.findAll(),
      ]);

    const ordersById = new Map(orders.map((order) => [order.orderId, order]));
    const customerUpdatedAt = new Map<string, string>();
    orders.forEach((order) => {
      if (!order.customerId) {
        return;
      }

      const stamp = order.updatedAt ?? order.createdAt;
      if (!stamp) {
        return;
      }

      const current = customerUpdatedAt.get(order.customerId);
      if (!current || Date.parse(stamp) > Date.parse(current)) {
        customerUpdatedAt.set(order.customerId, stamp);
      }
    });

    return [
      ...this.buildLateDeliveryCandidates(lateDelivery, ordersById, configMap),
      ...this.buildFinancialImpactCandidates(
        financialImpact,
        ordersById,
        configMap,
      ),
      ...this.buildCustomerCandidates(
        customerDeterioration,
        customerUpdatedAt,
        configMap,
      ),
    ];
  }

  private buildLateDeliveryCandidates(
    snapshot: LateDeliverySnapshot,
    ordersById: Map<
      string,
      Awaited<ReturnType<OrdersRepository['findAll']>>[number]
    >,
    configMap: Map<string, AlertConfig>,
  ): AlertCandidate[] {
    const candidates: AlertCandidate[] = [];

    snapshot.rows.forEach((row) => {
      const order = ordersById.get(row.orderId);
      const clientName =
        order?.customerName ?? order?.customerId ?? 'Cliente sin identificar';
      const common = {
        clientName,
        clientPhone: order?.customerPhone ?? null,
        orderId: row.orderId,
        createdAt:
          order?.updatedAt ?? order?.createdAt ?? new Date(0).toISOString(),
      };

      if (row.riskLevel === 'HIGH') {
        this.pushCandidate(candidates, configMap.get('M2-001'), {
          ...common,
          entityId: row.orderId,
          riskLevel: 'high',
          probability: this.normalize(row.difference / 10 + 0.68, 0.68, 0.92),
          modelName: ML_MODEL_NAMES.lateDelivery,
          mainFactor: `Diferencia operativa de ${row.difference} dias frente a lo programado`,
          recommendation:
            'Priorizar seguimiento del pedido y validar capacidad de entrega con operaciones.',
        });
      }

      if (row.riskLevel === 'HIGH' && row.difference >= 5) {
        this.pushCandidate(candidates, configMap.get('M2-002'), {
          ...common,
          entityId: row.orderId,
          riskLevel: 'critical',
          probability: this.normalize(0.9 + row.difference / 100, 0.9, 0.99),
          modelName: ML_MODEL_NAMES.lateDelivery,
          mainFactor: `Desfase critico de ${row.difference} dias en el pedido`,
          recommendation:
            'Escalar el caso al responsable logistico y confirmar plan de contingencia inmediato.',
        });
      }

      if (row.difference >= 3) {
        this.pushCandidate(candidates, configMap.get('M2-003'), {
          ...common,
          entityId: row.orderId,
          riskLevel: row.difference >= 6 ? 'critical' : 'high',
          probability: this.normalize(0.72 + row.difference / 100, 0.72, 0.95),
          modelName: ML_MODEL_NAMES.lateDelivery,
          mainFactor: `Retraso acumulado en ${row.region ?? 'la zona operativa'} con modo ${row.shippingMode ?? 'sin definir'}`,
          recommendation:
            'Revisar la cola operativa de la zona y redistribuir capacidad de despacho.',
        });
      }
    });

    return candidates;
  }

  private buildFinancialImpactCandidates(
    snapshot: FinancialImpactSnapshot,
    ordersById: Map<
      string,
      Awaited<ReturnType<OrdersRepository['findAll']>>[number]
    >,
    configMap: Map<string, AlertConfig>,
  ): AlertCandidate[] {
    const candidates: AlertCandidate[] = [];

    snapshot.rows.forEach((row) => {
      const order = ordersById.get(row.orderId);
      const clientName =
        order?.customerName ?? order?.customerId ?? 'Cliente sin identificar';
      const common = {
        clientName,
        clientPhone: order?.customerPhone ?? null,
        orderId: row.orderId,
        createdAt:
          order?.updatedAt ?? order?.createdAt ?? new Date(0).toISOString(),
      };

      if (row.impact === 'Alto') {
        this.pushCandidate(candidates, configMap.get('M3-001'), {
          ...common,
          entityId: row.orderId,
          riskLevel: 'high',
          probability: row.critical ? 0.91 : 0.83,
          modelName: ML_MODEL_NAMES.benefitImpact,
          mainFactor: `Perdida potencial estimada de ${row.potentialLoss.toFixed(2)}`,
          recommendation:
            'Revisar condiciones comerciales del pedido y validar el impacto antes de ejecutar.',
        });
      }

      if (row.critical) {
        this.pushCandidate(candidates, configMap.get('M3-002'), {
          ...common,
          entityId: row.orderId,
          riskLevel: 'critical',
          probability: 0.95,
          modelName: ML_MODEL_NAMES.benefitImpact,
          mainFactor: `Cruce critico entre impacto ${row.impact.toLowerCase()} y riesgo operativo ${row.riskLevel.toLowerCase()}`,
          recommendation:
            'Escalar a finanzas y operaciones para decidir continuidad, reajuste o bloqueo del pedido.',
        });
      }

      if (row.profitabilityRatio <= 0.12 && row.potentialLoss > 0) {
        this.pushCandidate(candidates, configMap.get('M3-003'), {
          ...common,
          entityId: row.orderId,
          riskLevel: row.potentialLoss > 500 ? 'high' : 'medium',
          probability: row.potentialLoss > 500 ? 0.79 : 0.67,
          modelName: ML_MODEL_NAMES.benefitImpact,
          mainFactor: `Rentabilidad de ${(row.profitabilityRatio * 100).toFixed(1)}% con perdida potencial activa`,
          recommendation:
            'Ajustar descuentos, costo logistico o aprobacion comercial antes de continuar.',
        });
      }
    });

    return candidates;
  }

  private buildCustomerCandidates(
    snapshot: CustomerDeteriorationSnapshot,
    customerUpdatedAt: Map<string, string>,
    configMap: Map<string, AlertConfig>,
  ): AlertCandidate[] {
    const candidates: AlertCandidate[] = [];

    snapshot.rows.forEach((row) => {
      const clientName = row.customerId;
      const common = {
        clientName,
        clientPhone: null,
        orderId: undefined,
        createdAt:
          customerUpdatedAt.get(row.customerId) ?? new Date(0).toISOString(),
      };

      if (row.status === 'En Deterioro') {
        this.pushCandidate(candidates, configMap.get('M4-001'), {
          ...common,
          entityId: row.customerId,
          riskLevel: 'critical',
          probability: 0.93,
          modelName: ML_MODEL_NAMES.customerDeterioration,
          mainFactor: `${row.accumulatedDelays} retrasos acumulados con estado de deterioro`,
          recommendation:
            'Coordinar plan de retencion y revisar incidencias historicas del cliente.',
        });
      }

      if (row.accumulatedDelays >= 3) {
        this.pushCandidate(candidates, configMap.get('M4-002'), {
          ...common,
          entityId: row.customerId,
          riskLevel: row.accumulatedDelays >= 5 ? 'critical' : 'high',
          probability: this.normalize(
            0.7 + row.accumulatedDelays / 20,
            0.7,
            0.94,
          ),
          modelName: ML_MODEL_NAMES.customerDeterioration,
          mainFactor: `Recurrencia de incidencias con ${row.accumulatedDelays} retrasos acumulados`,
          recommendation:
            'Asignar seguimiento comercial y revisar causas de servicio repetidas.',
        });
      }

      if (row.purchaseFrequency <= 2 && row.status !== 'Estable') {
        this.pushCandidate(candidates, configMap.get('M4-003'), {
          ...common,
          entityId: row.customerId,
          riskLevel: row.status === 'En Deterioro' ? 'high' : 'medium',
          probability: row.status === 'En Deterioro' ? 0.8 : 0.66,
          modelName: ML_MODEL_NAMES.customerDeterioration,
          mainFactor: `Frecuencia de compra ${row.purchaseFrequency.toFixed(2)} con senales de desgaste`,
          recommendation:
            'Preparar accion preventiva con el ejecutivo comercial y validar la ultima experiencia del cliente.',
        });
      }
    });

    return candidates;
  }

  private pushCandidate(
    candidates: AlertCandidate[],
    config: AlertConfig | undefined,
    context: {
      entityId: string;
      clientName: string;
      clientPhone: string | null;
      orderId?: string;
      riskLevel: RiskLevel;
      probability: number;
      modelName: string;
      mainFactor: string;
      recommendation: string;
      createdAt: string;
    },
  ): void {
    if (!config) {
      return;
    }

    const candidate = this.createCandidate(config, context);
    if (candidate) {
      candidates.push(candidate);
    }
  }

  private createCandidate(
    config: AlertConfig,
    context: {
      entityId: string;
      clientName: string;
      clientPhone: string | null;
      orderId?: string;
      riskLevel: RiskLevel;
      probability: number;
      modelName: string;
      mainFactor: string;
      recommendation: string;
      createdAt: string;
    },
  ): AlertCandidate | null {
    if (!this.matchesRiskThreshold(context.riskLevel, config.riskThreshold)) {
      return null;
    }

    const prediction: PredictionResult = {
      id: this.buildAlertId(config.id, context.entityId),
      modelName: context.modelName,
      targetType: context.orderId ? 'order' : 'client',
      targetId: context.entityId,
      clientName: context.clientName,
      orderId: context.orderId,
      probability: context.probability,
      riskLevel: context.riskLevel,
      mainFactor: context.mainFactor,
      recommendation: context.recommendation,
      createdAt: context.createdAt,
    };

    return {
      id: this.buildAlertId(config.id, context.entityId),
      alertCode: config.id,
      sourceModule: config.sourceModule,
      configId: config.id,
      clientName: context.clientName,
      clientPhone: context.clientPhone,
      orderId: context.orderId,
      alertType: config.alertType,
      riskLevel: context.riskLevel,
      probability: context.probability,
      channel: config.channel,
      message: this.templateRenderer.render(config, prediction),
      dispatchStatus: 'pendiente',
      operationalStatus: 'nueva',
      createdAt: context.createdAt,
      updatedAt: context.createdAt,
      modelName: context.modelName,
      mainFactor: context.mainFactor,
      recommendation: context.recommendation,
      timeline: [],
      sourceActive: true,
      notifiedAt: null,
      readAt: null,
      resolvedAt: null,
      closedAt: null,
      testDestinationEmail: null,
      testDestinationPhone: null,
    };
  }

  private buildDefaultTimeline(
    createdAt: string,
    alertType: string,
  ): AlertEventTimeline[] {
    return [
      { event: `Alerta generada: ${alertType}`, timestamp: createdAt },
      {
        event: 'Registro agregado a la bitacora central',
        timestamp: createdAt,
      },
    ];
  }

  private appendDispatchTimeline(
    timeline: AlertEventTimeline[],
    channel: 'email' | 'whatsapp',
    results: AlertDispatchChannelResults,
  ): AlertEventTimeline[] {
    const now = new Date().toISOString();
    const label =
      channel === 'email'
        ? results.email?.ok
          ? 'Correo enviado'
          : 'Error en envio de correo'
        : results.whatsapp?.ok
          ? 'WhatsApp enviado'
          : 'Error en envio de WhatsApp';

    return this.appendTimeline(
      this.appendTimeline(timeline, `Intento de envio por ${channel}`, now),
      label,
      now,
    );
  }

  private appendTimeline(
    timeline: AlertEventTimeline[],
    event: string,
    timestamp: string,
  ): AlertEventTimeline[] {
    return [...timeline, { event, timestamp }];
  }

  private resolveDispatchStatus(
    configChannel: AlertChannel,
    results: AlertDispatchChannelResults,
  ): AlertLog['dispatchStatus'] {
    const required: Array<'email' | 'whatsapp'> = [];
    if (configChannel === 'email' || configChannel === 'both')
      required.push('email');
    if (configChannel === 'whatsapp' || configChannel === 'both')
      required.push('whatsapp');

    const attempted = required.filter((item) => results[item] !== undefined);
    if (attempted.length === 0) return 'pendiente';
    if (attempted.some((item) => results[item]?.ok === false)) return 'fallido';
    if (attempted.length < required.length) return 'pendiente';
    return 'enviado';
  }

  private matchesFilters(log: AlertDetail, filters: AlertLogFilters): boolean {
    if (
      filters.dispatchStatus &&
      filters.dispatchStatus !== 'todos' &&
      log.dispatchStatus !== filters.dispatchStatus
    ) {
      return false;
    }
    if (
      filters.operationalStatus &&
      filters.operationalStatus !== 'todos' &&
      log.operationalStatus !== filters.operationalStatus
    ) {
      return false;
    }
    if (
      filters.sourceModule &&
      filters.sourceModule !== 'todos' &&
      log.sourceModule !== filters.sourceModule
    ) {
      return false;
    }
    if (
      filters.alertType &&
      filters.alertType !== 'todos' &&
      log.alertType !== filters.alertType
    ) {
      return false;
    }
    if (
      filters.riskLevel &&
      filters.riskLevel !== 'todos' &&
      log.riskLevel !== filters.riskLevel
    ) {
      return false;
    }
    if (
      filters.client &&
      !log.clientName.toLowerCase().includes(filters.client.toLowerCase())
    ) {
      return false;
    }
    return true;
  }

  private requireStored(id: string): StoredAlertLogEntry {
    const entry = this.logStore.getById(id);
    if (!entry) {
      throw new NotFoundException(`Alert log ${id} not found`);
    }
    return entry;
  }

  private toDetail(entry: StoredAlertLogEntry): AlertDetail {
    const { sourceActive, ...detail } = entry;
    void sourceActive;
    return detail;
  }

  private buildAlertId(alertCode: string, entityId: string): string {
    return `alert-${alertCode}-${entityId.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase()}`;
  }

  private normalize(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  private latestTimestamp(current: string, candidate: string): string {
    return Date.parse(current) >= Date.parse(candidate) ? current : candidate;
  }

  private matchesRiskThreshold(
    riskLevel: RiskLevel,
    threshold: Exclude<RiskLevel, 'low'>,
  ): boolean {
    const weight: Record<RiskLevel, number> = {
      low: 1,
      medium: 2,
      high: 3,
      critical: 4,
    };

    return weight[riskLevel] >= weight[threshold];
  }
}
