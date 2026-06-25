import { MODULE_FIELDS } from '../constants/data-schema';
import {
  CanonicalOrderRecord,
  DatasetCoverage,
  ModuleCoverageEntry,
  OrderAvailability,
} from '../types/contracts';

function isFilled(value: unknown): boolean {
  return value !== null && value !== undefined && value !== '';
}

function buildCoverageEntry(eligible: number, total: number): ModuleCoverageEntry {
  return {
    eligible,
    total,
    percentage: total > 0 ? Number(((eligible / total) * 100).toFixed(2)) : 0,
  };
}

export function buildDatasetCoverageFromCounts(counts: {
  total: number;
  lateDeliveryEligible: number;
  financialImpactEligible: number;
  customerDeteriorationEligible: number;
}): DatasetCoverage {
  return {
    lateDelivery: buildCoverageEntry(counts.lateDeliveryEligible, counts.total),
    financialImpact: buildCoverageEntry(counts.financialImpactEligible, counts.total),
    customerDeterioration: buildCoverageEntry(counts.customerDeteriorationEligible, counts.total),
  };
}

export function getOrderAvailability(record: CanonicalOrderRecord): OrderAvailability {
  return {
    lateDelivery: MODULE_FIELDS.lateDelivery.every((field) => isFilled(record[field])),
    financialImpact: MODULE_FIELDS.financialImpact.every((field) => isFilled(record[field])),
    customerDeterioration: MODULE_FIELDS.customerDeterioration.every((field) =>
      isFilled(record[field]),
    ),
  };
}

export function getOrderCompleteness(record: CanonicalOrderRecord): number {
  const values = [
    record.orderId,
    record.customerId,
    record.orderDate,
    record.shippingDate,
    record.daysShippingReal,
    record.daysShipmentScheduled,
    record.shippingMode,
    record.orderRegion,
    record.market,
    record.categoryName,
    record.sales,
    record.productPrice,
    record.orderItemDiscount,
    record.benefitPerOrder,
    record.orderProfitPerOrder,
    record.lateDeliveryRisk,
    record.customerSegment,
  ];

  const completeFields = values.filter((value) => isFilled(value)).length;
  return Number(((completeFields / values.length) * 100).toFixed(2));
}

export function buildDatasetCoverage(records: CanonicalOrderRecord[]): DatasetCoverage {
  const total = records.length;
  const availability = records.map(getOrderAvailability);

  return buildDatasetCoverageFromCounts({
    total,
    lateDeliveryEligible: availability.filter((item) => item.lateDelivery).length,
    financialImpactEligible: availability.filter((item) => item.financialImpact).length,
    customerDeteriorationEligible: availability.filter((item) => item.customerDeterioration).length,
  });
}
