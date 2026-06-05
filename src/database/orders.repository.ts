import { Injectable } from '@nestjs/common';
import Database from 'better-sqlite3';

import { buildDatasetCoverageFromCounts } from '../common/utils/coverage';
import { CanonicalOrderRecord, DatasetCoverage } from '../common/types/contracts';
import { DatabaseService } from './database.service';

interface OrderRow {
  order_id: string;
  customer_id: string | null;
  order_date: string | null;
  shipping_date: string | null;
  days_shipping_real: number | null;
  days_shipment_scheduled: number | null;
  shipping_mode: string | null;
  order_region: string | null;
  market: string | null;
  category_name: string | null;
  sales: number | null;
  benefit_per_order: number | null;
  order_profit_per_order: number | null;
  late_delivery_risk: number | null;
  customer_segment: string | null;
  created_at: string;
  updated_at: string;
  last_upload_id: string;
}

interface UpsertSummary {
  insertedRows: number;
  updatedRows: number;
  duplicateRows: number;
}

interface CoverageCountsRow {
  total: number;
  late_delivery_eligible: number | null;
  financial_impact_eligible: number | null;
  customer_deterioration_eligible: number | null;
}

interface DashboardSummaryRow {
  totalRevenue: number | null;
  totalShipments: number;
  lateOrders: number | null;
}

interface BreakdownRow {
  label: string;
  value: number | null;
}

interface LateDeliveryBaseRow extends CanonicalOrderRecord {
  difference: number;
  riskLevel: 'HIGH' | 'MEDIUM' | 'LOW';
}

interface LateDeliverySummaryRow {
  total: number;
  high: number | null;
  medium: number | null;
  low: number | null;
}

interface FinancialThresholds {
  p25: number;
  p75: number;
}

interface FinancialImpactBaseRow extends CanonicalOrderRecord {
  profitabilityRatio: number;
  impact: 'Alto' | 'Medio' | 'Bajo';
  potentialLoss: number;
  riskLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  critical: number;
}

interface FinancialImpactSummaryRow {
  totalLoss: number | null;
  critical: number | null;
  avgRatio: number | null;
  total: number;
}

interface CustomerDeteriorationRow {
  customerId: string;
  segment: string | null;
  totalOrders: number;
  accumulatedDelays: number;
  purchaseFrequency: number;
  status: 'En Deterioro' | 'En Riesgo' | 'Estable';
}

interface CustomerSummaryRow {
  total: number;
  enDeterioro: number | null;
  enRiesgo: number | null;
  estable: number | null;
}

type BreakdownField = 'market' | 'orderRegion' | 'categoryName';

const BREAKDOWN_COLUMN_MAP: Record<BreakdownField, string> = {
  market: 'market',
  orderRegion: 'order_region',
  categoryName: 'category_name',
};

@Injectable()
export class OrdersRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  findAll(): CanonicalOrderRecord[] {
    const rows = this.databaseService.connection
      .prepare(
        `
        SELECT
          order_id,
          customer_id,
          order_date,
          shipping_date,
          days_shipping_real,
          days_shipment_scheduled,
          shipping_mode,
          order_region,
          market,
          category_name,
          sales,
          benefit_per_order,
          order_profit_per_order,
          late_delivery_risk,
          customer_segment,
          created_at,
          updated_at,
          last_upload_id
        FROM orders
      `,
      )
      .all() as OrderRow[];

