import { Injectable, InternalServerErrorException } from '@nestjs/common';

import { CanonicalOrderRecord } from '../../common/types/contracts';
import { getOrderAvailability, getOrderCompleteness } from '../../common/utils/coverage';
import { OrdersRepository } from '../../database/repositories/orders.repository';
import { MlService } from '../../ml/services/ml.service';
import { FeatureVectorPayload } from '../../ml/types/feature-vector.type';
import {
  MlClassificationPredictionResponse,
  MlPredictionResponse,
  MlRegressionPredictionResponse,
} from '../../ml/types/ml-prediction-response.type';

type RiskLevel = 'HIGH' | 'MEDIUM' | 'LOW';
type ImpactLevel = 'Alto' | 'Medio' | 'Bajo';
type CustomerStatus = 'En Deterioro' | 'En Riesgo' | 'Estable';

const LATE_DELIVERY_MODEL_NAME = 'late-delivery-rf';
const FINANCIAL_IMPACT_MODEL_NAME = 'benefit-impact-rf';
const CUSTOMER_DETERIORATION_MODEL_NAME = 'customer-deterioration-rf';

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly mlService: MlService,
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

    const orders = await this.ordersRepository.findAll();
    const enriched = orders.map((order) => {
      const difference =
        (order.daysShippingReal ?? 0) - (order.daysShipmentScheduled ?? 0);
      const riskLevel = this.getRiskLevel(order);
      return {
        orderId: order.orderId,
        region: order.orderRegion,
        shippingMode: order.shippingMode,
        daysReal: order.daysShippingReal,
        daysScheduled: order.daysShipmentScheduled,
        difference,
        riskLevel,
        completeness: getOrderCompleteness(order),
        availability: getOrderAvailability(order),
      };
    });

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

    const orders = await this.ordersRepository.findAll();
    const eligibleOrders = orders.filter((order) => getOrderAvailability(order).financialImpact);
    if (eligibleOrders.length === 0) {
      return this.emptyFinancialImpact(page, pageSize);
    }

    const impactPredictions = await this.mlService.predictBatch(
      eligibleOrders.map((order) => this.toFinancialImpactVector(order)),
      FINANCIAL_IMPACT_MODEL_NAME,
    );
    const riskPredictions = await this.mlService.predictBatch(
      eligibleOrders.map((order) => this.toLateDeliveryVector(order)),
      LATE_DELIVERY_MODEL_NAME,
    );

    if (
      impactPredictions.length !== eligibleOrders.length ||
      riskPredictions.length !== eligibleOrders.length
    ) {
      throw new InternalServerErrorException(
        'FastAPI ML response size does not match the requested financial-impact batch.',
      );
    }

    const enriched = eligibleOrders.map((order, index) => {
      const impactPrediction = this.asRegressionResponse(impactPredictions[index]);
      const riskPrediction = this.asClassificationResponse(riskPredictions[index]);
      const profitabilityRatio =
        order.sales && order.sales > 0 && order.benefitPerOrder !== null
          ? order.benefitPerOrder / order.sales
          : 0;
      const potentialLoss = Math.abs(impactPrediction.predictedValue);

      return {
        orderId: order.orderId,
        sales: order.sales,
        benefit: order.benefitPerOrder,
        profit: order.orderProfitPerOrder,
        profitabilityRatio,
        predictedValue: impactPrediction.predictedValue,
        potentialLoss,
        riskLevel: this.toAnalyticsRiskLevel(riskPrediction.riskLevel),
        shippingMode: order.shippingMode,
        completeness: getOrderCompleteness(order),
        availability: getOrderAvailability(order),
      };
    });

    const thresholds = this.buildImpactThresholds(enriched.map((row) => row.potentialLoss));
    const withImpact = enriched.map((row) => {
      const impact = this.toImpactLevel(row.potentialLoss, thresholds);
      const critical = row.riskLevel === 'HIGH' && impact === 'Alto';
      return {
        ...row,
        impact,
        critical,
      };
    });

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

    const orders = await this.ordersRepository.findAll();
    const customerProfiles = this.buildCustomerProfiles(orders);
    if (customerProfiles.length === 0) {
      return this.emptyCustomerDeterioration(page, pageSize);
    }

    const predictions = await this.mlService.predictBatch(
      customerProfiles.map((profile) => this.toCustomerDeteriorationVector(profile)),
      CUSTOMER_DETERIORATION_MODEL_NAME,
    );
    if (predictions.length !== customerProfiles.length) {
      throw new InternalServerErrorException(
        'FastAPI ML response size does not match the requested customer-deterioration batch.',
      );
    }

    const customers = customerProfiles.map((profile, index) => {
      const prediction = this.asClassificationResponse(predictions[index]);
      return {
        customerId: profile.customerId,
        segment: profile.segment,
        totalOrders: profile.totalOrders,
        accumulatedDelays: profile.accumulatedDelays,
        purchaseFrequency: profile.purchaseFrequency,
        status: this.toCustomerStatus(prediction.riskLevel),
      };
    });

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

  private toFinancialImpactVector(order: CanonicalOrderRecord): FeatureVectorPayload {
    return {
      entityType: 'order',
      entityId: order.orderId,
      features: {
        Sales: order.sales!,
        'Product Price': order.productPrice!,
        'Order Item Discount': order.orderItemDiscount!,
      },
    };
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

  private toCustomerDeteriorationVector(profile: CustomerProfile): FeatureVectorPayload {
    return {
      entityType: 'client',
      entityId: profile.customerId,
      features: {
        retrasos_acumulados_cliente: profile.accumulatedDelays,
        dias_entre_compras: profile.daysBetweenOrders,
        frecuencia_compra: profile.purchaseFrequency,
        'Customer Segment': profile.segment,
      },
    };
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
    throw new InternalServerErrorException('Expected classification response from late-delivery model.');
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

  private buildCustomerProfiles(orders: CanonicalOrderRecord[]): CustomerProfile[] {
    const grouped = new Map<string, CanonicalOrderRecord[]>();

    for (const order of orders) {
      if (
        !order.customerId ||
        !order.customerSegment ||
        !order.orderDate ||
        order.lateDeliveryRisk === null
      ) {
        continue;
      }

      const current = grouped.get(order.customerId);
      if (current) {
        current.push(order);
      } else {
        grouped.set(order.customerId, [order]);
      }
    }

    return [...grouped.entries()].map(([customerId, customerOrders]) => {
      const sortedOrders = [...customerOrders].sort((a, b) =>
        (a.orderDate ?? '').localeCompare(b.orderDate ?? ''),
      );
      const accumulatedDelays = sortedOrders.reduce(
        (sum, order) => sum + (order.lateDeliveryRisk ?? 0),
        0,
      );
      const daysBetweenOrders = this.calculateAverageDaysBetweenOrders(sortedOrders);

      return {
        customerId,
        segment: sortedOrders[sortedOrders.length - 1]?.customerSegment ?? null,
        totalOrders: sortedOrders.length,
        accumulatedDelays,
        daysBetweenOrders,
        purchaseFrequency: sortedOrders.length,
      };
    }).filter((profile): profile is CustomerProfile => profile.segment !== null);
  }

  private calculateAverageDaysBetweenOrders(orders: CanonicalOrderRecord[]): number {
    if (orders.length < 2) {
      return 0;
    }

    const gaps: number[] = [];
    for (let index = 1; index < orders.length; index += 1) {
      const previousDate = orders[index - 1].orderDate;
      const currentDate = orders[index].orderDate;
      if (!previousDate || !currentDate) {
        continue;
      }

      const previous = Date.parse(previousDate);
      const current = Date.parse(currentDate);
      if (Number.isNaN(previous) || Number.isNaN(current)) {
        continue;
      }

      gaps.push(Math.max((current - previous) / 86400000, 0));
    }

    if (gaps.length === 0) {
      return 0;
    }

    const average = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    return Number(average.toFixed(2));
  }
}

interface CustomerProfile {
  customerId: string;
  segment: string;
  totalOrders: number;
  accumulatedDelays: number;
  daysBetweenOrders: number;
  purchaseFrequency: number;
}
