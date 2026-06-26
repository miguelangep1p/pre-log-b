import { Injectable, InternalServerErrorException } from '@nestjs/common';

import { CanonicalOrderRecord } from '../../common/types/contracts';
import { getOrderAvailability, getOrderCompleteness } from '../../common/utils/coverage';
import { ML_MODEL_NAMES } from '../../ml/constants/ml-features';
import { FeatureEngineeringService } from '../../ml/services/feature-engineering.service';
import { OrdersRepository } from '../../database/repositories/orders.repository';
import { MlService } from '../../ml/services/ml.service';
import {
  MlClassificationPredictionResponse,
  MlPredictionResponse,
  MlRegressionPredictionResponse,
} from '../../ml/types/ml-prediction-response.type';

type RiskLevel = 'HIGH' | 'MEDIUM' | 'LOW';
type ImpactLevel = 'Alto' | 'Medio' | 'Bajo';
type CustomerStatus = 'En Deterioro' | 'En Riesgo' | 'Estable';

type LateDeliveryEnrichedRow = {
  orderId: string;
  region: string | null;
  shippingMode: string | null;
  daysReal: number | null;
  daysScheduled: number | null;
  difference: number;
  riskLevel: RiskLevel;
  completeness: number;
  availability: ReturnType<typeof getOrderAvailability>;
};

type FinancialImpactEnrichedRow = {
  orderId: string;
  sales: number | null;
  benefit: number | null;
  profit: number | null;
  profitabilityRatio: number;
  predictedValue: number;
  potentialLoss: number;
  riskLevel: RiskLevel;
  shippingMode: string | null;
  critical: boolean;
  completeness: number;
  availability: ReturnType<typeof getOrderAvailability>;
  impact: ImpactLevel;
};

type CustomerDeteriorationEnrichedRow = {
  customerId: string;
  segment: string | null;
  totalOrders: number;
  accumulatedDelays: number;
  purchaseFrequency: number;
  status: CustomerStatus;
};