    return rows.map((row) => this.mapRow(row));
  }

  count(): number {
    const result = this.databaseService.connection
      .prepare('SELECT COUNT(*) AS total FROM orders')
      .get() as { total: number };
    return result.total;
  }

  lastUpdatedAt(): string | null {
    const result = this.databaseService.connection
      .prepare('SELECT MAX(updated_at) AS lastUpdatedAt FROM orders')
      .get() as { lastUpdatedAt: string | null };
    return result.lastUpdatedAt;
  }

  getCoverage(): DatasetCoverage {
    const result = this.databaseService.connection
      .prepare(
        `
        SELECT
          COUNT(*) AS total,
          SUM(
            CASE
              WHEN order_id IS NOT NULL
                AND days_shipping_real IS NOT NULL
                AND days_shipment_scheduled IS NOT NULL
                AND shipping_mode IS NOT NULL
                AND order_region IS NOT NULL
                AND late_delivery_risk IS NOT NULL
              THEN 1 ELSE 0
            END
          ) AS late_delivery_eligible,
          SUM(
            CASE
              WHEN order_id IS NOT NULL
                AND sales IS NOT NULL
                AND benefit_per_order IS NOT NULL
                AND order_profit_per_order IS NOT NULL
                AND late_delivery_risk IS NOT NULL
                AND days_shipping_real IS NOT NULL
                AND days_shipment_scheduled IS NOT NULL
                AND shipping_mode IS NOT NULL
              THEN 1 ELSE 0
            END
          ) AS financial_impact_eligible,
          SUM(
            CASE
              WHEN order_id IS NOT NULL
                AND customer_id IS NOT NULL
                AND customer_segment IS NOT NULL
                AND late_delivery_risk IS NOT NULL
              THEN 1 ELSE 0
            END
          ) AS customer_deterioration_eligible
        FROM orders
      `,
      )
      .get() as CoverageCountsRow;

    return buildDatasetCoverageFromCounts({
      total: result.total,
      lateDeliveryEligible: result.late_delivery_eligible ?? 0,
      financialImpactEligible: result.financial_impact_eligible ?? 0,
      customerDeteriorationEligible: result.customer_deterioration_eligible ?? 0,
    });
  }

  getDashboardSummary() {
    const result = this.databaseService.connection
      .prepare(
        `
        SELECT
          COALESCE(SUM(sales), 0) AS totalRevenue,
          COUNT(*) AS totalShipments,
          COALESCE(SUM(CASE WHEN late_delivery_risk = 1 THEN 1 ELSE 0 END), 0) AS lateOrders
        FROM orders
      `,
      )
      .get() as DashboardSummaryRow;

    return {
      totalRevenue: result.totalRevenue ?? 0,
      totalShipments: result.totalShipments,
      lateOrders: result.lateOrders ?? 0,
    };
  }

  getSalesBreakdown(field: BreakdownField) {
    const column = BREAKDOWN_COLUMN_MAP[field];
    const rows = this.databaseService.connection
      .prepare(
        `
        SELECT ${column} AS label, COALESCE(SUM(sales), 0) AS value
        FROM orders
        WHERE ${column} IS NOT NULL AND ${column} <> ''
        GROUP BY ${column}
        ORDER BY value DESC
        LIMIT 8
      `,
      )
      .all() as BreakdownRow[];

    return rows.map((row) => ({
      label: row.label,
      value: row.value ?? 0,
    }));
  }

  queryLateDelivery(query: Record<string, string | undefined>) {
    const page = Number(query.page ?? 1);
    const pageSize = Number(query.pageSize ?? 50);
    const offset = Math.max(page - 1, 0) * pageSize;
    const riskFilter = query.risk ?? 'Todos';
    const shippingMode = query.shippingMode ?? 'Todos';
    const region = query.region ?? 'Todos';
    const search = (query.search ?? '').trim().toLowerCase();
    const minDiff = Number(query.minDifference ?? -5);
    const maxDiff = Number(query.maxDifference ?? 10);

    const params: Record<string, string | number> = {
      limit: pageSize,
      offset,
      minDiff,
      maxDiff,
    };
    const conditions = ['difference >= @minDiff', 'difference <= @maxDiff'];

    if (riskFilter !== 'Todos') {
      conditions.push('riskLevel = @riskFilter');
      params.riskFilter = riskFilter;
    }
    if (shippingMode !== 'Todos') {
      conditions.push('shippingMode = @shippingMode');
      params.shippingMode = shippingMode;
    }
    if (region !== 'Todos') {
      conditions.push('orderRegion = @region');
      params.region = region;
    }
    if (search) {
      conditions.push('LOWER(orderId) LIKE @search');
      params.search = `%${search}%`;
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const baseSql = `
      WITH base AS (
        SELECT
          order_id AS orderId,
          customer_id AS customerId,
          order_date AS orderDate,
          shipping_date AS shippingDate,
          days_shipping_real AS daysShippingReal,
          days_shipment_scheduled AS daysShipmentScheduled,
          shipping_mode AS shippingMode,
          order_region AS orderRegion,
          market AS market,
          category_name AS categoryName,
          sales AS sales,
          benefit_per_order AS benefitPerOrder,
          order_profit_per_order AS orderProfitPerOrder,
          late_delivery_risk AS lateDeliveryRisk,
          customer_segment AS customerSegment,
          created_at AS createdAt,
          updated_at AS updatedAt,
          last_upload_id AS lastUploadId,
          (COALESCE(days_shipping_real, 0) - COALESCE(days_shipment_scheduled, 0)) AS difference,
          CASE
            WHEN late_delivery_risk = 1
              AND (COALESCE(days_shipping_real, 0) - COALESCE(days_shipment_scheduled, 0)) > 3
            THEN 'HIGH'
            WHEN late_delivery_risk = 1
            THEN 'MEDIUM'
            ELSE 'LOW'
          END AS riskLevel
        FROM orders
      )
    `;

    const summary = this.databaseService.connection
      .prepare(
        `
        ${baseSql}
        SELECT
          COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN riskLevel = 'HIGH' THEN 1 ELSE 0 END), 0) AS high,
          COALESCE(SUM(CASE WHEN riskLevel = 'MEDIUM' THEN 1 ELSE 0 END), 0) AS medium,
          COALESCE(SUM(CASE WHEN riskLevel = 'LOW' THEN 1 ELSE 0 END), 0) AS low
        FROM base
        ${whereClause}
      `,
      )
      .get(params) as LateDeliverySummaryRow;

    const rows = this.databaseService.connection
      .prepare(
        `
        ${baseSql}
        SELECT *
        FROM base
        ${whereClause}
        ORDER BY
          CASE riskLevel WHEN 'HIGH' THEN 0 WHEN 'MEDIUM' THEN 1 ELSE 2 END,
          difference DESC,
          orderId ASC
        LIMIT @limit OFFSET @offset
      `,
      )
      .all(params) as LateDeliveryBaseRow[];

    const filterRows = this.databaseService.connection
      .prepare(
        `
        ${baseSql}
        SELECT DISTINCT shippingMode, orderRegion
        FROM base
        ${whereClause}
      `,
      )
      .all(params) as Array<{ shippingMode: string | null; orderRegion: string | null }>;

    return {
      page,
      pageSize,
      total: summary.total,
      summary: {
        total: summary.total,
        high: summary.high ?? 0,
        medium: summary.medium ?? 0,
        low: summary.low ?? 0,
      },
      rows,
      filters: {
        shippingModes: [...new Set(filterRows.map((row) => row.shippingMode).filter((item): item is string => Boolean(item)))],
        regions: [...new Set(filterRows.map((row) => row.orderRegion).filter((item): item is string => Boolean(item)))],
      },
    };
  }

  queryFinancialImpact(query: Record<string, string | undefined>) {
    const page = Number(query.page ?? 1);
    const pageSize = Number(query.pageSize ?? 50);
    const offset = Math.max(page - 1, 0) * pageSize;
    const impactFilter = query.impact ?? 'Todos';
    const priorityFilter = this.normalizePriorityFilter(query.priority ?? 'Todos');
    const shippingModeFilter = query.shippingMode ?? 'Todos';
    const lossMin = Number(query.lossMin ?? 0);
    const lossMax = Number(query.lossMax ?? Number.MAX_SAFE_INTEGER);
    const salesMin = Number(query.salesMin ?? 0);
    const salesMax = Number(query.salesMax ?? Number.MAX_SAFE_INTEGER);
    const thresholds = this.getFinancialThresholds();

    const params: Record<string, string | number> = {
      p25: thresholds.p25,
      p75: thresholds.p75,
      limit: pageSize,
      offset,
      lossMin,
      lossMax,
      salesMin,
      salesMax,
    };
    const conditions = [
      'potentialLoss >= @lossMin',
      'potentialLoss <= @lossMax',
      'COALESCE(sales, 0) >= @salesMin',
      'COALESCE(sales, 0) <= @salesMax',
    ];

    if (impactFilter !== 'Todos') {
      conditions.push('impact = @impactFilter');
      params.impactFilter = impactFilter;
    }
    if (priorityFilter === 'critical') {
      conditions.push('critical = 1');
    }
    if (priorityFilter === 'non-critical') {
      conditions.push('critical = 0');
    }
    if (shippingModeFilter !== 'Todos') {
      conditions.push('shippingMode = @shippingModeFilter');
      params.shippingModeFilter = shippingModeFilter;
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const baseSql = `
      WITH base AS (
        SELECT
          order_id AS orderId,
          customer_id AS customerId,
          order_date AS orderDate,
          shipping_date AS shippingDate,
          days_shipping_real AS daysShippingReal,
          days_shipment_scheduled AS daysShipmentScheduled,
          shipping_mode AS shippingMode,
          order_region AS orderRegion,
          market AS market,
          category_name AS categoryName,
          sales AS sales,
          benefit_per_order AS benefitPerOrder,
          order_profit_per_order AS orderProfitPerOrder,
          late_delivery_risk AS lateDeliveryRisk,
          customer_segment AS customerSegment,
          created_at AS createdAt,
          updated_at AS updatedAt,
          last_upload_id AS lastUploadId
        FROM orders
      ),
      scored AS (
        SELECT
          *,
          CASE
            WHEN lateDeliveryRisk = 1
              AND (COALESCE(daysShippingReal, 0) - COALESCE(daysShipmentScheduled, 0)) > 3
            THEN 'HIGH'
            WHEN lateDeliveryRisk = 1
            THEN 'MEDIUM'
            ELSE 'LOW'
          END AS riskLevel,
          CASE
            WHEN COALESCE(orderProfitPerOrder, 0) > @p75 THEN 'Alto'
            WHEN COALESCE(orderProfitPerOrder, 0) >= @p25 THEN 'Medio'
            ELSE 'Bajo'
          END AS impact,
          CASE
            WHEN sales > 0 AND benefitPerOrder IS NOT NULL
            THEN benefitPerOrder / sales
            ELSE 0
          END AS profitabilityRatio,
          COALESCE(lateDeliveryRisk, 0) * COALESCE(benefitPerOrder, 0) AS potentialLoss
        FROM base
      ),
      enriched AS (
        SELECT
          *,
          CASE
            WHEN riskLevel = 'HIGH' AND impact = 'Alto' THEN 1
            ELSE 0
          END AS critical
        FROM scored
      )
    `;

    const summary = this.databaseService.connection
      .prepare(
        `
        ${baseSql}
        SELECT
          COALESCE(SUM(potentialLoss), 0) AS totalLoss,
          COALESCE(SUM(critical), 0) AS critical,
          COALESCE(AVG(profitabilityRatio), 0) AS avgRatio,
          COUNT(*) AS total
        FROM enriched
        ${whereClause}
      `,
      )
      .get(params) as FinancialImpactSummaryRow;

    const rows = this.databaseService.connection
      .prepare(
        `
        ${baseSql}
        SELECT *
        FROM enriched
        ${whereClause}
        ORDER BY critical DESC, potentialLoss DESC, orderId ASC
        LIMIT @limit OFFSET @offset
      `,
      )
      .all(params) as FinancialImpactBaseRow[];

    const chartData = this.databaseService.connection
      .prepare(
        `
        ${baseSql}
        SELECT orderId, potentialLoss, profitabilityRatio, impact
        FROM enriched
        ${whereClause}
        ORDER BY potentialLoss DESC, orderId ASC
        LIMIT 500
      `,
      )
      .all(params) as Array<{
        orderId: string;
        potentialLoss: number;
        profitabilityRatio: number;
        impact: 'Alto' | 'Medio' | 'Bajo';
      }>;

    const filterRows = this.databaseService.connection
      .prepare(
        `
        ${baseSql}
        SELECT DISTINCT shippingMode
        FROM enriched
        ${whereClause}
      `,
      )
      .all(params) as Array<{ shippingMode: string | null }>;

    return {
      page,
      pageSize,
      total: summary.total,
      summary: {
        totalLoss: summary.totalLoss ?? 0,
        critical: summary.critical ?? 0,
        avgRatio: summary.avgRatio ?? 0,
      },
      rows,
      chartData,
      filters: {
        shippingModes: [...new Set(filterRows.map((row) => row.shippingMode).filter((item): item is string => Boolean(item)))],
      },
    };
  }

  queryCustomerDeterioration(query: Record<string, string | undefined>) {
    const page = Number(query.page ?? 1);
    const pageSize = Number(query.pageSize ?? 50);
    const offset = Math.max(page - 1, 0) * pageSize;
    const statusFilter = query.status ?? 'Todos';
    const segmentFilter = query.segment ?? 'Todos';
    const minDelays = Number(query.minDelays ?? 0);
    const sortBy = query.sortBy ?? 'retrasos';
    const thresholds = this.getCustomerFrequencyThresholds();

    const params: Record<string, string | number> = {
      p33: thresholds.p33,
      p66: thresholds.p66,
      minDelays,
      limit: pageSize,
      offset,
    };
    const conditions = ['accumulatedDelays >= @minDelays'];

    if (statusFilter !== 'Todos') {
      conditions.push('status = @statusFilter');
      params.statusFilter = statusFilter;
    }
    if (segmentFilter !== 'Todos') {
      conditions.push('segment = @segmentFilter');
      params.segmentFilter = segmentFilter;
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const orderClause =
      sortBy === 'frecuencia'
        ? 'ORDER BY purchaseFrequency DESC, customerId ASC'
        : sortBy === 'customerId'
          ? 'ORDER BY customerId ASC'
          : 'ORDER BY accumulatedDelays DESC, customerId ASC';

    const baseSql = `
      WITH customers AS (
        SELECT
          COALESCE(customer_id, 'UNKNOWN') AS customerId,
          MAX(customer_segment) AS segment,
          COUNT(*) AS totalOrders,
          COALESCE(SUM(COALESCE(late_delivery_risk, 0)), 0) AS accumulatedDelays,
          COUNT(*) AS purchaseFrequency
        FROM orders
        GROUP BY COALESCE(customer_id, 'UNKNOWN')
      ),
      classified AS (
        SELECT
          *,
          CASE
            WHEN accumulatedDelays >= 2 AND totalOrders <= @p33 THEN 'En Deterioro'
            WHEN accumulatedDelays >= 2 AND totalOrders <= @p66 THEN 'En Riesgo'
            ELSE 'Estable'
          END AS status
        FROM customers
      )
    `;

    const summary = this.databaseService.connection
      .prepare(
        `
        ${baseSql}
        SELECT
          COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN status = 'En Deterioro' THEN 1 ELSE 0 END), 0) AS enDeterioro,
          COALESCE(SUM(CASE WHEN status = 'En Riesgo' THEN 1 ELSE 0 END), 0) AS enRiesgo,
          COALESCE(SUM(CASE WHEN status = 'Estable' THEN 1 ELSE 0 END), 0) AS estable
        FROM classified
        ${whereClause}
      `,
      )
      .get(params) as CustomerSummaryRow;

    const rows = this.databaseService.connection
      .prepare(
        `
        ${baseSql}
        SELECT customerId, segment, totalOrders, accumulatedDelays, purchaseFrequency, status
        FROM classified
        ${whereClause}
        ${orderClause}
        LIMIT @limit OFFSET @offset
      `,
      )
      .all(params) as CustomerDeteriorationRow[];

    const filterRows = this.databaseService.connection
      .prepare(
        `
        ${baseSql}
        SELECT DISTINCT segment
        FROM classified
        ${whereClause}
      `,
      )
      .all(params) as Array<{ segment: string | null }>;

    return {
      page,
      pageSize,
      total: summary.total,
      summary: {
        total: summary.total,
        enDeterioro: summary.enDeterioro ?? 0,
        enRiesgo: summary.enRiesgo ?? 0,
        estable: summary.estable ?? 0,
      },
      rows,
      filters: {
        segments: [...new Set(filterRows.map((row) => row.segment).filter((item): item is string => Boolean(item)))],
      },
    };
  }

  upsertMany(
    records: CanonicalOrderRecord[],
    uploadId: string,
    db: Database.Database = this.databaseService.connection,
  ): UpsertSummary {
    const existsStatement = db.prepare('SELECT 1 FROM orders WHERE order_id = ?');
    const upsertStatement = db.prepare(`
      INSERT INTO orders (
        order_id,
        customer_id,
        order_date,
        shipping_date,
        days_shipping_real,
        days_shipment_scheduled,
        shipping_mode,
        order_region,
        market,
        category_name,
        sales,
        benefit_per_order,
        order_profit_per_order,
        late_delivery_risk,
        customer_segment,
        created_at,
        updated_at,
        last_upload_id
      ) VALUES (
        @orderId,
        @customerId,
        @orderDate,
        @shippingDate,
        @daysShippingReal,
        @daysShipmentScheduled,
        @shippingMode,
        @orderRegion,
        @market,
        @categoryName,
        @sales,
        @benefitPerOrder,
        @orderProfitPerOrder,
        @lateDeliveryRisk,
        @customerSegment,
        @createdAt,
        @updatedAt,
        @lastUploadId
      )
      ON CONFLICT(order_id) DO UPDATE SET
        customer_id = COALESCE(excluded.customer_id, orders.customer_id),
        order_date = COALESCE(excluded.order_date, orders.order_date),
        shipping_date = COALESCE(excluded.shipping_date, orders.shipping_date),
        days_shipping_real = COALESCE(excluded.days_shipping_real, orders.days_shipping_real),
        days_shipment_scheduled = COALESCE(excluded.days_shipment_scheduled, orders.days_shipment_scheduled),
        shipping_mode = COALESCE(excluded.shipping_mode, orders.shipping_mode),
        order_region = COALESCE(excluded.order_region, orders.order_region),
        market = COALESCE(excluded.market, orders.market),
        category_name = COALESCE(excluded.category_name, orders.category_name),
        sales = COALESCE(excluded.sales, orders.sales),
        benefit_per_order = COALESCE(excluded.benefit_per_order, orders.benefit_per_order),
        order_profit_per_order = COALESCE(excluded.order_profit_per_order, orders.order_profit_per_order),
        late_delivery_risk = COALESCE(excluded.late_delivery_risk, orders.late_delivery_risk),
        customer_segment = COALESCE(excluded.customer_segment, orders.customer_segment),
        updated_at = excluded.updated_at,
        last_upload_id = excluded.last_upload_id
    `);

    const now = new Date().toISOString();
    const summary: UpsertSummary = {
      insertedRows: 0,
      updatedRows: 0,
      duplicateRows: 0,
    };

    for (const record of records) {
      const exists = Boolean(existsStatement.get(record.orderId));
      const payload = {
        ...record,
        createdAt: exists ? now : now,
        updatedAt: now,
        lastUploadId: uploadId,
      };

      upsertStatement.run(payload);

      if (exists) {
        summary.updatedRows += 1;
        summary.duplicateRows += 1;
      } else {
        summary.insertedRows += 1;
      }
    }

    return summary;
  }

  private getFinancialThresholds(): FinancialThresholds {
    const total = this.count();
    if (total === 0) {
      return { p25: 0, p75: 0 };
    }

    const valueStatement = this.databaseService.connection.prepare(
      `
      SELECT COALESCE(order_profit_per_order, 0) AS value
      FROM orders
      ORDER BY COALESCE(order_profit_per_order, 0)
      LIMIT 1 OFFSET ?
    `,
    );

    const p25Row = valueStatement.get(Math.floor(total * 0.25)) as { value: number } | undefined;
    const p75Row = valueStatement.get(Math.floor(total * 0.75)) as { value: number } | undefined;

    return {
      p25: p25Row?.value ?? 0,
      p75: p75Row?.value ?? 0,
    };
  }

  private getCustomerFrequencyThresholds() {
    const rows = this.databaseService.connection
      .prepare(
        `
        SELECT COUNT(*) AS totalOrders
        FROM orders
        GROUP BY COALESCE(customer_id, 'UNKNOWN')
        ORDER BY totalOrders
      `,
      )
      .all() as Array<{ totalOrders: number }>;

    if (rows.length === 0) {
      return { p33: 0, p66: 0 };
    }

    return {
      p33: rows[Math.floor(rows.length * 0.33)]?.totalOrders ?? 0,
      p66: rows[Math.floor(rows.length * 0.66)]?.totalOrders ?? 0,
    };
  }

  private normalizePriorityFilter(value: string) {
    const normalized = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (normalized === 'critico' || normalized === 'cratico') {
      return 'critical';
    }
    if (normalized === 'no critico' || normalized === 'no cratico' || normalized === 'non critical') {
      return 'non-critical';
    }
    return 'all';
  }

  private mapRow(row: OrderRow): CanonicalOrderRecord {
    return {
      orderId: row.order_id,
      customerId: row.customer_id,
      orderDate: row.order_date,
      shippingDate: row.shipping_date,
      daysShippingReal: row.days_shipping_real,
      daysShipmentScheduled: row.days_shipment_scheduled,
      shippingMode: row.shipping_mode,
      orderRegion: row.order_region,
      market: row.market,
      categoryName: row.category_name,
      sales: row.sales,
      benefitPerOrder: row.benefit_per_order,
      orderProfitPerOrder: row.order_profit_per_order,
      lateDeliveryRisk: row.late_delivery_risk,
      customerSegment: row.customer_segment,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastUploadId: row.last_upload_id,
    };
  }
}
