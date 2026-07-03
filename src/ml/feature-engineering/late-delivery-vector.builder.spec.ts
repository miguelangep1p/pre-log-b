import { CanonicalOrderRecord } from '../../common/types/contracts';
import { buildLateDeliveryVector } from './late-delivery-vector.builder';

function buildOrder(
  overrides: Partial<CanonicalOrderRecord>,
): CanonicalOrderRecord {
  return {
    orderId: 'ORD-1',
    customerId: 'C-1',
    customerName: 'Cliente',
    customerPhone: null,
    orderDate: '2026-07-01',
    shippingDate: '2026-07-03',
    daysShippingReal: 4,
    daysShipmentScheduled: 2,
    shippingMode: 'Standard',
    orderRegion: 'LATAM',
    market: 'LATAM',
    categoryName: 'Technology',
    sales: 100,
    productPrice: 20,
    orderItemDiscount: 2,
    benefitPerOrder: 10,
    orderProfitPerOrder: 6,
    lateDeliveryRisk: 1,
    customerSegment: 'Consumer',
    ...overrides,
  };
}

describe('buildLateDeliveryVector', () => {
  it('normalizes coarse categories to the model vocabulary', () => {
    const vector = buildLateDeliveryVector(
      buildOrder({
        orderRegion: 'LATAM',
        market: 'LATAM',
        shippingMode: 'Standard',
      }),
    );

    expect(vector.features['Order Region']).toBe('South America');
    expect(vector.features.Market).toBe('LATAM');
    expect(vector.features['Shipping Mode']).toBe('Standard Class');
  });

  it('maps unsupported USA regions to a safe known category', () => {
    const vector = buildLateDeliveryVector(
      buildOrder({
        orderRegion: 'West of USA',
        market: 'USCA',
        shippingMode: 'Same Day',
      }),
    );

    expect(vector.features['Order Region']).toBe('East of USA');
    expect(vector.features.Market).toBe('USCA');
    expect(vector.features['Shipping Mode']).toBe('Same Day');
  });

  it('keeps canonical values unchanged', () => {
    const vector = buildLateDeliveryVector(
      buildOrder({
        orderRegion: 'Western Europe',
        market: 'Europe',
        shippingMode: 'Second Class',
      }),
    );

    expect(vector.features['Order Region']).toBe('Western Europe');
    expect(vector.features.Market).toBe('Europe');
    expect(vector.features['Shipping Mode']).toBe('Second Class');
  });
});
