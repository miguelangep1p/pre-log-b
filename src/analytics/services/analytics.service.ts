import { Injectable } from '@nestjs/common';

import { CanonicalOrderRecord } from '../../common/types/contracts';
import { getOrderAvailability, getOrderCompleteness } from '../../common/utils/coverage';
import { OrdersRepository } from '../../database/repositories/orders.repository';

type RiskLevel = 'HIGH' | 'MEDIUM' | 'LOW';
type ImpactLevel = 'Alto' | 'Medio' | 'Bajo';
type CustomerStatus = 'En Deterioro' | 'En Riesgo' | 'Estable';

@Injectable()
export class AnalyticsService {
  constructor(private readonly ordersRepository: OrdersRepository) {}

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
    const profits = orders
      .map((item) => item.orderProfitPerOrder ?? 0)
      .sort((a, b) => a - b);
    const p25 = profits[Math.floor(profits.length * 0.25)] ?? 0;
    const p75 = profits[Math.floor(profits.length * 0.75)] ?? 0;

    const enriched = orders.map((order) => {
      const profitabilityRatio =
        order.sales && order.sales > 0 && order.benefitPerOrder !== null
          ? order.benefitPerOrder / order.sales
          : 0;
      const impact = this.getImpactLevel(order.orderProfitPerOrder ?? 0, p25, p75);
      const potentialLoss = (order.lateDeliveryRisk ?? 0) * (order.benefitPerOrder ?? 0);
      const riskLevel = this.getRiskLevel(order);
      const critical = riskLevel === 'HIGH' && impact === 'Alto';

      return {
        orderId: order.orderId,
        sales: order.sales,
        benefit: order.benefitPerOrder,
        profit: order.orderProfitPerOrder,
        profitabilityRatio,
        impact,
        potentialLoss,
        riskLevel,
        shippingMode: order.shippingMode,
        critical,
        completeness: getOrderCompleteness(order),
        availability: getOrderAvailability(order),
      };
    });

    const filtered = enriched.filter((row) => {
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
    const customerMap = new Map<
      string,
      { segment: string | null; totalOrders: number; delays: number }
    >();

    orders.forEach((order) => {
      const key = order.customerId ?? 'UNKNOWN';
      const current = customerMap.get(key);
      if (current) {
        current.totalOrders += 1;
        current.delays += order.lateDeliveryRisk ?? 0;
      } else {
        customerMap.set(key, {
          segment: order.customerSegment,
          totalOrders: 1,
          delays: order.lateDeliveryRisk ?? 0,
        });
      }
    });

    const frequencies = [...customerMap.values()].map((item) => item.totalOrders).sort((a, b) => a - b);
    const p33 = frequencies[Math.floor(frequencies.length * 0.33)] ?? 0;
    const p66 = frequencies[Math.floor(frequencies.length * 0.66)] ?? 0;

    const customers = [...customerMap.entries()].map(([customerId, value]) => {
      const status = this.getCustomerStatus(value.totalOrders, value.delays, p33, p66);

      return {
        customerId,
        segment: value.segment,
        totalOrders: value.totalOrders,
        accumulatedDelays: value.delays,
        purchaseFrequency: value.totalOrders,
        status,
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

  private getImpactLevel(profit: number, p25: number, p75: number): ImpactLevel {
    if (profit > p75) {
      return 'Alto';
    }
    if (profit >= p25) {
      return 'Medio';
    }
    return 'Bajo';
  }

  private getCustomerStatus(
    totalOrders: number,
    delays: number,
    p33: number,
    p66: number,
  ): CustomerStatus {
    if (delays >= 2 && totalOrders <= p33) {
      return 'En Deterioro';
    }
    if (delays >= 2 && totalOrders <= p66) {
      return 'En Riesgo';
    }
    return 'Estable';
  }

  private unique(values: Array<string | null | undefined>) {
    return [...new Set(values.filter((item): item is string => Boolean(item)))];
  }

  private paginate<T>(rows: T[], page: number, pageSize: number) {
    const start = Math.max(page - 1, 0) * pageSize;
    return rows.slice(start, start + pageSize);
  }
}