@Injectable()
export class AnalyticsService {
  private readonly cache: {
    lateDelivery: { fingerprint: string; rows: LateDeliveryEnrichedRow[] } | null;
    financialImpact: { fingerprint: string; rows: FinancialImpactEnrichedRow[] } | null;
    customerDeterioration: { fingerprint: string; customers: CustomerDeteriorationEnrichedRow[] } | null;
  } = {
    lateDelivery: null,
    financialImpact: null,
    customerDeterioration: null,
  };

  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly mlService: MlService,
    private readonly featureEngineeringService: FeatureEngineeringService,
  ) {}

  async getDashboard() {
    const orders = await this.ordersRepository.findAll();
    const totalRevenue = orders.reduce((sum, item) => sum + (item.sales ?? 0), 0);
    const totalShipments = orders.length;
    const lateOrders = orders.filter((item) => item.lateDeliveryRisk === 1).length;
    const onTimeRate =
      totalShipments > 0 ? Number((((totalShipments - lateOrders) / totalShipments) * 100).toFixed(2)) : 0;

    const marketBreakdown = this.groupTotals(orders, 'market');
    const regionBreakdown = this.groupTotals(orders, 'orderRegion');
    const categoryBreakdown = this.groupTotals(orders, 'categoryName');

    return {
      summary: {
        totalRevenue,
        totalShipments,
        onTimeRate,
        lateOrders,
      },
      marketBreakdown,
      regionBreakdown,
      categoryBreakdown,
    };
  }

  async getLateDelivery(query: Record<string, string | undefined>) {
    const page = Number(query.page ?? 1);
    const pageSize = Number(query.pageSize ?? 50);
    const riskFilter = query.risk ?? 'Todos';
    const shippingMode = query.shippingMode ?? 'Todos';
    const region = query.region ?? 'Todos';
    const search = (query.search ?? '').toLowerCase();
    const minDiff = Number(query.minDifference ?? -5);
    const maxDiff = Number(query.maxDifference ?? 10);

    const fingerprint = await this.getDatasetFingerprint();
    const enriched = await this.getLateDeliveryRows(fingerprint);

    const filtered = enriched.filter((row) => {
      if (riskFilter !== 'Todos' && row.riskLevel !== riskFilter) return false;
      if (shippingMode !== 'Todos' && row.shippingMode !== shippingMode) return false;
      if (region !== 'Todos' && row.region !== region) return false;
      if (row.difference < minDiff || row.difference > maxDiff) return false;
      if (search && !row.orderId.toLowerCase().includes(search)) return false;
      return true;
    });

    const total = filtered.length;
    const high = filtered.filter((row) => row.riskLevel === 'HIGH').length;
    const medium = filtered.filter((row) => row.riskLevel === 'MEDIUM').length;
    const low = filtered.filter((row) => row.riskLevel === 'LOW').length;

    return {
      summary: {
        total,
        high,
        medium,
        low,
        highPercent: total ? Number(((high / total) * 100).toFixed(2)) : 0,
        mediumPercent: total ? Number(((medium / total) * 100).toFixed(2)) : 0,
        lowPercent: total ? Number(((low / total) * 100).toFixed(2)) : 0,
      },
      chartData: [
        { name: 'Alto Riesgo', value: high },
        { name: 'Riesgo Medio', value: medium },
        { name: 'Bajo Riesgo', value: low },
      ],
      filters: {
        shippingModes: this.unique(filtered.map((row) => row.shippingMode).filter(Boolean)),
        regions: this.unique(filtered.map((row) => row.region).filter(Boolean)),
      },
      rows: this.paginate(filtered, page, pageSize),
      pagination: {
        page,
        pageSize,
        total,
      },
    };
  }

  async getFinancialImpact(query: Record<string, string | undefined>) {
    const page = Number(query.page ?? 1);
    const pageSize = Number(query.pageSize ?? 50);
    const impactFilter = query.impact ?? 'Todos';
    const priorityFilter = query.priority ?? 'Todos';
    const shippingModeFilter = query.shippingMode ?? 'Todos';
    const lossMin = Number(query.lossMin ?? 0);
    const lossMax = Number(query.lossMax ?? Number.MAX_SAFE_INTEGER);
    const salesMin = Number(query.salesMin ?? 0);
    const salesMax = Number(query.salesMax ?? Number.MAX_SAFE_INTEGER);

    const fingerprint = await this.getDatasetFingerprint();
    const withImpact = await this.getFinancialImpactRows(fingerprint);
    if (withImpact.length === 0) {
      return this.emptyFinancialImpact(page, pageSize);
    }

    const filtered = withImpact.filter((row) => {
      if (impactFilter !== 'Todos' && row.impact !== impactFilter) return false;
      if (priorityFilter === 'Crítico' && !row.critical) return false;
      if (priorityFilter === 'No crítico' && row.critical) return false;
      if (shippingModeFilter !== 'Todos' && row.shippingMode !== shippingModeFilter) return false;
      if (row.potentialLoss < lossMin || row.potentialLoss > lossMax) return false;
      if ((row.sales ?? 0) < salesMin || (row.sales ?? 0) > salesMax) return false;
      return true;
    });

    const totalLoss = filtered.reduce((sum, row) => sum + row.potentialLoss, 0);
    const critical = filtered.filter((row) => row.critical).length;
    const avgRatio =
      filtered.length > 0
        ? filtered.reduce((sum, row) => sum + row.profitabilityRatio, 0) / filtered.length
        : 0;

    const sorted = filtered.sort((a, b) => b.potentialLoss - a.potentialLoss);

    return {
      summary: {
        totalLoss,
        critical,
        avgRatio,
      },
      chartData: sorted.slice(0, 500).map((row) => ({
        x: row.potentialLoss,
        y: row.profitabilityRatio,
        impact: row.impact,
        orderId: row.orderId,
      })),
      filters: {
        shippingModes: this.unique(filtered.map((row) => row.shippingMode).filter(Boolean)),
      },
      rows: this.paginate(sorted, page, pageSize),
      pagination: {
        page,
        pageSize,
        total: sorted.length,
      },
    };
  }

  async getCustomerDeterioration(query: Record<string, string | undefined>) {
    const page = Number(query.page ?? 1);
    const pageSize = Number(query.pageSize ?? 50);
    const statusFilter = query.status ?? 'Todos';
    const segmentFilter = query.segment ?? 'Todos';
    const minDelays = Number(query.minDelays ?? 0);
    const sortBy = query.sortBy ?? 'retrasos';

    const fingerprint = await this.getDatasetFingerprint();
    const customers = await this.getCustomerDeteriorationRows(fingerprint);
    if (customers.length === 0) {
      return this.emptyCustomerDeterioration(page, pageSize);
    }

    const filtered = customers.filter((row) => {
      if (statusFilter !== 'Todos' && row.status !== statusFilter) return false;
      if (segmentFilter !== 'Todos' && row.segment !== segmentFilter) return false;
      if (row.accumulatedDelays < minDelays) return false;
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'frecuencia') {
        return b.purchaseFrequency - a.purchaseFrequency;
      }
      if (sortBy === 'customerId') {
        return a.customerId.localeCompare(b.customerId);
      }
      return b.accumulatedDelays - a.accumulatedDelays;
    });

    const total = filtered.length;
    const enDeterioro = filtered.filter((row) => row.status === 'En Deterioro').length;
    const enRiesgo = filtered.filter((row) => row.status === 'En Riesgo').length;
    const estable = filtered.filter((row) => row.status === 'Estable').length;

    return {
      summary: {
        total,
        enDeterioro,
        enRiesgo,
        estable,
      },
      chartData: [
        { name: 'En Deterioro', value: enDeterioro },
        { name: 'En Riesgo', value: enRiesgo },
        { name: 'Estable', value: estable },
      ],
      filters: {
        segments: this.unique(filtered.map((row) => row.segment).filter(Boolean)),
      },
      rows: this.paginate(filtered, page, pageSize),
      pagination: {
        page,
        pageSize,
        total,
      },
    };
  }

  private async getDatasetFingerprint(): Promise<string> {
    const [lastUpdatedAt, rowCount] = await Promise.all([
      this.ordersRepository.lastUpdatedAt(),
      this.ordersRepository.count(),
    ]);
    return `${lastUpdatedAt ?? 'empty'}:${rowCount}`;
  }

  private async getLateDeliveryRows(fingerprint: string): Promise<LateDeliveryEnrichedRow[]> {
    if (this.cache.lateDelivery?.fingerprint === fingerprint) {
      return this.cache.lateDelivery.rows;
    }

    const orders = await this.ordersRepository.findAll();
    const rows = orders.map((order) => {
      const difference =
        (order.daysShippingReal ?? 0) - (order.daysShipmentScheduled ?? 0);
      return {
        orderId: order.orderId,
        region: order.orderRegion,
        shippingMode: order.shippingMode,
        daysReal: order.daysShippingReal,
        daysScheduled: order.daysShipmentScheduled,
        difference,
        riskLevel: this.getRiskLevel(order),
        completeness: getOrderCompleteness(order),
        availability: getOrderAvailability(order),
      };
    });

    this.cache.lateDelivery = { fingerprint, rows };
    return rows;
  }

  private async getFinancialImpactRows(fingerprint: string): Promise<FinancialImpactEnrichedRow[]> {
    if (this.cache.financialImpact?.fingerprint === fingerprint) {
      return this.cache.financialImpact.rows;
    }

    const orders = await this.ordersRepository.findAll();
    const benefitImpactEligible = this.featureEngineeringService.buildBenefitImpactVectors(orders);
    if (benefitImpactEligible.length === 0) {
      this.cache.financialImpact = { fingerprint, rows: [] };
      return [];
    }

    const lateDeliveryEligible = this.featureEngineeringService.buildLateDeliveryVectors(
      benefitImpactEligible.map((item) => item.order),
    );

    const impactPredictions = await this.mlService.predictBatch(
      benefitImpactEligible.map((item) => item.vector),
      ML_MODEL_NAMES.benefitImpact,
    );
    const riskPredictions = await this.mlService.predictBatch(
      lateDeliveryEligible.map((item) => item.vector),
      ML_MODEL_NAMES.lateDelivery,
    );

    if (impactPredictions.length !== benefitImpactEligible.length) {
      throw new InternalServerErrorException(
        'FastAPI ML response size does not match the requested financial-impact batch.',
      );
    }

    const riskPredictionByOrderId = new Map<string, MlClassificationPredictionResponse>();
    lateDeliveryEligible.forEach((item, index) => {
      riskPredictionByOrderId.set(
        item.order.orderId,
        this.asClassificationResponse(riskPredictions[index]),
      );
    });

    const enriched = benefitImpactEligible.map((item, index) => {
      const impactPrediction = this.asRegressionResponse(impactPredictions[index]);
      const riskPrediction = riskPredictionByOrderId.get(item.order.orderId);
      const profitabilityRatio =
        item.order.sales && item.order.sales > 0 && item.order.benefitPerOrder !== null
          ? item.order.benefitPerOrder / item.order.sales
          : 0;
      const potentialLoss = Math.abs(impactPrediction.predictedValue);

      return {
        orderId: item.order.orderId,
        sales: item.order.sales,
        benefit: item.order.benefitPerOrder,
        profit: item.order.orderProfitPerOrder,
        profitabilityRatio,
        predictedValue: impactPrediction.predictedValue,
        potentialLoss,
        riskLevel: riskPrediction ? this.toAnalyticsRiskLevel(riskPrediction.riskLevel) : 'LOW',
        shippingMode: item.order.shippingMode,
        critical: false,
        completeness: getOrderCompleteness(item.order),
        availability: getOrderAvailability(item.order),
      };
    });

    const thresholds = this.buildImpactThresholds(enriched.map((row) => row.potentialLoss));
    const rows = enriched.map((row) => {
      const impact = this.toImpactLevel(row.potentialLoss, thresholds);
      const critical = row.riskLevel === 'HIGH' && impact === 'Alto';
      return {
        ...row,
        impact,
        critical,
      };
    });

    this.cache.financialImpact = { fingerprint, rows };
    return rows;
  }

  private async getCustomerDeteriorationRows(
    fingerprint: string,
  ): Promise<CustomerDeteriorationEnrichedRow[]> {
    if (this.cache.customerDeterioration?.fingerprint === fingerprint) {
      return this.cache.customerDeterioration.customers;
    }

    const orders = await this.ordersRepository.findAll();
    const customerVectors = this.featureEngineeringService.buildCustomerDeteriorationVectors(orders);
    if (customerVectors.length === 0) {
      this.cache.customerDeterioration = { fingerprint, customers: [] };
      return [];
    }

    const predictions = await this.mlService.predictBatch(
      customerVectors.map((item) => item.vector),
      ML_MODEL_NAMES.customerDeterioration,
    );
    if (predictions.length !== customerVectors.length) {
      throw new InternalServerErrorException(
        'FastAPI ML response size does not match the requested customer-deterioration batch.',
      );
    }

    const customers = customerVectors.map((item, index) => {
      const prediction = this.asClassificationResponse(predictions[index]);
      return {
        customerId: item.profile.customerId,
        segment: item.profile.segment,
        totalOrders: item.profile.totalOrders,
        accumulatedDelays: item.profile.accumulatedDelays,
        purchaseFrequency: item.profile.purchaseFrequency,
        status: this.toCustomerStatus(prediction.riskLevel),
      };
    });

    this.cache.customerDeterioration = { fingerprint, customers };
    return customers;
  }

  private groupTotals(records: CanonicalOrderRecord[], field: keyof CanonicalOrderRecord) {
    const totals = new Map<string, number>();

    records.forEach((record) => {
      const key = record[field];
      if (typeof key !== 'string' || key.length === 0) {
        return;
      }
      totals.set(key, (totals.get(key) ?? 0) + (record.sales ?? 0));
    });

    return [...totals.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }

  private getRiskLevel(order: CanonicalOrderRecord): RiskLevel {
    const difference = (order.daysShippingReal ?? 0) - (order.daysShipmentScheduled ?? 0);
    if (order.lateDeliveryRisk === 1 && difference > 3) {
      return 'HIGH';
    }
    if (order.lateDeliveryRisk === 1 && difference <= 3) {
      return 'MEDIUM';
    }
    return 'LOW';
  }

  private unique(values: Array<string | null | undefined>) {
    return [...new Set(values.filter((item): item is string => Boolean(item)))];
  }

  private paginate<T>(rows: T[], page: number, pageSize: number) {
    const start = Math.max(page - 1, 0) * pageSize;
    return rows.slice(start, start + pageSize);
  }

  private asRegressionResponse(
    response: MlPredictionResponse,
  ): MlRegressionPredictionResponse {
    if ('predictedValue' in response) {
      return response;
    }
    throw new InternalServerErrorException('Expected regression response from financial-impact model.');
  }

  private asClassificationResponse(
    response: MlPredictionResponse,
  ): MlClassificationPredictionResponse {
    if ('probability' in response) {
      return response;
    }
    throw new InternalServerErrorException('Expected classification response from ML model.');
  }

  private toAnalyticsRiskLevel(riskLevel: MlClassificationPredictionResponse['riskLevel']): RiskLevel {
    if (riskLevel === 'critical' || riskLevel === 'high') {
      return 'HIGH';
    }
    if (riskLevel === 'medium') {
      return 'MEDIUM';
    }
    return 'LOW';
  }

  private toCustomerStatus(
    riskLevel: MlClassificationPredictionResponse['riskLevel'],
  ): CustomerStatus {
    if (riskLevel === 'critical' || riskLevel === 'high') {
      return 'En Deterioro';
    }
    if (riskLevel === 'medium') {
      return 'En Riesgo';
    }
    return 'Estable';
  }

  private buildImpactThresholds(values: number[]) {
    const sorted = [...values].sort((a, b) => a - b);
    return {
      low: sorted[Math.floor(sorted.length * 0.33)] ?? 0,
      high: sorted[Math.floor(sorted.length * 0.66)] ?? 0,
    };
  }

  private toImpactLevel(
    value: number,
    thresholds: { low: number; high: number },
  ): ImpactLevel {
    if (value >= thresholds.high) {
      return 'Alto';
    }
    if (value >= thresholds.low) {
      return 'Medio';
    }
    return 'Bajo';
  }

  private emptyFinancialImpact(page: number, pageSize: number) {
    return {
      summary: {
        totalLoss: 0,
        critical: 0,
        avgRatio: 0,
      },
      chartData: [] as Array<{ x: number; y: number; impact: ImpactLevel; orderId: string }>,
      filters: {
        shippingModes: [] as string[],
      },
      rows: [] as Array<{
        orderId: string;
        sales: number | null;
        benefit: number | null;
        profit: number | null;
        profitabilityRatio: number;
        predictedValue: number;
        impact: ImpactLevel;
        potentialLoss: number;
        riskLevel: RiskLevel;
        shippingMode: string | null;
        critical: boolean;
        completeness: number;
        availability: ReturnType<typeof getOrderAvailability>;
      }>,
      pagination: {
        page,
        pageSize,
        total: 0,
      },
    };
  }

  private emptyCustomerDeterioration(page: number, pageSize: number) {
    return {
      summary: {
        total: 0,
        enDeterioro: 0,
        enRiesgo: 0,
        estable: 0,
      },
      chartData: [] as Array<{ name: string; value: number }>,
      filters: {
        segments: [] as string[],
      },
      rows: [] as Array<{
        customerId: string;
        segment: string | null;
        totalOrders: number;
        accumulatedDelays: number;
        purchaseFrequency: number;
        status: CustomerStatus;
      }>,
      pagination: {
        page,
        pageSize,
        total: 0,
      },
    };
  }
}
