import { buildDatasetCoverage, getOrderAvailability, getOrderCompleteness } from './coverage';
import { CanonicalOrderRecord } from '../types/contracts';

const baseRecord: CanonicalOrderRecord = {
  orderId: 'ORD-1',
  customerId: 'CUST-1',
  orderDate: '2025-01-01',
  shippingDate: '2025-01-04',
  daysShippingReal: 4,
  daysShipmentScheduled: 2,
  shippingMode: 'Standard Class',
  orderRegion: 'LATAM',
  market: 'LATAM',
  categoryName: 'Technology',
  sales: 100,
  productPrice: 50,
  orderItemDiscount: 5,
  benefitPerOrder: 20,
  orderProfitPerOrder: 10,
  lateDeliveryRisk: 1,
  customerSegment: 'Consumer',
};

describe('coverage utils', () => {
  it('computes full availability and completeness', () => {
    expect(getOrderAvailability(baseRecord)).toEqual({
      lateDelivery: true,
      financialImpact: true,
      customerDeterioration: true,
    });
    expect(getOrderCompleteness(baseRecord)).toBe(100);
  });

  it('computes dataset coverage', () => {
    const partial: CanonicalOrderRecord = {
      ...baseRecord,
      benefitPerOrder: null,
      customerId: null,
    };

    const coverage = buildDatasetCoverage([baseRecord, partial]);
    expect(coverage.lateDelivery.percentage).toBe(100);
    expect(coverage.financialImpact.percentage).toBe(50);
    expect(coverage.customerDeterioration.percentage).toBe(50);
  });
});
